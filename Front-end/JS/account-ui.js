const accountEmail = () => window.sportGoApi?.session()?.user?.email || 'Email chưa cập nhật';

function element(tag, text, className) {
    const item = document.createElement(tag);
    if (text != null) item.textContent = text;
    if (className) item.className = className;
    return item;
}

export function createAccountShell(user, active) {
    const main = document.querySelector('#main-content') || document.querySelector('main');
    const email = accountEmail();
    main.className = 'profile-main';

    const container = element('div', null, 'profile-container');
    const sidebar = element('aside', null, 'profile-sidebar');
    const identity = element('div', null, 'profile-user');
    const avatar = element('div', null, 'profile-avatar');
    avatar.append(element('i', null, 'fa-solid fa-user'));
    identity.append(
        avatar,
        element('h2', user.fullName || 'Người dùng'),
        element('p', email),
    );

    const menu = element('nav', null, 'profile-menu');
    menu.setAttribute('aria-label', 'Quản lý tài khoản');
    const entries = user.role === 'host'
        ? [
            ['info', 'Thông tin cá nhân', 'fa-solid fa-user', '/host/profile.html'],
            ['bookings', 'Tổng quan Host', 'fa-solid fa-gauge-high', '/host/'],
            ['password', 'Đổi mật khẩu', 'fa-solid fa-lock', '/host/change-password.html'],
        ] : user.role === 'customer'
        ? [
            ['info', 'Thông tin cá nhân', 'fa-solid fa-user', 'profile.html'],
            ['bookings', 'Lịch sử đặt sân', 'fa-solid fa-calendar-days', 'booking-history.html'],
            ['wishlist', 'Địa điểm yêu thích', 'fa-solid fa-heart', 'profile.html?view=wishlist'],
            ['password', 'Đổi mật khẩu', 'fa-solid fa-lock', 'change-password.html'],
        ]
        : [
            ['info', 'Thông tin cá nhân', 'fa-solid fa-user', 'profile.html'],
            ['password', 'Đổi mật khẩu', 'fa-solid fa-lock', 'change-password.html'],
        ];
    for (const [key, label, icon, href] of entries) {
        const link = element('a', null, `profile-menu-item${active === key ? ' active' : ''}`);
        link.href = href;
        if (active === key) {
            link.setAttribute('aria-current', 'page');
        }
        link.append(element('i', null, icon), element('span', label));
        menu.append(link);
    }

    sidebar.append(identity, menu);
    const content = element('section', null, 'profile-content account-content');
    container.append(sidebar, content);
    main.replaceChildren(container);
    return { main, sidebar, identity, content, email };
}

export function accountHeader(title, actionButton = null) {
    const header = element('div', null, 'profile-content-header');
    header.append(element('h2', title));
    if (actionButton) header.append(actionButton);
    return header;
}

export function accountMessage(text = '') {
    return element('p', text, 'account-status');
}

export { element as accountElement };
