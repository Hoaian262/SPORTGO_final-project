import { api, query, currency, dateTime, secured, write, node, field, action, message, link, section, wire, requireSession, run } from './live-pages.js';

async function checkout() {
    const panel = section(query.has('booking') ? 'Chi tiết đơn đặt sân' : 'Giỏ đặt sân');
    const path = node('nav', null, { class: 'sg-crumbs', 'aria-label': 'Các bước đặt sân' });
    path.append(node('a', 'Chọn sân', { href: 'courts.html' }), document.createTextNode(' / Giữ chỗ / Thanh toán'));
    panel.prepend(path);
    if (!requireSession(panel)) return;
    const status = message('');
    const bookingId = query.get('booking');
    const profile = await api.request('auth/me', secured);
    if (!bookingId) {
        const venueId = query.get('venue');
        const slotIds = query.getAll('slot');
        if (!venueId || !slotIds.length) { panel.append(link('Chọn sân', 'courts.html')); return; }
        panel.append(node('p', 'Đã chọn ' + slotIds.length + ' khung giờ. Giá và tình trạng giữ chỗ được xác nhận khi gửi đơn.', { class: 'sg-state' }));
        const form = node('form', null, { class: 'sg-live-form sg-card' });
        field(form, 'Họ và tên', 'contactName', { required: '', maxlength: 120 }).value = profile.fullName || '';
        field(form, 'Điện thoại', 'contactPhone', { required: '', type: 'tel', maxlength: 30, autocomplete: 'tel' }).value = profile.phone || '';
        field(form, 'Email', 'contactEmail', { required: '', type: 'email', maxlength: 254, autocomplete: 'email' }).value = api.session()?.user?.email || '';
        field(form, 'Ghi chú', 'note', { maxlength: 500 }, 'textarea');
        form.append(action('Đặt và giữ chỗ'));
        panel.append(form, status);
        wire(form, status, async values => {
            const body = Object.fromEntries([...values].filter(([, value]) => value.trim()));
            const result = await write('bookings', 'POST', { ...body, venueId, slotIds });
            sessionStorage.removeItem('sportgoApiPendingBooking');
            location.replace('checkout.html?booking=' + encodeURIComponent(result.booking_id));
        });
        return;
    }

    const route = 'bookings/' + encodeURIComponent(bookingId);
    const booking = await api.request(route, secured);
    panel.append(node('h2', booking.venueName), message(booking.bookingCode + ' · ' + booking.status));
    for (const slot of booking.slots) panel.append(node('p', slot.courtName + ' · ' + dateTime.format(new Date(slot.startAt))));
    const total = node('p', 'Tổng cộng ' + currency.format(booking.totalAmount));
    panel.append(total, link('Lịch sử đặt sân', 'booking-history.html'),
        link('Kiểm tra thanh toán', 'payment-result.html?booking=' + encodeURIComponent(bookingId)));
    if (booking.status !== 'pending_payment') return;
    panel.append(node('p', 'Giữ chỗ đến ' + dateTime.format(new Date(booking.expiresAt))));
    const venue = await api.request('catalog/venues/' + booking.venueId);
    const form = node('form', null, { class: 'sg-live-form' });
    for (const item of venue.services) {
        field(form, item.name + ' · ' + currency.format(item.price), item.id,
            { min: 0, max: 20, type: 'number' }).value = booking.services.find(s => s.id === item.id)?.quantity ?? 0;
    }
    field(form, 'Mã voucher', 'voucherCode', { maxlength: 60 });
    form.append(action('Cập nhật hóa đơn'));
    panel.append(form, status);
    wire(form, status, async values => {
        const services = venue.services.map(item => ({ serviceId: item.id, quantity: Number(values.get(item.id)) }))
            .filter(item => item.quantity > 0);
        await write(route + '/checkout', 'PUT', { services, voucherCode: values.get('voucherCode') });
        const updated = await api.request(route, secured);
        total.textContent = 'Tổng cộng ' + currency.format(updated.totalAmount);
        status.textContent = 'Đã cập nhật hóa đơn.';
    });
    const pay = node('form');
    pay.append(action('Thanh toán VNPay Sandbox'));
    panel.append(pay);
    wire(pay, status, async () => {
        const payment = await write('payments/vnpay/' + bookingId, 'POST');
        sessionStorage.setItem('sportgo.paymentBooking', bookingId);
        location.assign(payment.paymentUrl);
    });
}

run(checkout);
