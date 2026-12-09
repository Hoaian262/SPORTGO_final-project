import { api, query, secured, node, message, link, section, run } from './live-pages.js';

run(async () => {
    const panel = section('Kết quả thanh toán');
    panel.append(link('Lịch sử đặt sân', 'booking-history.html'));
    const id = query.get('booking') ?? sessionStorage.getItem('sportgo.paymentBooking');
    if (!api.session() || !id) {
        panel.append(message('Đăng nhập và mở đơn từ lịch sử để kiểm tra trạng thái thanh toán.'));
        panel.append(link('Tài khoản', 'profile.html'));
        return;
    }
    const booking = await api.request('bookings/' + encodeURIComponent(id), secured);
    const status = { success: 'Đã thanh toán', pending: 'Đang chờ xác nhận', failed: 'Thanh toán thất bại',
        requires_review: 'Giao dịch đang được đối soát', refunded: 'Đã hoàn tiền', expired: 'Giao dịch đã hết hạn' };
    panel.append(node('h2', booking.venueName), node('p', booking.bookingCode),
        node('p', status[booking.paymentStatus] || 'Chưa có xác nhận thanh toán từ hệ thống.', { class: 'sg-state', role: 'status' }),
        link('Chi tiết đơn', 'checkout.html?booking=' + encodeURIComponent(id)));
});
