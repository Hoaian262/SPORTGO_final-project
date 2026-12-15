import { api, query, currency, secured, node, run } from './live-pages.js';

const svg = body => `<svg viewBox="0 0 52 52" aria-hidden="true">${body}</svg>`;
const ICONS = {
    success: svg('<path pathLength="1" d="M14 27l8 8 16-17"/>'),
    pending: svg('<path pathLength="1" d="M26 14v13l9 5"/>'),
    failed: svg('<path pathLength="1" d="M17 17l18 18M35 17L17 35"/>'),
    info: svg('<path pathLength="1" d="M26 15v14M26 36v1"/>')
};
// tone quyết định màu và biểu tượng của vé
const VIEWS = {
    checking: ['pending', 'Đang kiểm tra giao dịch', 'Vui lòng giữ trang này trong giây lát.'],
    success: ['success', 'Thanh toán thành công', 'Sân đã được giữ cho bạn. Hẹn gặp trên sân!'],
    failed: ['failed', 'Thanh toán thất bại', 'Giao dịch chưa hoàn tất. Bạn có thể thử thanh toán lại.'],
    userCancelled: ['failed', 'Bạn đã hủy thanh toán', 'Giao dịch tại VNPay đã được hủy.'],
    cancelled: ['failed', 'Đã hủy thanh toán', 'Giao dịch này đã được hủy.'],
    requires_review: ['pending', 'Đang đối soát giao dịch', 'Vui lòng chưa thanh toán lại.'],
    refunded: ['info', 'Đã hoàn tiền', 'Khoản thanh toán của đơn này đã được hoàn lại.'],
    expired: ['failed', 'Giao dịch đã hết hạn', 'Thời gian thanh toán đã kết thúc.'],
    bookingExpired: ['failed', 'Đơn đã hết hạn giữ sân', 'Hãy chọn lại khung giờ để đặt mới.'],
    bookingCancelled: ['failed', 'Đơn đặt sân đã hủy', 'Xem chi tiết trong lịch sử đặt sân.'],
    waiting: ['pending', 'Đang chờ xác nhận', 'Vui lòng chưa thanh toán lại.'],
    timeout: ['pending', 'Chưa nhận được xác nhận', 'Kiểm tra lại trạng thái trước khi thanh toán lần nữa.'],
    invalid: ['info', 'Không xác minh được giao dịch', 'Kiểm tra đơn trong lịch sử đặt sân trước khi thử lại.'],
    login: ['info', 'Bạn cần đăng nhập', 'Đăng nhập và mở đơn từ lịch sử để xem trạng thái thanh toán.'],
    missing: ['info', 'Chưa có mã đặt sân', 'Mở đơn trong lịch sử đặt sân để kiểm tra giao dịch.'],
    error: ['info', 'Không tải được đơn', '']
};

const time = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
const day = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });

function button(label, href, kind = 'primary') {
    return node('a', label, { href, class: 'pr-btn pr-btn--' + kind });
}

function build() {
    const ticket = node('article', null, { class: 'pr-ticket' });
    const head = node('header', null, { class: 'pr-head' });
    const brand = node('a', null, { href: 'index.html', class: 'pr-brand', 'aria-label': 'SportGo - Trang chủ' });
    brand.append(node('img', null, { src: 'images/logo-light.png', alt: 'SportGo' }));
    const icon = node('div', null, { class: 'pr-icon' });
    const status = node('div', null, { role: 'status', 'aria-live': 'polite' });
    const title = node('h1');
    const text = node('p');
    status.append(title, text);
    head.append(brand, icon, status);
    const body = node('div', null, { class: 'pr-body' });
    const actions = node('footer', null, { class: 'pr-actions' });
    ticket.append(head, body, actions);
    document.querySelector('main').replaceChildren(ticket);

    let current;
    const show = (name, detail) => {
        if (name === current) return;
        current = name;
        const [tone, heading, sub] = VIEWS[name];
        ticket.dataset.tone = tone;
        ticket.dataset.view = name;
        icon.innerHTML = ICONS[tone];
        title.textContent = heading;
        text.textContent = detail ?? sub;
    };
    return { body, actions, show };
}

