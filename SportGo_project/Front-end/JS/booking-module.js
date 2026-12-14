import { confirmAction } from './ui-components.js';
import { api, currency, secured, write, node, field, action, message, link, section, wire, requireSession, run } from './live-pages.js';
import { createAccountShell, accountHeader } from './account-ui.js?v=3';

async function history() {
    const loginPanel = section('Lịch sử đặt sân');
    if (!requireSession(loginPanel)) return;
    const user = await api.request('auth/me', secured);
    const shell = createAccountShell(user, 'bookings');
    const panel = shell.content;
    const statuses = {
        pending_payment: 'Chờ thanh toán', cancelled: 'Đã hủy',
        confirmed: 'Đã xác nhận', expired: 'Đã hết hạn', completed: 'Hoàn thành'
    };
    panel.append(accountHeader('Lịch sử đặt sân'));
    if (new URLSearchParams(location.search).has('vnp_TxnRef')) {
        panel.append(link('Kiểm tra trạng thái thanh toán', 'payment-result.html'));
    }

    const status = message('');
    const filters = node('nav', null, { class: 'account-booking-filters', 'aria-label': 'Lọc trạng thái đơn' });
    const body = node('tbody');
    const foot = node('tfoot');
    const table = node('table', null, { class: 'booking-table account-booking-table' });
    const head = node('thead');
    const headingRow = node('tr');
    for (const label of ['Thông tin sân', 'Ngày đặt', 'Khung giờ', 'Thời lượng', 'Thành tiền', 'Trạng thái', 'Chi tiết']) {
        headingRow.append(node('th', label));
    }
    head.append(headingRow);
    table.append(head, body, foot);
    const tableWrap = node('div', null, { class: 'booking-table-wrapper account-booking-table-wrap' });
    tableWrap.append(table);
    const pagination = node('div', null, { class: 'account-booking-pagination' });
    panel.append(filters, status, tableWrap, pagination);

    let bookings = [];
    let pageNumber = 1;
    let activeFilter = 'all';
    const cancelledOrExpired = 'cancelled_or_expired';
    const options = [
        ['all', 'Tất cả'],
        ['pending_payment', statuses.pending_payment],
        [cancelledOrExpired, 'Đã hủy'],
        ['confirmed', statuses.confirmed],
        ['completed', statuses.completed]
    ];

    function render() {
        for (const button of filters.querySelectorAll('button')) {
            button.classList.toggle('is-active', button.dataset.status === activeFilter);
        }
        const matching = bookings.filter(item => {
            if (activeFilter === cancelledOrExpired) return ['cancelled', 'expired'].includes(item.status);
            return activeFilter === 'all' || item.status === activeFilter;
        });
        body.replaceChildren();
        foot.replaceChildren();
        if (!matching.length) {
            const row = node('tr');
            const cell = node('td', activeFilter === 'all' ? 'Bạn chưa có đơn đặt sân nào.' : 'Không có đơn ở trạng thái này trên trang hiện tại.');
            cell.colSpan = 7;
            row.append(cell);
            body.append(row);
        }

        let pageTotal = 0;
        for (const booking of matching) {
            const details = booking.details;
            const slots = details?.slots || [];
            const firstSlot = slots[0];
            const date = firstSlot ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(firstSlot.startAt))
                : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short' }).format(new Date(booking.createdAt));
            const timeFormat = new Intl.DateTimeFormat('vi-VN', {
                hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Ho_Chi_Minh'
            });
            const times = slots.length ? slots.map(slot => `${timeFormat.format(new Date(slot.startAt))}–${timeFormat.format(new Date(slot.endAt))}`).join(', ') : '—';
            const totalMinutes = slots.reduce((sum, slot) => sum + Math.max(0, (new Date(slot.endAt) - new Date(slot.startAt)) / 60000), 0);
            const duration = !slots.length ? '—' : totalMinutes >= 60
                ? `${Math.floor(totalMinutes / 60)} giờ${totalMinutes % 60 ? ` ${totalMinutes % 60} phút` : ''}`
                : `${totalMinutes} phút`;
            const row = node('tr');
            const infoCell = node('td');
            const venueInfo = node('div', null, { class: 'account-booking-venue' });
            const image = node('img', null, {
                src: booking.coverImage || 'images/court-header.jpeg',
                alt: booking.venueName || 'Ảnh sân',
                loading: 'lazy'
            });
            image.addEventListener('error', () => { image.src = 'images/court-header.jpeg'; }, { once: true });
            const venueText = node('div', null, { class: 'account-booking-venue-text' });
            venueText.append(node('strong', booking.venueName));
            if (slots.length) venueText.append(node('small', [...new Set(slots.map(slot => slot.courtName).filter(Boolean))].join(', ')));
            venueText.append(node('small', booking.bookingCode));
            venueInfo.append(image, venueText);
            infoCell.append(venueInfo);
            row.append(
                infoCell,
                node('td', date),
                node('td', times),
                node('td', duration),
                node('td', currency.format(booking.totalAmount)),
            );
            const badge = node('span', statuses[booking.status] || booking.status, 'booking-status-badge booking-status-badge--' + booking.status);
            const stateCell = node('td');
            stateCell.append(badge);
            row.append(stateCell);
            const actionCell = node('td');
            actionCell.append(link('Xem', 'checkout.html?booking=' + encodeURIComponent(booking.id)));
            if (['pending_payment', 'confirmed'].includes(booking.status)) {
                const cancel = node('details', null, { class: 'account-inline-action' });
                cancel.append(node('summary', 'Hủy'));
                const form = node('form', null, { class: 'account-inline-form' });
                field(form, 'Lý do hủy', 'reason', { required: '', maxlength: 300 });
                form.append(action('Gửi yêu cầu hủy'));
                cancel.append(form);
                wire(form, status, async values => {
                    if (!await confirmAction('Bạn có muốn hủy đơn này?')) return;
                    await write('bookings/' + booking.id + '/cancel', 'POST', { reason: values.get('reason') });
                    await load(pageNumber, 'Đã hủy đơn.');
                });
                actionCell.append(cancel);
            }
            if (booking.status === 'completed') {
                const review = node('details', null, { class: 'account-inline-action' });
                review.append(node('summary', 'Đánh giá'));
                const form = node('form', null, { class: 'account-inline-form' });
                field(form, 'Điểm đánh giá', 'rating', { type: 'number', min: 1, max: 5, required: '' });
                field(form, 'Nhận xét', 'comment', { maxlength: 2000 }, 'textarea');
                form.append(action('Gửi đánh giá'));
                review.append(form);
                wire(form, status, async values => {
                    await write('customer/reviews/' + booking.id, 'POST', {
                        rating: Number(values.get('rating')), comment: values.get('comment')
                    });
                    review.remove();
                    status.textContent = 'Đã gửi đánh giá.';
                });
                actionCell.append(review);
            }
            row.append(actionCell);
            body.append(row);
            pageTotal += Number(booking.totalAmount || 0);
        }

        if (matching.length) {
            const totalRow = node('tr', null, { class: 'account-booking-total-row' });
            const label = node('td', `Tổng cộng (${matching.length} đơn)`);
            label.colSpan = 4;
            totalRow.append(label, node('td', currency.format(pageTotal)));
            const filler = node('td');
            filler.colSpan = 2;
            totalRow.append(filler);
            foot.append(totalRow);
        }

        pagination.replaceChildren();
        if (pageNumber > 1) {
            const previous = action('Trang trước', 'button');
            previous.addEventListener('click', () => load(pageNumber - 1));
            pagination.append(previous);
        }
        if (bookings.length === 20) {
            const next = action('Trang sau', 'button');
            next.addEventListener('click', () => load(pageNumber + 1));
            pagination.append(next);
        }
    }

    for (const [key, label] of options) {
        const button = node('button', label, { type: 'button', class: 'account-filter-button', 'data-status': key });
        button.addEventListener('click', () => { activeFilter = key; render(); });
        filters.append(button);
    }

    async function load(number, successMessage = '') {
        status.textContent = 'Đang tải lịch sử đặt sân…';
        try {
            const result = await api.request('bookings?pageSize=20&page=' + number, secured);
            bookings = await Promise.all(result.items.map(async booking => {
                try {
                    return { ...booking, details: await api.request('bookings/' + booking.id, secured) };
                } catch {
                    return { ...booking, details: null };
                }
            }));
            pageNumber = number;
            status.textContent = successMessage;
            render();
        } catch (error) {
            status.textContent = successMessage ? successMessage + ' ' + error.message : error.message;
        }
    }

    await load(1);
}

run(history);
