import { api, currency, secured, write, node, field, action, message, link, section, requireSession, run } from './live-pages.js';
import { createAccountShell, accountHeader } from './account-ui.js?v=4';

async function history() {
    const loginPanel = section('Lịch sử đặt sân');
    if (!requireSession(loginPanel)) return;
    const user = await api.request('auth/me', secured);
    const shell = createAccountShell(user, 'bookings');
    const panel = shell.content;
    const statuses = {
        pending_payment: 'Chờ thanh toán', cancelled: 'Đã hủy',
        cancelled_refund_pending: 'Đã hủy · Đang chờ hoàn tiền', refunded: 'Đã hủy · Đã hoàn tiền',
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
    for (const label of ['Thông tin sân', 'Ngày đặt', 'Khung giờ', 'Thời lượng', 'Thành tiền', 'Trạng thái']) {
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
            if (activeFilter === cancelledOrExpired) return ['cancelled', 'cancelled_refund_pending', 'refunded', 'expired'].includes(item.status);
            return activeFilter === 'all' || item.status === activeFilter;
        });
        body.replaceChildren();
        foot.replaceChildren();
        if (!matching.length) {
            const row = node('tr');
            const cell = node('td', activeFilter === 'all' ? 'Bạn chưa có đơn đặt sân nào.' : 'Không có đơn ở trạng thái này trên trang hiện tại.');
            cell.colSpan = 6;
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
            const detailUrl = 'checkout.html?booking=' + encodeURIComponent(booking.id);
            const row = node('tr', null, { class: 'account-booking-row-link', tabindex: '0' });
            row.setAttribute('aria-label', `Mở hóa đơn đặt sân ${booking.venueName || ''}`);
            row.addEventListener('click', () => location.assign(detailUrl));
            row.addEventListener('keydown', event => {
                if (event.target !== row) return;
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    location.assign(detailUrl);
                }
            });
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
            venueInfo.append(image, venueText);
            infoCell.append(venueInfo);
            row.append(
                infoCell,
                node('td', date),
                node('td', times),
                node('td', duration),
                node('td', currency.format(booking.totalAmount)),
            );
            const refundStatus = details?.refundStatus;
            const displayStatus = booking.status === 'confirmed' && details?.cancellationRequest?.status === 'pending'
                ? 'Đã xác nhận · Chờ duyệt yêu cầu hủy'
                : booking.status === 'cancelled' && refundStatus === 'pending'
                ? 'Đã hủy · Chờ hoàn tiền'
                : booking.status === 'cancelled' && refundStatus === 'processing'
                    ? 'Đã hủy · Đang xử lý hoàn tiền'
                    : booking.status === 'cancelled' && refundStatus === 'success'
                        ? 'Đã hoàn tiền' : (statuses[booking.status] || booking.status);
            const badge = node('span', displayStatus, 'booking-status-badge booking-status-badge--' + booking.status);
            const stateCell = node('td');
            const stateActions = node('div', null, { class: 'account-booking-state-actions' });
            stateActions.append(badge);
            const review = details?.review;
            const slotsHaveElapsed = slots.length > 0
                && slots.every(slot => Number.isFinite(new Date(slot.endAt).getTime())
                    && new Date(slot.endAt).getTime() <= Date.now());
            const canReview = ['confirmed', 'completed'].includes(booking.status)
                && details?.paymentStatus === 'success'
                && slotsHaveElapsed;
            if (review) {
                const reviewed = node('span', 'Đã đánh giá', { class: 'account-review-done' });
                reviewed.prepend(node('i', null, { class: 'fa-solid fa-star', 'aria-hidden': 'true' }));
                stateActions.append(reviewed);
            } else if (canReview) {
                const reviewButton = action('Đánh giá', 'button');
                reviewButton.classList.add('account-review-trigger');
                reviewButton.prepend(node('i', null, { class: 'fa-regular fa-star', 'aria-hidden': 'true' }));
                reviewButton.setAttribute('aria-label', `Đánh giá ${booking.venueName || 'sân đã đặt'}`);
                reviewButton.addEventListener('click', event => {
                    event.stopPropagation();
                    const editor = row.nextElementSibling;
                    if (editor?.classList.contains('account-review-editor-row')) {
                        editor.remove();
                        return;
                    }
                    openReviewEditor(booking, row);
                });
                stateActions.append(reviewButton);
            }
            stateCell.append(stateActions);
            row.append(stateCell);
            body.append(row);
            pageTotal += Number(booking.totalAmount || 0);
        }

        if (matching.length) {
            const totalRow = node('tr', null, { class: 'account-booking-total-row' });
            const label = node('td', `Tổng cộng (${matching.length} đơn)`);
            label.colSpan = 4;
            totalRow.append(label, node('td', currency.format(pageTotal)));
            const filler = node('td');
            filler.colSpan = 1;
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

    function openReviewEditor(booking, bookingRow) {
        const editorRow = node('tr', null, { class: 'account-review-editor-row' });
        const editorCell = node('td');
        editorCell.colSpan = 6;
        const form = node('form', null, { class: 'checkout-record-action-form account-review-form' });
        const heading = node('div', null, { class: 'account-review-heading' });
        heading.append(node('strong', 'Đánh giá trải nghiệm'), node('span', booking.venueName || 'Sân thể thao'));
        form.append(heading);

        const picker = node('fieldset', null, { class: 'checkout-rating-picker' });
        picker.append(node('legend', 'Chọn số sao'));
        const rating = node('input', null, { type: 'hidden', name: 'rating', value: '0' });
        const stars = node('div', null, { class: 'checkout-rating-stars', role: 'group', 'aria-label': 'Chọn từ 1 đến 5 sao' });
        const ratingLabel = node('span', 'Chưa chọn sao', { class: 'checkout-rating-label', 'aria-live': 'polite' });
        const ratingNames = ['', 'Rất tệ', 'Chưa tốt', 'Bình thường', 'Tốt', 'Tuyệt vời'];
        const starButtons = [];
        let selectedRating = 0;
        const paintStars = (value, preview = false) => {
            starButtons.forEach((button, index) => {
                const filled = index < value;
                button.textContent = filled ? '★' : '☆';
                button.classList.toggle('is-selected', filled);
                if (!preview) button.setAttribute('aria-pressed', String(filled && index === value - 1));
            });
        };

        for (let score = 1; score <= 5; score++) {
            const star = node('button', '☆', {
                type: 'button', class: 'checkout-rating-star',
                'aria-label': `${score} sao · ${ratingNames[score]}`, 'aria-pressed': 'false'
            });
            star.addEventListener('mouseenter', () => paintStars(score, true));
            star.addEventListener('focus', () => paintStars(score, true));
            star.addEventListener('click', () => {
                selectedRating = score;
                rating.value = String(score);
                ratingLabel.textContent = `${score} sao`;
                paintStars(score);
            });
            starButtons.push(star);
            stars.append(star);
        }
        stars.addEventListener('mouseleave', () => paintStars(selectedRating));
        stars.addEventListener('focusout', event => {
            if (!stars.contains(event.relatedTarget)) paintStars(selectedRating);
        });
        picker.append(rating, stars, ratingLabel);
        form.append(picker);

        const criteriaBox = node('section', null, { class: 'account-review-criteria' });
        criteriaBox.append(node('h4', 'Gợi ý đánh giá'));
        const criteria = [
            'Không gian mát mẻ', 'Mặt sân sạch đẹp', 'Phục vụ thân thiện',
            'Giá thuê hợp lý', 'Tiện ích đầy đủ', 'Đặt sân thuận tiện'
        ];
        const selectedCriteria = new Set();
        const criteriaList = node('div', null, { class: 'account-review-criteria-list' });
        for (const criterion of criteria) {
            const chip = node('button', criterion, {
                type: 'button', class: 'account-review-criterion', 'aria-pressed': 'false'
            });
            chip.addEventListener('click', () => {
                if (selectedCriteria.has(criterion)) selectedCriteria.delete(criterion);
                else selectedCriteria.add(criterion);
                chip.classList.toggle('is-active', selectedCriteria.has(criterion));
                chip.setAttribute('aria-pressed', String(selectedCriteria.has(criterion)));
            });
            criteriaList.append(chip);
        }
        criteriaBox.append(criteriaList);
        form.append(criteriaBox);

        const comment = field(form, 'Chia sẻ trải nghiệm của bạn', 'comment', {
            maxlength: 2000, placeholder: 'Mặt sân, dịch vụ, tiện ích… Điều gì khiến bạn hài lòng hoặc cần cải thiện?'
        }, 'textarea');
        comment.required = true;
        const submit = action('Gửi đánh giá');
        const cancel = action('Đóng', 'button');
        cancel.classList.add('account-review-cancel');
        const result = message('');
        cancel.addEventListener('click', () => editorRow.remove());
        form.append(submit, cancel, result);
        form.addEventListener('click', event => event.stopPropagation());
        form.addEventListener('submit', async event => {
            event.preventDefault();
            event.stopPropagation();
            const score = selectedRating;
            if (score < 1 || score > 5) {
                result.textContent = 'Vui lòng chọn số sao để đánh giá.';
                return;
            }
            submit.disabled = true;
            try {
                await write('customer/reviews/' + encodeURIComponent(booking.id), 'POST', {
                    rating: score, comment: comment.value.trim()
                });
                booking.details.review = { rating: score, comment: comment.value.trim() };
                editorRow.remove();
                status.textContent = 'Cảm ơn bạn. Đánh giá đã được gửi.';
                render();
            } catch (error) {
                result.textContent = error.message || 'Chưa gửi được đánh giá. Vui lòng thử lại.';
                submit.disabled = false;
            }
        });
        editorCell.append(form);
        editorRow.append(editorCell);
        bookingRow.after(editorRow);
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