function row(list, label, value) {
    const item = node('div');
    item.append(node('dt', label), node('dd', value));
    list.append(item);
}

function details(body, booking) {
    const code = node('div', null, { class: 'pr-code' });
    const copy = node('button', 'Sao chép', { type: 'button' });
    copy.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(booking.bookingCode);
            copy.textContent = 'Đã chép ✓';
        } catch {
            copy.textContent = 'Hãy chọn mã để chép';
        }
        setTimeout(() => (copy.textContent = 'Sao chép'), 2000);
    });
    const label = node('div');
    label.append(node('small', 'Mã đặt sân'), node('strong', booking.bookingCode));
    code.append(label, copy);

    const list = node('dl', null, { class: 'pr-list' });
    for (const slot of booking.slots ?? []) {
        const start = new Date(slot.startAt);
        row(list, slot.courtName || 'Sân', `${time.format(start)} – ${time.format(new Date(slot.endAt))} · ${day.format(start)}`);
    }
    if (booking.services?.length) {
        row(list, 'Dịch vụ', booking.services.map(s => `${s.name} × ${s.quantity}`).join(', '));
    }
    if (booking.discountAmount > 0) row(list, 'Giảm giá', '−' + currency.format(booking.discountAmount));

    body.append(node('h2', booking.venueName), list, code);
    if (booking.totalAmount != null) {
        const total = node('p', null, { class: 'pr-total' });
        total.append(node('span', 'Tổng tiền'), node('strong', currency.format(booking.totalAmount)));
        body.append(total);
    }
}

function setActions(actions, id, name) {
    const checkout = 'checkout.html?booking=' + encodeURIComponent(id);
    const list = [];
    if (name === 'failed' || name === 'userCancelled') list.push(button('Thử thanh toán lại', checkout));
    else if (name === 'bookingExpired') list.push(button('Đặt sân mới', 'courts.html'));
    else list.push(button('Chi tiết đơn', checkout));
    if (name === 'timeout') {
        const again = node('button', 'Kiểm tra lại', { type: 'button', class: 'pr-btn pr-btn--secondary' });
        again.addEventListener('click', () => location.reload());
        list.push(again);
    }
    list.push(button('Lịch sử đặt sân', 'booking-history.html', 'secondary'), button('Về trang chủ', 'index.html', 'text'));
    actions.replaceChildren(...list);
}

run(async () => {
    const { body, actions, show } = build();
    const history = button('Lịch sử đặt sân', 'booking-history.html');
    if (query.get('result') === 'invalid') {
        show('invalid');
        actions.append(history, button('Về trang chủ', 'index.html', 'text'));
        return;
    }
    const id = query.get('booking') ?? sessionStorage.getItem('sportgo.paymentBooking');
    if (!api.session()) {
        show('login');
        actions.append(button('Đăng nhập', 'profile.html?view=login&return=booking-history.html'),
            button('Về trang chủ', 'index.html', 'text'));
        return;
    }
    if (!id) {
        show('missing');
        actions.append(history, button('Về trang chủ', 'index.html', 'text'));
        return;
    }
    show('checking');
    const route = 'bookings/' + encodeURIComponent(id);
    const finish = name => {
        show(name);
        setActions(actions, id, name);
    };
    try {
        for (let attempt = 0; attempt < 6; attempt++) {
            const booking = await api.request(route, secured);
            if (!attempt || booking.paymentStatus === 'success') {
                body.replaceChildren();
                details(body, booking);
            }
            const status = booking.paymentStatus;
            if (status === 'success' && booking.status === 'cancelled') return finish('bookingCancelled');
            if (status === 'success' && booking.status === 'expired') return finish('bookingExpired');
            if (status === 'failed' && query.get('result') === 'cancelled') return finish('userCancelled');
            if (['success', 'failed', 'cancelled', 'requires_review', 'refunded', 'expired'].includes(status)) return finish(status);
            if (booking.status === 'expired') return finish('bookingExpired');
            if (booking.status === 'cancelled') return finish('bookingCancelled');
            finish('waiting');
            if (attempt < 5) await new Promise(resolve => setTimeout(resolve, 2500));
        }
        finish('timeout');
    } catch (error) {
        show('error', error.message);
        setActions(actions, id, 'error');
    }
});
