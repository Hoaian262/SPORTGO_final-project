import { confirmAction } from './ui-components.js';
import { api, currency, secured, write, node, field, action, message, link, section, wire, requireSession, run } from './live-pages.js';

async function history() {
    const panel = section('Lịch sử đặt sân');
    if (!requireSession(panel)) return;
    if (new URLSearchParams(location.search).has('vnp_TxnRef')) {
        panel.append(link('Kiểm tra trạng thái thanh toán', 'payment-result.html'));
    }
    const statuses = { pending_payment: 'Chờ thanh toán', cancelled: 'Đã hủy',
        confirmed: 'Đã xác nhận', expired: 'Đã hết hạn', completed: 'Đã hoàn thành' };
    const status = message('');
    const rows = node('div');
    panel.append(status, rows);
    async function load(number = 1) {
        const result = await api.request('bookings?pageSize=20&page=' + number, secured);
        rows.replaceChildren();
        if (!result.items.length) status.textContent = 'Không có đơn đặt sân trên trang này.';
        for (const booking of result.items) {
            const entry = node('article', null, { class: 'sg-live-booking' });
            entry.append(node('h2', booking.venueName), node('p', booking.bookingCode + ' · ' +
                (statuses[booking.status] || booking.status) + ' · ' + currency.format(booking.totalAmount)),
                link('Chi tiết đơn', 'checkout.html?booking=' + booking.id));
            if (['pending_payment', 'confirmed'].includes(booking.status)) {
                const form = node('form', null, { class: 'sg-live-form' });
                field(form, 'Lý do hủy', 'reason', { required: '', maxlength: 300 });
                form.append(action('Hủy đơn'));
                entry.append(form);
                wire(form, status, async values => {
                    if (!await confirmAction('Bạn có muốn hủy đơn này?')) { status.textContent = ''; return; }
                    await write('bookings/' + booking.id + '/cancel', 'POST', { reason: values.get('reason') });
                    status.textContent = 'Đã hủy đơn.';
                    await load(number);
                });
            }
            if (booking.status === 'completed') {
                const form = node('form', null, { class: 'sg-live-form' });
                field(form, 'Điểm đánh giá', 'rating', { type: 'number', min: 1, max: 5, required: '' });
                field(form, 'Nhận xét', 'comment', { maxlength: 2000 }, 'textarea');
                form.append(action('Gửi đánh giá'));
                entry.append(form);
                wire(form, status, async values => {
                    await write('customer/reviews/' + booking.id, 'POST', {
                        rating: Number(values.get('rating')), comment: values.get('comment')
                    });
                    form.remove();
                    status.textContent = 'Đã gửi đánh giá.';
                });
            }
            rows.append(entry);
        }
        for (const [label, next] of [['Trang trước', number - 1], ['Trang sau', number + 1]]) {
            if (next < 1 || (next > number && result.items.length < 20)) continue;
            const button = action(label, 'button');
            button.addEventListener('click', () => load(next).catch(error => { status.textContent = error.message; }));
            rows.append(button);
        }
    }
    await load();
}

run(history);
