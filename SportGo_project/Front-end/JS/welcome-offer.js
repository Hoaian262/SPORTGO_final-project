import { api, secured, node, action } from './live-pages.js';

export async function showWelcomeOffer(content, user, onHome = false) {
    const offer = await api.request('customer/welcome-offer', secured);
    if (!offer || !content.isConnected) return;
    const money = n => Number(n).toLocaleString('vi-VN') + 'đ';
    const end = new Date(offer.expiresAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
    const summary = ['Giảm ' + offer.percent + '%', offer.minimum && 'cho đơn từ ' + money(offer.minimum),
        offer.maximum && 'tối đa ' + money(offer.maximum)].filter(Boolean).join(' · ');
    const dialog = node('dialog', null, { 'aria-label': 'Ưu đãi thành viên mới' });
    dialog.style.cssText = 'margin:auto;width:min(420px,90vw);padding:28px;border:0;border-radius:20px;color:#123c32;box-shadow:0 18px 80px #102c2540;line-height:1.6';
    const close = action('Đã hiểu', 'button');
    close.addEventListener('click', () => dialog.close());
    dialog.append(node('h2', 'Chào mừng bạn đến SportGo!'), node('p', summary),
        node('strong', offer.code), node('p', 'Nhập mã khi thanh toán. Dùng một lần, đến ' + end + ' (giờ Việt Nam) hoặc khi hết lượt.'), close);
    const open = action('Ưu đãi thành viên · ' + offer.code, 'button');
    open.addEventListener('click', () => dialog.showModal());
    if (!onHome) content.append(open);
    content.append(dialog);
    const key = ['sportgo-offer', user.id, offer.code, offer.expiresAt].join(':');
    if (!sessionStorage.getItem(key)) {
        dialog.showModal();
        sessionStorage.setItem(key, '1');
    }
}

export async function welcomeOnHome() {
    if (sessionStorage.getItem('sportgoWelcome') !== 'ready') return;
    sessionStorage.removeItem('sportgoWelcome');
    if (!api.session()) return;
    const user = await api.request('auth/me', secured);
    if (user.role === 'customer') await showWelcomeOffer(document.body, user, true);
}
