import { api, query, secured, node, message, link, section, run } from './live-pages.js';

run(async () => {
    const panel = section('Kết quả thanh toán');
    panel.append(link('Lịch sử đặt sân', 'booking-history.html'));
    if (query.get('result') === 'invalid') {
        panel.append(message('Không xác minh được giao dịch. Hãy kiểm tra đơn trong lịch sử đặt sân trước khi thử lại.'));
        return;
    }
    const id = query.get('booking') ?? sessionStorage.getItem('sportgo.paymentBooking');
    if (!api.session() || !id) {
        panel.append(message('Đăng nhập và mở đơn từ lịch sử để kiểm tra trạng thái thanh toán.'));
        panel.append(link('Tài khoản', 'profile.html'));
        return;
    }
    const route = 'bookings/' + encodeURIComponent(id);
    const state = node('p', 'Đang kiểm tra giao dịch…', { class: 'sg-state', role: 'status' });
    panel.append(state, link('Chi tiết đơn', 'checkout.html?booking=' + encodeURIComponent(id)));
    const labels = {
        success: 'Đã thanh toán', failed: 'Thanh toán thất bại', cancelled: 'Đã hủy thanh toán',
        requires_review: 'Giao dịch đang được đối soát', refunded: 'Đã hoàn tiền', expired: 'Giao dịch đã hết hạn'
    };
    for (let attempt = 0; attempt < 6; attempt++) {
        const booking = await api.request(route, secured);
        if (!attempt) state.before(node('h2', booking.venueName), node('p', booking.bookingCode));
        const status = booking.paymentStatus;
        if (status === 'failed' && query.get('result') === 'cancelled') {
            state.textContent = 'Bạn đã hủy thanh toán tại VNPay.';
            return;
        }
        if (Object.hasOwn(labels, status)) {
            state.textContent = labels[status];
            return;
        }
        if (booking.status === 'expired' || booking.status === 'cancelled') {
            state.textContent = booking.status === 'expired' ? 'Đơn đã hết hạn giữ sân.' : 'Đơn đặt sân đã hủy.';
            return;
        }
        state.textContent = 'Đang chờ hệ thống xác nhận. Vui lòng chưa thanh toán lại.';
        if (attempt < 5) await new Promise(resolve => setTimeout(resolve, 2500));
    }
    state.textContent = 'Chưa nhận được xác nhận. Kiểm tra lại lịch sử đặt sân trước khi thanh toán lại.';
});
