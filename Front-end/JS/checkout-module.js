import { api, query, currency, secured, write, venueLink, node, field, action, message, link, section, wire, requireSession, run } from './live-pages.js';
import { showError } from './error-dialog.js';
import { confirmAction } from './ui-components.js';
import { formatShortCode } from './booking-codes.js';

const shortDate = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh'
});
const clock = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

function displayDate(value) {
    if (!value) return 'Đang cập nhật';
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00+07:00` : value;
    return shortDate.format(new Date(normalized));
}

function slotTime(slot) {
    if (!slot.startAt || !slot.endAt) {
        const start = String(slot.time || '').slice(0, 5);
        const hour = Number(start.slice(0, 2));
        return start ? `${start} – ${String((hour + 1) % 24).padStart(2, '0')}:00` : 'Đang cập nhật';
    }
    return `${clock.format(new Date(slot.startAt))} – ${clock.format(new Date(slot.endAt))}`;
}

// Mã lỗi từ máy chủ -> câu tiếng Việt dễ hiểu
const ERRORS = {
    SLOT_NOT_AVAILABLE: 'Khung giờ này đã được đặt hoặc không còn trống.',
    SLOT_IN_THE_PAST: 'Không thể đặt khung giờ đã qua.',
    COURT_NOT_AVAILABLE: 'Sân hiện không khả dụng để đặt.',
    SLOT_NOT_FOUND: 'Không tìm thấy khung giờ đã chọn.',
    VENUE_NOT_AVAILABLE: 'Địa điểm hiện không khả dụng để đặt.',
    INVALID_CONTACT_INFORMATION: 'Thông tin liên hệ không hợp lệ. Vui lòng kiểm tra lại.',
    INVALID_SLOT_SELECTION: 'Lựa chọn khung giờ không hợp lệ.',
    DUPLICATE_OR_NULL_SLOT: 'Khung giờ được chọn bị trùng hoặc không hợp lệ.',
    SLOT_VENUE_MISMATCH: 'Khung giờ không thuộc địa điểm đã chọn.',
    INVALID_SERVICES: 'Dịch vụ đi kèm không hợp lệ.',
    TOO_MANY_SERVICES: 'Số lượng dịch vụ vượt quá giới hạn cho phép.',
    INVALID_SERVICE_QUANTITY: 'Số lượng dịch vụ không hợp lệ.',
    DUPLICATE_SERVICE: 'Dịch vụ được chọn bị trùng lặp.',
    INVALID_VOUCHER: 'Mã giảm giá không hợp lệ hoặc không áp dụng được.',
    MIN_ORDER_NOT_MET: 'Đơn đặt sân chưa đạt giá trị tối thiểu để sử dụng mã giảm giá.',
    VOUCHER_USAGE_LIMIT: 'Mã giảm giá đã hết lượt sử dụng.',
    USER_VOUCHER_LIMIT: 'Bạn đã đạt giới hạn số lần sử dụng mã giảm giá này.',
    INVALID_DISCOUNT_AMOUNT: 'Số tiền giảm giá không hợp lệ.',
    INVALID_PAYMENT_AMOUNT: 'Số tiền thanh toán không hợp lệ. Vui lòng thử lại.',
    BOOKING_EXPIRED: 'Thời gian giữ chỗ đã hết. Vui lòng thực hiện đặt sân lại.',
    PAYMENT_ALREADY_INITIATED: 'Đơn đã có giao dịch thanh toán nên không thể đổi thông tin hoặc xóa. Vui lòng kiểm tra trạng thái thanh toán.',
    INVALID_BOOKING_STATUS: 'Đơn đặt sân hiện không thể thực hiện thanh toán.',
    SERVICE_NOT_AVAILABLE: 'Một dịch vụ đã chọn hiện không còn khả dụng.',
    CANCELLATION_NOT_ALLOWED: 'Đơn này không đủ điều kiện để gửi yêu cầu hủy.',
    CANCELLATION_REQUEST_ALREADY_PENDING: 'Đơn này đã có yêu cầu hủy đang chờ xử lý.',
    BOOKING_ALREADY_STARTED: 'Đơn đã bắt đầu nên không thể gửi yêu cầu hủy.',
    SUCCESSFUL_PAYMENT_NOT_FOUND: 'Không tìm thấy giao dịch thanh toán thành công của đơn.',
    ACCESS_DENIED: 'Bạn không có quyền thực hiện thao tác này.',
    DATABASE_MIGRATION_REQUIRED: 'Hệ thống đang cập nhật dữ liệu. Vui lòng thử lại sau.',
    INVALID_CANCELLATION_REASON: 'Vui lòng nhập lý do hủy từ 1 đến 300 ký tự.'
};
const friendly = error => new Error(ERRORS[error?.message] || error?.message || 'Có lỗi xảy ra. Vui lòng thử lại.');

function reportBookingError(error, status, returnFocus, venueId, date) {
    const options = { returnFocus };
    switch (error.message) {
        case 'SLOT_NOT_AVAILABLE':
        case 'SLOT_UNAVAILABLE':
        case 'SLOT_NOT_FOUND':
        case 'SLOT_IN_THE_PAST':
        case 'BOOKING_EXPIRED':
            options.backHref = venueLink(venueId) + (date ? '&date=' + encodeURIComponent(date) : '') + '#court-booking';
            break;
        case 'COURT_NOT_AVAILABLE':
        case 'VENUE_NOT_AVAILABLE':
            options.backHref = 'courts.html';
            break;
        case 'PAYMENT_ALREADY_INITIATED':
        case 'INVALID_BOOKING_STATUS':
            break;
        default:
            if (!(error instanceof TypeError && /failed to fetch|networkerror|load failed/i.test(error.message))) {
                throw friendly(error);
            }
    }
    status.textContent = '';
    return showError(error, options);
}

const STATUS = {
    pending_payment: ['Chờ thanh toán', 'wait'], confirmed: ['Đã xác nhận', 'ok'], completed: ['Hoàn thành', 'ok'],
    cancelled: ['Đã hủy', 'bad'], expired: ['Hết hạn', 'bad'],
    cancelled_refund_pending: ['Đã hủy · Đang chờ hoàn tiền', 'wait'], refunded: ['Đã hủy · Đã hoàn tiền', 'ok']
};

const el = (tag, className, text) => node(tag, text ?? null, className ? { class: className } : {});

function bookingStatusLine(booking) {
    const request = booking.cancellationRequest;
    if (booking.status === 'confirmed') {
        if (request?.status === 'pending') return 'Đã thanh toán · Yêu cầu hủy đang chờ Admin xử lý';
        if (request?.status === 'rejected') return `Đã thanh toán · Yêu cầu hủy bị từ chối${request.rejectionReason ? ` (${request.rejectionReason})` : ''}`;
        return 'Đã thanh toán';
    }
    return (STATUS[booking.status] || [booking.status || 'Không xác định'])[0];
}

function stepper(panel, active) {
    const list = el('ol', 'co-steps');
    list.setAttribute('aria-label', 'Các bước đặt sân');
    ['Chọn sân', 'Thông tin', 'Thanh toán'].forEach((label, index) => {
        const item = el('li', index < active ? 'is-done' : index === active ? 'is-active' : '');
        if (index === active) item.setAttribute('aria-current', 'step');
        item.append(el('b', null, index < active ? '✓' : String(index + 1)), el('span', null, label));
        list.append(item);
    });
    panel.prepend(list);
}

function card(title, hint) {
    const box = el('section', 'co-card');
    const head = el('div', 'co-card-head');
    head.append(el('h2', null, title));
    if (hint) head.append(el('small', null, hint));
    box.append(head);
    return box;
}

function slotList(slots, fallbackDate) {
    const list = el('ul', 'co-slots');
    for (const slot of slots) {
        const item = el('li');
        const left = el('div');
        const day = slot.startAt ? shortDate.format(new Date(slot.startAt)) : fallbackDate;
        left.append(el('strong', null, slotTime(slot)), el('small', null, `${slot.courtName || slot.name || 'Sân'} · ${day}`));
        item.append(left, el('span', null, currency.format(slot.unitPrice ?? slot.price ?? 0)));
        list.append(item);
    }
    return list;
}

function priceLine(label, className) {
    const row = el('div', 'co-line' + (className ? ' ' + className : ''));
    const value = el('dd');
    row.append(el('dt', null, label), value);
    return { row, value };
}

function summaryHead(venueName, meta) {
    const head = el('div', 'co-venue');
    head.append(el('strong', null, venueName), el('small', null, meta));
    return head;
}

async function checkout() {
    const bookingId = query.get('booking');
    const panel = section(bookingId ? 'Thanh toán đặt sân' : 'Xác nhận đặt sân');
    panel.classList.add('co');
    if (!requireSession(panel)) return;

    const status = message('');
    status.classList.add('co-status');
    const profile = await api.request('auth/me', secured);
    const sessionEmail = api.session()?.user?.email || '';

    // ===== Bước 2: nhập thông tin người đặt =====
    if (!bookingId) {
        const venueId = query.get('venue');
        const slotIds = query.getAll('slot');
        if (!venueId || !slotIds.length) {
            panel.append(link('Chọn sân để đặt', 'courts.html'));
            return;
        }
        const venue = await api.request('catalog/venues/' + encodeURIComponent(venueId));
        let pending = null;
        try { pending = JSON.parse(sessionStorage.getItem('sportgoApiPendingBooking')); } catch { /* bỏ qua */ }
        if (pending?.venueId !== venueId || !Array.isArray(pending.slots) || pending.slots.length !== slotIds.length ||
            !pending.slots.every(slot => slotIds.includes(slot.id))) pending = null;
        stepper(panel, 1);

        const grid = el('div', 'co-grid');
        const main = el('div', 'co-main');
        const aside = el('aside', 'co-aside');
        const summary = el('section', 'co-card co-summary');
        summary.append(el('h2', null, 'Đơn đặt sân'),
            summaryHead(venue.name, 'Ngày đặt: ' + displayDate(pending?.date || query.get('date'))));
        const date = displayDate(pending?.date || query.get('date'));
        if (pending?.slots?.length) {
            summary.append(slotList(pending.slots, date));
            const sum = pending.slots.reduce((total, slot) => total + Number(slot.price || 0), 0);
            const line = priceLine('Tiền sân');
            line.value.textContent = currency.format(sum);
            const total = priceLine('Tạm tính', 'co-total');
            total.value.textContent = currency.format(sum);
            const lines = el('dl', 'co-lines');
            lines.append(line.row, total.row);
            summary.append(lines);
        }
        summary.append(el('p', 'co-note', 'Dịch vụ bổ trợ và mã giảm giá được chọn ở bước thanh toán tiếp theo.'));
        aside.append(summary);

        const contact = card('Thông tin người đặt', 'Dùng để chủ sân liên hệ khi cần');
        const form = el('form', 'co-form');
        field(form, 'Họ và tên', 'contactName', { required: '', maxlength: 120, autocomplete: 'name' }).value = profile.fullName || '';
        field(form, 'Số điện thoại', 'contactPhone', { required: '', type: 'tel', maxlength: 30, autocomplete: 'tel' }).value = profile.phone || '';
        field(form, 'Email', 'contactEmail', { required: '', type: 'email', maxlength: 254, autocomplete: 'email' }).value = sessionEmail;
        field(form, 'Ghi chú (không bắt buộc)', 'note', { maxlength: 500 }, 'textarea');
        const submit = action('Xác nhận và giữ sân');
        submit.classList.add('co-pay');
        const back = node('button', 'Quay lại', { type: 'button', class: 'co-back' });
        const returnToVenue = () => {
            const destination = new URL('courts-details.html', location.href);
            destination.searchParams.set('id', venueId);
            const selectedDate = pending?.date || query.get('date');
            if (selectedDate) destination.searchParams.set('date', selectedDate);
            location.assign(destination.href);
        };
        back.addEventListener('click', () => {
            const previous = document.referrer ? new URL(document.referrer) : null;
            if (previous?.origin === location.origin && previous.pathname.endsWith('/courts-details.html')) {
                history.back();
                return;
            }
            returnToVenue();
        });
        form.append(submit, back);
        contact.append(form, status);
        main.append(contact);
        grid.append(main, aside);
        panel.append(grid);

        wire(form, status, async values => {
            const body = Object.fromEntries([...values].map(([key, value]) => [key, value.trim()]));
            let result;
            try {
                result = await write('bookings', 'POST', { ...body, venueId, slotIds });
            } catch (error) {
                return reportBookingError(error, status, submit, venueId, pending?.date || query.get('date'));
            }
            sessionStorage.removeItem('sportgoApiPendingBooking');
            location.replace('checkout.html?booking=' + encodeURIComponent(result.booking_id));
        });
        return;
    }

    // ===== Bước 3: dịch vụ, voucher, thanh toán =====
    const route = 'bookings/' + encodeURIComponent(bookingId);
    const booking = await api.request(route, secured);
    const pending = booking.status === 'pending_payment';
    const statusText = (STATUS[booking.status] || [booking.status])[0];
    const statusTone = (STATUS[booking.status] || [booking.status || 'Không xác định', 'bad'])[1];
    stepper(panel, pending ? 2 : 3);

    const grid = el('div', 'co-grid');
    const main = el('div', 'co-main');
    const aside = el('aside', 'co-aside');
    const summary = el('section', 'co-card co-summary');
    const contact = card('Thông tin người đặt');
    const slots = booking.slots || [];
    const bookingDate = slots.length ? shortDate.format(new Date(slots[0].startAt)) : 'Đang cập nhật';

    const holdBanner = el('div', 'co-hold');
    const holdLabel = el('span', null, 'Sân được giữ trong');
    const holdClock = el('strong', null, '--:--');
    holdClock.setAttribute('aria-live', 'off');
    holdBanner.append(holdLabel, holdClock);
    summary.append(holdBanner,
        summaryHead(booking.venueName, `Mã đơn ${formatShortCode(booking.bookingCode)} · ${bookingDate}`),
        slotList(slots, bookingDate));

    if (booking.services?.length) {
        const services = el('div', 'co-order-services');
        services.append(el('strong', null, 'Dịch vụ bổ trợ'));
        const serviceList = el('ul');
        for (const service of booking.services) {
            const item = el('li');
            item.append(el('span', null, `${service.name} × ${service.quantity}`),
                el('span', null, currency.format(service.subtotal ?? (Number(service.unitPrice || 0) * Number(service.quantity || 0)))));
            serviceList.append(item);
        }
        services.append(serviceList);
        summary.append(services);
    }

    // Bảng giá: tiền sân, dịch vụ, giảm giá, tổng
    const lines = el('dl', 'co-lines');
    const court = priceLine('Tiền sân');
    const service = priceLine('Dịch vụ bổ trợ');
    const discount = priceLine('Giảm giá', 'co-discount');
    const total = priceLine('Tổng cộng', 'co-total');
    lines.append(court.row, service.row, discount.row, total.row);
    summary.append(lines);
    aside.append(summary);

    const state = {
        court: Number(booking.courtSubtotal || 0), service: Number(booking.serviceSubtotal || 0),
        discount: Number(booking.discountAmount || 0), voucher: booking.voucherCode || '', syncing: false
    };
    const payLabel = el('span');
    const render = () => {
        const sum = Math.max(0, state.court + state.service - state.discount);
        court.value.textContent = currency.format(state.court);
        service.value.textContent = currency.format(state.service);
        discount.row.hidden = !state.discount;
        discount.row.querySelector('dt').textContent = state.voucher ? `Giảm giá · ${state.voucher}` : 'Giảm giá';
        discount.value.textContent = '−' + currency.format(state.discount);
        total.value.textContent = currency.format(sum);
        total.row.classList.toggle('is-busy', state.syncing);
        payLabel.textContent = 'Thanh toán ' + currency.format(sum);
        renderVoucher?.();
    };
    let renderVoucher;

    // Thông tin người đặt (chỉ đọc) + trạng thái
    const info = el('dl', 'co-contact');
    for (const [label, value] of [
        ['Họ và tên', booking.contactName || profile.fullName], ['Điện thoại', booking.contactPhone || profile.phone],
        ['Email', booking.contactEmail || sessionEmail]
    ]) {
        const row = el('div');
        row.append(el('dt', null, label), el('dd', null, value || 'Chưa cập nhật'));
        info.append(row);
    }
    contact.append(info);

    const statusLabel = node('p', null, { class: 'checkout-booking-status' });
    let doneCard = null;
    statusLabel.append(node('span', 'Trạng thái: ', { class: 'co-status-label' }),
        node('span', bookingStatusLine(booking), { class: `co-pill co-pill--${statusTone}` }));
    contact.append(statusLabel);

    if (booking.status === 'confirmed' && booking.cancellationRequest?.status !== 'pending') {
        const cancelAction = node('details', null, { class: 'checkout-record-action' });
        cancelAction.append(node('summary', 'Hủy đơn đặt sân'));
        const cancelForm = node('form', null, { class: 'checkout-record-action-form' });
        field(cancelForm, 'Lý do hủy', 'reason', { required: '', maxlength: 300 });
        cancelForm.append(action('Gửi yêu cầu hủy'));
        cancelAction.append(cancelForm);
        contact.append(cancelAction);
        wire(cancelForm, status, async values => {
            const reason = String(values.get('reason') || '').trim();
            if (!reason) throw new Error('INVALID_CANCELLATION_REASON');
            if (!await confirmAction('Bạn có muốn gửi yêu cầu hủy đơn này?')) { status.textContent = ''; return; }
            try {
                await write('bookings/' + bookingId + '/cancel', 'POST', { reason });
            } catch (error) {
                throw friendly(error);
            }
            booking.status = 'cancelled_refund_pending';
            booking.cancellationRequest = { status: 'pending', reason };
            statusLabel.replaceChildren(
                node('span', 'Trạng thái: ', { class: 'co-status-label' }),
                node('span', bookingStatusLine(booking), { class: 'co-pill co-pill--wait' }));
            holdLabel.textContent = 'Trạng thái đơn';
            holdClock.textContent = 'Đã hủy · Chờ hoàn tiền';
            if (doneCard) {
                doneCard.querySelector('h2').textContent = bookingStatusLine(booking);
                doneCard.querySelector('p').textContent = 'Đã ghi nhận lý do hủy. Đơn đang chờ Admin hoàn tiền.';
            }
            cancelAction.remove();
            status.textContent = 'Đã ghi nhận hủy đơn. Đơn đang chờ Admin hoàn tiền.';
        });
    } else if (booking.status === 'confirmed' && booking.cancellationRequest?.status === 'pending') {
        contact.append(node('p', 'Yêu cầu hủy đã được gửi và đang chờ Admin xử lý.', { class: 'co-note' }));
    }
    main.append(contact);

    if (booking.review) {
        const reviewDisplay = node('section', null, { class: 'account-review-display', 'aria-label': 'Đánh giá của bạn' });
        const reviewHeading = node('div', null, { class: 'account-review-heading' });
        reviewHeading.append(node('strong', 'Đánh giá của bạn'), node('span', booking.venueName || 'Sân thể thao'));

        const rating = Math.max(1, Math.min(5, Number(booking.review.rating) || 0));
        const ratingLine = node('div', null, { class: 'account-review-display-rating', 'aria-label': `${rating} trên 5 sao` });
        const starList = node('span', null, { class: 'account-review-display-stars', 'aria-hidden': 'true' });
        for (let score = 1; score <= 5; score++) {
            starList.append(node('i', null, { class: `${score <= rating ? 'fa-solid' : 'fa-regular'} fa-star` }));
        }
        ratingLine.append(starList, node('strong', `${rating}/5`));

        const comment = node('p', booking.review.comment?.trim() || 'Không có nhận xét.', {
            class: 'account-review-display-comment'
        });
        reviewDisplay.append(reviewHeading, ratingLine, comment);
        contact.append(reviewDisplay);
    } else if (['confirmed', 'completed'].includes(booking.status)
        && booking.paymentStatus === 'success' && !booking.review) {
        const reviewAction = node('div', null, { class: 'checkout-review-action' });
        const reviewButton = node('button', null, {
            class: 'checkout-review-cta', type: 'button',
            'aria-label': 'Mở biểu mẫu đánh giá sân'
        });
        reviewButton.append(node('i', null, { class: 'fa-solid fa-star', 'aria-hidden': 'true' }),
            document.createTextNode(' Đánh giá sân ngay'));
        const reviewForm = node('form', null, { class: 'checkout-record-action-form account-review-form' });
        reviewForm.hidden = true;
        const reviewHeading = node('div', null, { class: 'account-review-heading' });
        reviewHeading.append(node('strong', 'Đánh giá trải nghiệm'), node('span', booking.venueName || 'Sân thể thao'));
        reviewForm.append(reviewHeading);
        const ratingPicker = node('fieldset', null, { class: 'checkout-rating-picker' });
        ratingPicker.append(node('legend', 'Chọn số sao'));
        const ratingValue = node('input', null, { type: 'hidden', name: 'rating', value: '0' });
        const stars = node('div', null, { class: 'checkout-rating-stars', role: 'group', 'aria-label': 'Chọn từ 1 đến 5 sao' });
        const ratingLabel = node('span', 'Chưa chọn sao', { class: 'checkout-rating-label', 'aria-live': 'polite' });
        const ratingNames = ['', 'Rất tệ', 'Chưa tốt', 'Bình thường', 'Tốt', 'Tuyệt vời'];
        const starButtons = [];
        const paintStars = (value, preview = false) => {
            starButtons.forEach((star, index) => {
                const active = index < value;
                star.textContent = active ? '★' : '☆';
                star.classList.toggle('is-selected', active);
                if (!preview) star.setAttribute('aria-pressed', String(active && index === value - 1));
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
                ratingValue.value = String(score);
                ratingLabel.textContent = `${score} sao`;
                paintStars(score);
            });
            starButtons.push(star);
            stars.append(star);
        }
        stars.addEventListener('mouseleave', () => paintStars(Number(ratingValue.value) || 0));
        stars.addEventListener('focusout', event => {
            if (!stars.contains(event.relatedTarget)) paintStars(Number(ratingValue.value) || 0);
        });
        ratingPicker.append(ratingValue, stars, ratingLabel);
        reviewForm.append(ratingPicker);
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
        reviewForm.append(criteriaBox);
        const comment = field(reviewForm, 'Chia sẻ trải nghiệm của bạn', 'comment', {
            maxlength: 2000, placeholder: 'Mặt sân, dịch vụ, tiện ích… Điều gì khiến bạn hài lòng hoặc cần cải thiện?'
        }, 'textarea');
        comment.required = true;
        const reviewSubmit = action('Gửi đánh giá');
        const reviewCancel = action('Đóng', 'button');
        reviewCancel.classList.add('account-review-cancel');
        const reviewResult = message('');
        reviewCancel.addEventListener('click', () => {
            reviewForm.hidden = true;
            reviewButton.hidden = false;
        });
        reviewForm.append(reviewSubmit, reviewCancel, reviewResult);
        reviewButton.addEventListener('click', () => {
            reviewButton.hidden = true;
            reviewForm.hidden = false;
            reviewForm.querySelector('.checkout-rating-star')?.focus();
        });
        reviewAction.append(reviewButton, reviewForm);
        contact.append(reviewAction);
        reviewForm.addEventListener('click', event => event.stopPropagation());
        reviewForm.addEventListener('submit', async event => {
            event.preventDefault();
            event.stopPropagation();
            const rating = Number(ratingValue.value);
            if (rating < 1 || rating > 5) {
                reviewResult.textContent = 'Vui lòng chọn số sao để đánh giá.';
                return;
            }
            reviewSubmit.disabled = true;
            try {
                await write('customer/reviews/' + bookingId, 'POST', {
                    rating, comment: comment.value.trim()
                });
                reviewAction.remove();
                status.textContent = 'Đã gửi đánh giá.';
            } catch (error) {
                reviewResult.textContent = error.message || 'Chưa gửi được đánh giá. Vui lòng thử lại.';
                reviewSubmit.disabled = false;
            }
        });
    }


    let timerId = null;
    const paymentForm = el('form', 'co-pay-form');
    paymentForm.noValidate = true;
    if (pending) {
        const venue = await api.request('catalog/venues/' + encodeURIComponent(booking.venueId));
        // --- Dịch vụ bổ trợ ---
        const servicesCard = card('Dịch vụ bổ trợ', 'Không bắt buộc');
        const services = venue.services || [];
        const choices = () => [...paymentForm.querySelectorAll('[data-service-id]')]
            .map(input => ({ serviceId: input.dataset.serviceId, quantity: Math.min(20, Math.max(0, Math.floor(Number(input.value) || 0))) }))
            .filter(item => item.quantity > 0);
        const localServiceTotal = () => [...paymentForm.querySelectorAll('[data-service-id]')]
            .reduce((sum, input) => sum + Math.min(20, Math.max(0, Math.floor(Number(input.value) || 0))) * Number(input.dataset.servicePrice || 0), 0);
        if (services.length) {
            const list = el('div', 'co-services');
            for (const item of services) {
                const existing = booking.services?.find(entry => entry.id === item.id);
                const row = el('label', 'co-service');
                const text = el('span');
                text.append(el('strong', null, item.name), el('small', null, currency.format(item.price) + ' / ' + (item.unit || 'lượt')));
                const quantity = node('input', null, {
                    type: 'number', min: '0', max: '20', step: '1', inputmode: 'numeric',
                    'aria-label': 'Số lượng ' + item.name, 'data-service-id': item.id, 'data-service-price': item.price
                });
                quantity.value = String(existing?.quantity || 0);
                row.append(text, quantity);
                list.append(row);
            }
            servicesCard.append(list);
        } else {
            servicesCard.append(el('p', 'co-note', 'Địa điểm hiện chưa có dịch vụ bổ trợ.'));
        }

        // --- Mã giảm giá ---
        const voucherCard = card('Mã giảm giá', 'Mỗi đơn dùng 1 mã');
        const inputRow = el('div', 'co-voucher-row');
        const codeInput = node('input', null, {
            type: 'text', name: 'voucherCode', maxlength: '60', autocomplete: 'off', autocapitalize: 'characters',
            spellcheck: 'false', placeholder: 'Nhập mã giảm giá', 'aria-label': 'Mã giảm giá', 'aria-describedby': 'co-voucher-msg'
        });
        const applyButton = node('button', 'Áp dụng', { type: 'button', class: 'co-apply' });
        inputRow.append(codeInput, applyButton);
        const voucherMsg = node('p', null, { id: 'co-voucher-msg', class: 'co-voucher-msg', role: 'status', 'aria-live': 'polite' });
        const applied = el('div', 'co-ticket');
        applied.hidden = true;
        const offerBox = el('div', 'co-offer-list');
        offerBox.hidden = true;
        voucherCard.append(applied, inputRow, voucherMsg, offerBox);

        const offers = [];
        const estimate = (order, o) => {
            let value = o.discountType === 'percentage' ? Math.round(order * Number(o.discountValue) / 100) : Number(o.discountValue);
            if (o.maximum) value = Math.min(value, Number(o.maximum));
            return Math.max(0, Math.min(value, order));
        };
        const say = (text, tone = '') => {
            voucherMsg.textContent = text;
            voucherMsg.dataset.tone = tone;
        };

        renderVoucher = () => {
            const has = Boolean(state.voucher);
            applied.hidden = !has;
            inputRow.hidden = has;
            if (has) {
                const left = el('div');
                left.append(el('small', null, 'Đã áp dụng'), el('strong', null, state.voucher));
                const saving = el('span', null, state.syncing ? 'Đang tính…' : `Tiết kiệm ${currency.format(state.discount)}`);
                const remove = node('button', 'Gỡ mã', { type: 'button', class: 'co-remove' });
                remove.addEventListener('click', () => applyVoucher(''));
                applied.replaceChildren(left, saving, remove);
            }
            const order = state.court + state.service;
            offerBox.hidden = has || !offers.length;
            offerBox.replaceChildren();
            if (!offerBox.hidden) {
                for (const offer of offers) {
                    const short = Number(offer.minimum || 0) - order;
                    const unavailableLabels = {
                        not_started: 'Chưa bắt đầu', expired: 'Đã hết hạn',
                        usage_limit: 'Đã hết lượt', user_limit: 'Bạn đã dùng hết lượt'
                    };
                    const unavailable = offer.unavailableReason
                        ? unavailableLabels[offer.unavailableReason] || 'Chưa thể áp dụng' : '';
                    const rule = offer.discountType === 'percentage' ? `Giảm ${Number(offer.discountValue)}%` : `Giảm ${currency.format(offer.discountValue)}`;
                    const terms = [offer.maximum ? `tối đa ${currency.format(offer.maximum)}` : '',
                        Number(offer.minimum) > 0 ? `đơn từ ${currency.format(offer.minimum)}` : '',
                        offer.expiresAt ? `HSD ${shortDate.format(new Date(offer.expiresAt))}` : ''].filter(Boolean).join(' · ');
                    const text = el('div');
                    text.append(el('small', null, offer.name || 'Voucher toàn hệ thống'),
                        el('strong', null, offer.code),
                        el('span', null, `${rule}${terms ? ' · ' + terms : ''}`));
                    const use = node('button', unavailable || (short > 0 ? `Còn thiếu ${currency.format(short)}` : 'Dùng mã'), {
                        type: 'button', class: 'co-use'
                    });
                    const canApply = !unavailable && short <= 0;
                    use.disabled = !canApply;
                    if (canApply) text.append(el('em', null, `Tiết kiệm khoảng ${currency.format(estimate(order, offer))} cho đơn này`));
                    use.addEventListener('click', () => applyVoucher(offer.code));
                    const offerItem = el('div', 'co-offer');
                    offerItem.append(text, use);
                    offerBox.append(offerItem);
                }
            }
        };

        // Gửi dịch vụ + mã hiện tại lên máy chủ để tính lại giảm giá chính xác (đồng thời giữ chỗ mã)
        let timer;
        async function sync(code) {
            clearTimeout(timer);
            if (booking.status !== 'pending_payment' || Date.parse(booking.expiresAt) <= Date.now()) {
                throw new Error('BOOKING_EXPIRED');
            }
            paymentForm.inert = true;
            state.syncing = true;
            render();
            try {
                const result = await write(route + '/checkout', 'PUT', { services: choices(), voucherCode: code || null });
                state.court = Number(result.court_subtotal ?? state.court);
                state.service = Number(result.service_subtotal || 0);
                state.discount = Number(result.discount_amount || 0);
                state.voucher = code || '';
                return result;
            } finally {
                state.syncing = false;
                paymentForm.inert = booking.status !== 'pending_payment' || Date.parse(booking.expiresAt) <= Date.now();
                render();
            }
        }

        let busy = false;
        async function applyVoucher(raw) {
            const code = String(raw).trim().toUpperCase();
            if (busy) return;
            if (code && Date.parse(booking.expiresAt) <= Date.now()) return say(ERRORS.BOOKING_EXPIRED, 'error');
            busy = true;
            applyButton.disabled = true;
            say(code ? 'Đang kiểm tra mã…' : 'Đang gỡ mã…');
            try {
                await sync(code);
                codeInput.value = '';
                say(code ? `Đã áp dụng mã ${code}. Bạn tiết kiệm ${currency.format(state.discount)}.` : 'Đã gỡ mã giảm giá.', code ? 'ok' : '');
            } catch (error) {
                say(friendly(error).message, 'error');
                codeInput.select?.();
            } finally {
                busy = false;
                applyButton.disabled = false;
            }
        }
        applyButton.addEventListener('click', () => {
            if (!codeInput.value.trim()) return say('Vui lòng nhập mã giảm giá.', 'error');
            applyVoucher(codeInput.value);
        });
        codeInput.addEventListener('keydown', event => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            applyButton.click();
        });
        codeInput.addEventListener('input', () => { if (voucherMsg.dataset.tone === 'error') say(''); });

        // Đổi số lượng dịch vụ: cập nhật tạm ngay, nếu đang có mã thì tính lại giảm giá sau 0,6 giây
        paymentForm.addEventListener('input', event => {
            if (!event.target.matches('[data-service-id]')) return;
            state.service = localServiceTotal();
            if (!state.voucher) return render();
            state.syncing = true;
            render();
            clearTimeout(timer);
            timer = setTimeout(async () => {
                const code = state.voucher;
                try {
                    await sync(code);
                    say('');
                } catch (error) {
                    if (['MIN_ORDER_NOT_MET', 'INVALID_DISCOUNT_AMOUNT'].includes(error.message)) {
                        try {
                            await sync('');
                            say(`Đã gỡ mã ${code} vì đơn không còn đủ điều kiện.`, 'error');
                        } catch (inner) { say(friendly(inner).message, 'error'); }
                    } else {
                        state.syncing = false;
                        render();
                        say(friendly(error).message, 'error');
                    }
                }
            }, 600);
        });

        // --- Thanh toán ---
        const payCard = card('Thanh toán');
        const method = el('label', 'co-method');
        const radio = node('input', null, { type: 'radio', name: 'paymentProvider', value: 'gateway' });
        radio.checked = true;
        const methodText = el('span');
        methodText.append(el('strong', null, 'VNPay (môi trường thử nghiệm)'), el('small', null, 'Chỉ dùng thẻ thử nghiệm của VNPay. Không nhập thông tin thẻ thật.'));
        method.append(radio, methodText);
        const pay = node('button', null, { type: 'submit', class: 'co-pay' });
        const lock = node('span', '🔒', { 'aria-hidden': 'true' });
        pay.append(lock, payLabel);
        const back = node('button', 'Quay lại', { type: 'button', class: 'co-back' });
        payCard.append(method, pay, back,
            el('p', 'co-note', 'Nếu quay lại, đơn đang giữ sân và dữ liệu liên quan sẽ bị xóa.'));

        back.addEventListener('click', async () => {
            if (!await confirmAction('Quay lại và xóa đơn đang giữ sân? Khung giờ sẽ được mở lại cho khách khác.')) return;
            back.disabled = true;
            status.textContent = 'Đang xóa đơn và giải phóng khung giờ…';
            try {
                await write(route, 'DELETE');
                sessionStorage.removeItem('sportgoApiPendingBooking');
                sessionStorage.removeItem('sportgo.paymentBooking');
                const destination = new URL('courts-details.html', location.href);
                destination.searchParams.set('id', booking.venueId);
                destination.searchParams.set('source', 'api');
                if (slots[0]?.startAt) {
                    destination.searchParams.set('date', new Intl.DateTimeFormat('sv-SE', {
                        timeZone: 'Asia/Ho_Chi_Minh'
                    }).format(new Date(slots[0].startAt)));
                }
                location.replace(destination.href);
            } catch (error) {
                sessionStorage.removeItem('sportgoApiPendingBooking');
                sessionStorage.setItem('sportgo.checkoutBackNotice', error.message === 'PAYMENT_ALREADY_INITIATED'
                    ? 'Đơn đã có giao dịch thanh toán nên chưa thể xóa. Bạn đã quay lại; đơn vẫn giữ khung giờ đến khi hết hạn. Vui lòng kiểm tra Lịch sử đặt sân để theo dõi.'
                    : 'Chưa xác nhận được việc xóa đơn. Bạn đã quay lại; đơn có thể vẫn giữ khung giờ. Vui lòng kiểm tra Lịch sử đặt sân để theo dõi.');
                returnToVenue();
            }
        });

        paymentForm.append(servicesCard, voucherCard, payCard);
        main.append(paymentForm);

        // Ưu đãi gợi ý (không bắt buộc, lỗi thì bỏ qua)
        api.request('customer/vouchers/available', secured).then(data => {
            if (Array.isArray(data)) {
                offers.push(...data.filter(item => item?.code));
                render();
            }
        }).catch(() => {});

        wire(paymentForm, status, async () => {
            if (state.syncing || busy) throw new Error('Đang tính lại tổng tiền. Vui lòng chờ trước khi thanh toán.');
            if (Date.parse(booking.expiresAt) <= Date.now()) throw new Error(ERRORS.BOOKING_EXPIRED);
            const typed = codeInput.value.trim().toUpperCase();
            if (typed && typed !== state.voucher) {
                await applyVoucher(typed);
                throw new Error(state.voucher === typed
                    ? 'Đã áp dụng mã giảm giá. Hãy kiểm tra lại tổng tiền rồi bấm Thanh toán.'
                    : 'Mã giảm giá chưa áp dụng được. Hãy sửa mã hoặc xóa mã trước khi thanh toán.');
            }
            try {
                const displayed = state.court + state.service - state.discount;
                const result = await sync(state.voucher);
                if (Number(result.total_amount) !== displayed) {
                    throw new Error('Tổng tiền đã thay đổi. Hãy kiểm tra lại trước khi thanh toán.');
                }
                if (paymentForm.inert) throw new Error('BOOKING_EXPIRED');
                paymentForm.inert = true;
                const payment = await write('payments/vnpay/' + encodeURIComponent(bookingId), 'POST');
                const target = new URL(payment.paymentUrl);
                if (target.origin !== 'https://sandbox.vnpayment.vn' || target.pathname !== '/paymentv2/vpcpay.html') {
                    throw new Error('Địa chỉ VNPay Sandbox không hợp lệ.');
                }
                sessionStorage.setItem('sportgo.paymentBooking', bookingId);
                location.assign(target.href);
            } catch (error) {
                paymentForm.inert = booking.status !== 'pending_payment' || Date.parse(booking.expiresAt) <= Date.now();
                const day = slots[0]?.startAt && new Intl.DateTimeFormat('sv-SE', {
                    timeZone: 'Asia/Ho_Chi_Minh'
                }).format(new Date(slots[0].startAt));
                return reportBookingError(error, status, pay, booking.venueId, day);
            }
        });
    } else {
        holdBanner.classList.add('is-inactive');
        holdLabel.textContent = 'Trạng thái giữ sân';
        holdClock.textContent = booking.status === 'confirmed' || booking.status === 'completed'
            ? 'Đã thanh toán' : statusText;
        doneCard = card(statusText);
        doneCard.append(el('p', 'co-note', 'Đơn đặt sân này không còn ở bước thanh toán.'));
        main.append(doneCard);
    }
    render();

    grid.append(main, aside);
    panel.append(grid, status);

    if (pending && booking.expiresAt) {
        const tick = () => {
            const remaining = Math.max(0, Date.parse(booking.expiresAt) - Date.now());
            const minutes = String(Math.floor(remaining / 60000)).padStart(2, '0');
            const seconds = String(Math.floor((remaining % 60000) / 1000)).padStart(2, '0');
            holdClock.textContent = `${minutes}:${seconds}`;
            holdBanner.classList.toggle('is-warning', remaining <= 60000);
            if (remaining <= 0) {
                clearInterval(timerId);
                holdClock.textContent = '00:00';
                status.textContent = 'Thời gian giữ sân đã hết. Hãy quay lại lịch sân để chọn khung giờ khác.';
                for (const control of paymentForm.querySelectorAll('input, button')) control.disabled = true;
            }
        };
        timerId = window.setInterval(tick, 1000);
        tick();
        window.addEventListener('pagehide', () => clearInterval(timerId), { once: true });
        // Returning from VNPay via Back can restore a frozen countdown and a locked form.
        window.addEventListener('pageshow', event => {
            if (event.persisted) location.reload();
        });
    }
}

run(checkout);
