import { api, query, currency, secured, write, node, field, action, message, link, section, wire, requireSession, run } from './live-pages.js';
import { confirmAction } from './ui-components.js';
const shortDate = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh'
});

function displayDate(value) {
    if (!value) return 'Đang cập nhật';
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00+07:00` : value;
    return shortDate.format(new Date(normalized));
}

function addSectionTitle(container, title) {
    container.append(node('h2', title));
}

function slotTime(slot) {
    if (!slot.startAt || !slot.endAt) {
        const start = String(slot.time || '').slice(0, 5);
        const hour = Number(start.slice(0, 2));
        return start ? `${start} – ${String((hour + 1) % 24).padStart(2, '0')}:00` : 'Đang cập nhật';
    }
    const start = new Date(slot.startAt);
    const end = new Date(slot.endAt);
    const format = new Intl.DateTimeFormat('vi-VN', {
        hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh'
    });
    return `${format.format(start)} – ${format.format(end)}`;
}

function showContact(container, { fullName, phone, email }) {
    const rows = [
        ['Họ và tên', fullName || 'Chưa cập nhật'],
        ['Điện thoại', phone || 'Chưa cập nhật'],
        ['Email', email || 'Chưa cập nhật'],
    ];
    const list = node('dl', null, { class: 'checkout-contact-list' });
    for (const [label, value] of rows) {
        list.append(node('dt', label), node('dd', value));
    }
    container.append(list);
}

function addSlotTable(container, slots) {
    const table = node('table', null, { class: 'checkout-slots-table' });
    const head = node('thead');
    const header = node('tr');
    for (const label of ['Sân', 'Khung giờ', 'Giá']) header.append(node('th', label));
    head.append(header);
    const body = node('tbody');
    for (const slot of slots) {
        const row = node('tr');
        row.append(
            node('td', slot.courtName || slot.name || 'Sân'),
            node('td', slotTime(slot)),
            node('td', currency.format(slot.unitPrice ?? slot.price)),
        );
        body.append(row);
    }
    table.append(head, body);
    const wrap = node('div', null, { class: 'checkout-slots-wrap' });
    wrap.append(table);
    container.append(wrap);
    return table;
}

async function checkout() {
    const bookingId = query.get('booking');
    const panel = section(bookingId ? 'Chi tiết hóa đơn đặt sân' : 'Xác nhận đặt sân');
    const path = node('nav', null, { class: 'sg-crumbs', 'aria-label': 'Điều hướng vị trí' });
    if (bookingId) {
        path.append(node('a', 'Lịch sử đặt sân', { href: 'booking-history.html' }),
            document.createTextNode(' / Chi tiết đặt sân'));
    } else {
        path.append(node('a', 'Chọn sân', { href: 'courts.html' }),
            document.createTextNode(' / Xác nhận / Thanh toán'));
    }
    panel.prepend(path);
    if (!requireSession(panel)) return;

    const status = message('');
    const profile = await api.request('auth/me', secured);
    const sessionEmail = api.session()?.user?.email || '';

    if (!bookingId) {
        const venueId = query.get('venue');
        const slotIds = query.getAll('slot');
        if (!venueId || !slotIds.length) {
            panel.append(link('Chọn sân để đặt', 'courts.html'));
            return;
        }
        const [venue, pending] = await Promise.all([
            api.request('catalog/venues/' + encodeURIComponent(venueId)),
            Promise.resolve((() => {
                try { return JSON.parse(sessionStorage.getItem('sportgoApiPendingBooking')); }
                catch { return null; }
            })())
        ]);

        const layout = node('div', null, { class: 'checkout-flow-grid' });
        const summary = node('section', null, { class: 'checkout-card checkout-summary-card' });
        addSectionTitle(summary, 'Thông tin đặt sân');
        const venueBlock = node('div', null, { class: 'checkout-venue-summary' });
        venueBlock.append(node('strong', venue.name), node('span', 'Ngày đặt: ' + displayDate(pending?.date || query.get('date'))));
        summary.append(venueBlock);
        addSlotTable(summary, pending?.slots || []);
        if (pending?.slots?.length) {
            const selectedTotal = pending.slots.reduce((sum, slot) => sum + Number(slot.price || 0), 0);
            const estimate = node('div', null, { class: 'checkout-initial-total' });
            estimate.append(node('span', 'Tổng tiền sân'), node('strong', currency.format(selectedTotal)));
            summary.append(estimate);
        }

        const contact = node('section', null, { class: 'checkout-card checkout-contact-card' });
        addSectionTitle(contact, 'Thông tin người đặt');
        const form = node('form', null, { class: 'checkout-contact-form' });
        field(form, 'Họ và tên', 'contactName', { required: '', maxlength: 120, autocomplete: 'name' }).value = profile.fullName || '';
        field(form, 'Số điện thoại', 'contactPhone', { required: '', type: 'tel', maxlength: 30, autocomplete: 'tel' }).value = profile.phone || '';
        field(form, 'Email', 'contactEmail', { required: '', type: 'email', maxlength: 254, autocomplete: 'email' }).value = sessionEmail;
        field(form, 'Ghi chú (không bắt buộc)', 'note', { maxlength: 500 }, 'textarea');
        form.append(action('Xác nhận thông tin và giữ sân'));
        contact.append(form, status);
        layout.append(summary, contact);
        panel.append(layout);

        wire(form, status, async values => {
            const body = Object.fromEntries([...values].map(([key, value]) => [key, value.trim()]));
            const result = await write('bookings', 'POST', { ...body, venueId, slotIds });
            sessionStorage.removeItem('sportgoApiPendingBooking');
            location.replace('checkout.html?booking=' + encodeURIComponent(result.booking_id));
        });
        return;
    }

    const route = 'bookings/' + encodeURIComponent(bookingId);
    const booking = await api.request(route, secured);
    const venue = await api.request('catalog/venues/' + encodeURIComponent(booking.venueId));
    const layout = node('div', null, { class: 'checkout-flow-grid' });
    const summary = node('section', null, { class: 'checkout-card checkout-summary-card' });
    const contact = node('section', null, { class: 'checkout-card checkout-contact-card' });
    addSectionTitle(summary, 'Thông tin đặt sân');
    addSectionTitle(contact, 'Thông tin người đặt');

    const holdBanner = node('div', null, { class: 'checkout-hold-banner' });
    const holdLabel = node('span', 'Sân được giữ trong:');
    const holdClock = node('strong', 'Đang kiểm tra…', { 'aria-live': 'polite' });
    holdBanner.append(holdLabel, holdClock);
    summary.append(holdBanner);

    const venueBlock = node('div', null, { class: 'checkout-venue-summary' });
    venueBlock.append(node('strong', booking.venueName), node('span', 'Mã đơn: ' + booking.bookingCode));
    summary.append(venueBlock);

    const slots = booking.slots || [];
    const bookingDate = slots.length ? shortDate.format(new Date(slots[0].startAt)) : 'Đang cập nhật';
    venueBlock.append(node('span', 'Ngày đặt: ' + bookingDate));
    addSlotTable(summary, slots);

    const totals = node('dl', null, { class: 'checkout-price-summary' });
    const courtTotal = node('dd', currency.format(booking.courtSubtotal || 0));
    const serviceTotal = node('dd', currency.format(booking.serviceSubtotal || 0));
    const discountTotal = node('dd', currency.format(booking.discountAmount || 0));
    const total = node('dd', currency.format(booking.totalAmount || 0), { class: 'checkout-grand-total' });
    for (const [label, value] of [
        ['Tiền sân', courtTotal], ['Dịch vụ bổ trợ', serviceTotal], ['Ưu đãi', discountTotal], ['Tổng cộng', total]
    ]) {
        totals.append(node('dt', label), value);
    }
    summary.append(totals);

    showContact(contact, {
        fullName: booking.contactName || profile.fullName,
        phone: booking.contactPhone || profile.phone,
        email: booking.contactEmail || sessionEmail,
    });

    const bookingStatusText = () => {
        if (booking.cancellationRequest?.status === 'pending') return 'Đang chờ Admin xét duyệt';
        if (booking.cancellationRequest?.status === 'rejected') return 'Yêu cầu hủy bị từ chối';
        if (booking.status === 'cancelled_refund_pending') return 'Đã hủy · Chờ hoàn tiền';
        if (booking.status === 'refunded') return 'Đã hoàn tiền';
        if (booking.status === 'cancelled' && booking.refundStatus === 'pending') return 'Đã hủy · Chờ hoàn tiền';
        if (booking.status === 'cancelled' && booking.refundStatus === 'processing') return 'Đã hủy · Đang xử lý hoàn tiền';
        if (booking.status === 'cancelled' && booking.refundStatus === 'success') return 'Đã hoàn tiền';
        const labels = { pending_payment: 'Chờ thanh toán', confirmed: 'Đã xác nhận', completed: 'Hoàn thành', expired: 'Đã hết hạn', cancelled: 'Đã hủy' };
        return labels[booking.status] || booking.status;
    };
    const statusLabel = node('p', 'Trạng thái: ' + bookingStatusText(), { class: 'checkout-booking-status' });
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
            if (!await confirmAction('Bạn có muốn hủy đơn này?')) return;
            const cancellation = await write('bookings/' + bookingId + '/cancel', 'POST', { reason: values.get('reason') });
            booking.cancellationRequest = {
                id: cancellation?.requestId,
                status: cancellation?.requestStatus || 'pending',
                reason: values.get('reason')
            };
            statusLabel.textContent = 'Trạng thái: ' + bookingStatusText();
            cancelAction.remove();
            status.textContent = 'Đã gửi yêu cầu hủy. Đơn vẫn giữ nguyên cho đến khi Admin xét duyệt.';
        });
    }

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
    const pending = booking.status === 'pending_payment';
    const paymentForm = node('form', null, { class: 'checkout-service-form' });
    if (pending) {
        const serviceHeading = node('h3', 'Dịch vụ bổ trợ (không bắt buộc)');
        contact.append(serviceHeading);
        const services = venue.services || [];
        if (services.length) {
            const serviceList = node('div', null, { class: 'checkout-service-list' });
            for (const service of services) {
                const existing = booking.services?.find(item => item.id === service.id);
                const row = node('label', null, { class: 'checkout-service-option' });
                const info = node('span', null, { class: 'checkout-service-info' });
                info.append(node('strong', service.name), node('small', currency.format(service.price) + ' / ' + (service.unit || 'lượt')));
                const quantity = node('input', null, {
                    type: 'number', min: '0', max: '20', step: '1',
                    'aria-label': 'Số lượng ' + service.name,
                    'data-service-id': service.id,
                    'data-service-price': service.price
                });
                quantity.value = String(existing?.quantity || 0);
                row.append(info, quantity);
                serviceList.append(row);
            }
            paymentForm.append(serviceList);
        } else {
            contact.append(node('p', 'Địa điểm hiện chưa có dịch vụ bổ trợ.', { class: 'checkout-no-services' }));
        }

        field(paymentForm, 'Mã voucher (nếu có)', 'voucherCode', { maxlength: 60, autocomplete: 'off' }).value = booking.voucherCode || '';
        const method = node('div', null, { class: 'checkout-payment-method' });
        method.append(node('strong', 'Phương thức thanh toán trực tuyến'));
        const methodLabel = node('label', null, { class: 'checkout-payment-option' });
        const radio = node('input', null, { type: 'radio', name: 'paymentProvider', value: 'gateway' });
        radio.checked = true;
        methodLabel.append(radio, node('span', 'VNPay Sandbox'));
        method.append(methodLabel, node('small', 'Chỉ dùng thẻ thử nghiệm của VNPay. Không nhập thông tin thẻ thật.'));
        paymentForm.append(method);
        paymentForm.append(action('Cập nhật dịch vụ và thanh toán'));
        contact.append(paymentForm);

        const updateEstimate = () => {
            const extra = [...paymentForm.querySelectorAll('[data-service-id]')]
                .reduce((sum, input) => sum + Number(input.value || 0) * Number(input.dataset.servicePrice || 0), 0);
            serviceTotal.textContent = currency.format(extra);
            total.textContent = currency.format(Math.max(0, Number(booking.courtSubtotal || 0) + extra - Number(booking.discountAmount || 0)));
        };
        paymentForm.addEventListener('input', updateEstimate);
        wire(paymentForm, status, async values => {
            if (!pending || Date.parse(booking.expiresAt) <= Date.now()) {
                throw new Error('Thời gian giữ sân đã hết. Vui lòng chọn lại khung giờ.');
            }
            const serviceChoices = [...paymentForm.querySelectorAll('[data-service-id]')]
                .map(input => ({ serviceId: input.dataset.serviceId, quantity: Number(input.value || 0) }))
                .filter(item => item.quantity > 0);
            await write(route + '/checkout', 'PUT', {
                services: serviceChoices,
                voucherCode: values.get('voucherCode') || null
            });
            const payment = await write('payments/vnpay/' + encodeURIComponent(bookingId), 'POST');
            const target = new URL(payment.paymentUrl);
            if (target.origin !== 'https://sandbox.vnpayment.vn' || target.pathname !== '/paymentv2/vpcpay.html') {
                throw new Error('Địa chỉ VNPay Sandbox không hợp lệ.');
            }
            sessionStorage.setItem('sportgo.paymentBooking', bookingId);
            location.assign(target.href);
        });
    } else {
        holdBanner.classList.add('checkout-hold-banner--inactive');
        holdLabel.textContent = 'Trạng thái giữ sân:';
        holdClock.textContent = booking.status === 'confirmed' || booking.status === 'completed'
            ? 'Đã thanh toán' : booking.status;
        contact.append(node('p', 'Đơn đặt sân này không còn ở bước thanh toán.', { class: 'checkout-no-services' }));
    }

    layout.append(summary, contact);
    panel.append(layout, status);

    if (pending && booking.expiresAt) {
        const tick = () => {
            const remaining = Math.max(0, Date.parse(booking.expiresAt) - Date.now());
            const minutes = String(Math.floor(remaining / 60000)).padStart(2, '0');
            const seconds = String(Math.floor((remaining % 60000) / 1000)).padStart(2, '0');
            holdClock.textContent = `${minutes}:${seconds}`;
            holdBanner.classList.toggle('checkout-hold-banner--warning', remaining <= 60000);
            if (remaining <= 0) {
                clearInterval(timerId);
                holdClock.textContent = '00:00';
                status.textContent = 'Thời gian giữ sân đã hết. Hãy quay lại lịch sân để chọn khung giờ khác.';
                for (const control of paymentForm.querySelectorAll('input, button')) control.disabled = true;
            }
        };
        tick();
        timerId = window.setInterval(tick, 1000);
        window.addEventListener('pagehide', () => clearInterval(timerId), { once: true });
    }
}

run(checkout);
