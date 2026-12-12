import { api, query, currency, secured, write, node, field, action, message, link, section, wire, requireSession, run } from './live-pages.js';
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
    const panel = section(bookingId ? 'Thanh toán đặt sân' : 'Xác nhận đặt sân');
    const path = node('nav', null, { class: 'sg-crumbs', 'aria-label': 'Các bước đặt sân' });
    path.append(node('a', 'Chọn sân', { href: 'courts.html' }), document.createTextNode(' / Xác nhận / Thanh toán'));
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

    const statusLabel = node('p', 'Trạng thái: ' + booking.status, { class: 'checkout-booking-status' });
    contact.append(statusLabel);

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
        const paymentOptions = [
            ['bank', 'Chuyển khoản ngân hàng'],
            ['wallet', 'Ví điện tử'],
            ['gateway', 'Cổng thanh toán trực tuyến · VNPay'],
        ];
        for (const [value, label] of paymentOptions) {
            const methodLabel = node('label', null, { class: 'checkout-payment-option' });
            const radio = node('input', null, { type: 'radio', name: 'paymentProvider', value });
            if (value === 'gateway') radio.checked = true;
            methodLabel.append(radio, node('span', label));
            method.append(methodLabel);
        }
        method.append(node('small', 'Thanh toán hiện được xử lý qua VNPay; ngân hàng hoặc ví khả dụng sẽ được chọn tại cổng thanh toán.'));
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
            location.assign(payment.paymentUrl);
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
