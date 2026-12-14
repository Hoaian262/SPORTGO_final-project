import { api, currency, secured, node, message, link, section } from './live-pages.js';

const menus = {
    host: [['Tổng quan', 'overview'], ['Địa điểm', 'venues'], ['Sân, lịch và giá', 'venues'],
        ['Đơn đặt sân', 'operations', 'host-bookings'], ['Dịch vụ', 'venues'], ['Voucher', 'vouchers'],
        ['Đánh giá', 'operations', 'host-reviews'], ['Doanh thu', 'revenue']],
    admin: [['Tổng quan', 'overview'], ['Tài khoản', 'operations', 'users'],
        ['Sân thể thao', 'venues'], ['Môn thể thao', 'operations', 'sports'],
        ['Đơn đặt sân', 'operations', 'bookings'],
        ['Voucher', 'admin-vouchers'],
        ['Kiểm duyệt đánh giá', 'operations', 'reviews'], ['Báo cáo', 'revenue']]
};

export function portalLayout(role) {
    const title = role === 'host' ? 'Quản lý chủ sân' : 'Quản trị SportGo';
    const panel = section(title);
    panel.classList.add('sg-portal-content');
    const main = panel.parentElement;
    main.id = 'portal-main';
    const topbar = node('header', null, { class: 'sg-portal-topbar' });
    const brand = node('a', null, { href: '../index.html', class: 'sg-portal-brand' });
    brand.append(node('img', null, { src: '../images/logo-light.png', alt: 'SportGo' }));
    const account = node('details', null, { class: 'sg-portal-account' });
    const accountMenu = node('div', null, { class: 'sg-portal-account-menu' });
    account.append(node('summary', 'Tài khoản'));
    if (role === 'admin') {
        accountMenu.append(node('a', 'Quản trị SportGo', { href: '/admin/index.html' }),
            node('a', 'Cài đặt tài khoản', { href: '#account-settings', 'data-account-settings-link': '' }));
    } else {
        accountMenu.append(node('a', 'Hồ sơ', { href: '../profile.html' }),
            node('a', 'Đổi mật khẩu', { href: '../change-password.html' }));
    }
    const logout = node('button', 'Đăng xuất', { type: 'button', class: 'sg-account-logout' });
    logout.addEventListener('click', async () => {
        if (!window.confirm('Bạn có chắc chắn muốn đăng xuất không?')) return;
        logout.disabled = true;
        try {
            await api.request('auth/logout', { method: 'POST', auth: true });
        } catch {
            // Clear the local session even when the server session has expired.
        } finally {
            api.save(null);
            location.replace('../profile.html');
        }
    });
    accountMenu.append(logout);
    account.append(accountMenu);
    const identity = node('span', role === 'host' ? 'Host' : 'Admin', { class: 'sg-badge' });
    topbar.append(brand, identity, account);
    document.querySelector('body > header')?.replaceWith(topbar);
    document.body.prepend(node('a', 'Chuyển tới nội dung', { href: '#portal-main', class: 'sg-skip' }));
    const crumb = node('nav', null, { class: 'sg-crumbs', 'aria-label': 'Đường dẫn' });
    crumb.append(node('a', 'SportGo', { href: '../index.html' }), document.createTextNode(' / ' + title));
    panel.prepend(crumb);
    if (!api.session()) {
        const guest = node('div', null, { class: 'sg-state' });
        guest.append(node('p', 'Đăng nhập bằng tài khoản ' + identity.textContent + ' để vào khu vực quản lý.'),
            link('Đăng nhập', '../profile.html'));
        panel.append(guest);
        return { panel, guest: true };
    }

    const navigation = node('nav', null, { class: 'sg-portal-nav', 'aria-label': title });
    const menu = node('details', null, { class: 'sg-portal-sidebar', open: '' });
    menu.append(node('summary', 'Điều hướng'), navigation);
    const layout = node('div', null, { class: 'sg-portal-frame' });
    main.before(layout);
    layout.append(menu, main);
    function setView(target, selectedItem = null) {
        for (const region of panel.querySelectorAll('[data-portal-view]')) {
            region.hidden = region.dataset.portalView !== target;
        }
        navigation.querySelector('[aria-current]')?.removeAttribute('aria-current');
        (selectedItem || navigation.querySelector(`[data-view-target="${target}"]`))
            ?.setAttribute('aria-current', 'page');
        panel.dispatchEvent(new CustomEvent('portal-view-change', { detail: { target } }));
    }

    for (const [label, target, shortcut] of menus[role]) {
        const item = node('a', label, { href: '#' + target, 'data-view-target': target });
        item.addEventListener('click', () => {
            setView(target, item);
            if (shortcut) {
                const trigger = document.getElementById(shortcut);
                if (trigger) trigger.click();
                else panel.dispatchEvent(new CustomEvent('portal-records', { detail: shortcut }));
            }
        });
        navigation.append(item);
    }
    if (role === 'admin') {
        const settings = node('a', 'Cài đặt tài khoản', { href: '#account-settings', 'data-view-target': 'account-settings' });
        settings.addEventListener('click', () => setView('account-settings', settings));
        navigation.append(settings);
        accountMenu.querySelector('[data-account-settings-link]').addEventListener('click', () =>
            setView('account-settings', settings));
    } else {
        navigation.append(node('a', 'Cài đặt tài khoản', { href: '../profile.html' }));
    }
    setView('overview');
    return { panel, guest: false, setView };
}

export function revenuePanel(role) {
    const block = node('section', null, { id: 'revenue', class: 'sg-card sg-portal-section' });
    const body = node('div');
    const button = node('button', 'Tải báo cáo', { type: 'button', class: 'court-card-button' });
    body.hidden = true;
    let loaded = false;
    block.append(node('h2', 'Doanh thu theo tháng'), button, body);
    button.addEventListener('click', async () => {
        if (!body.hidden) {
            body.hidden = true;
            button.textContent = 'Tải báo cáo';
            return;
        }
        body.hidden = false;
        button.textContent = 'Ẩn báo cáo';
        if (loaded) return;
        button.disabled = true;
        body.replaceChildren(message('Đang tải báo cáo…'));
        try {
            const rows = await api.request(role + '/revenue', secured);
            const table = node('table', null, { class: 'sg-table' });
            table.createCaption().textContent = 'Giao dịch thành công trong sáu tháng';
            const header = table.createTHead().insertRow();
            for (const label of ['Tháng', 'Giao dịch', 'Doanh thu']) header.append(node('th', label, { scope: 'col' }));
            const data = table.createTBody();
            const max = Math.max(1, ...rows.map(item => item.revenue));
            for (const item of rows) {
                const row = data.insertRow();
                row.append(node('th', item.month, { scope: 'row' }), node('td', item.transactions), node('td', currency.format(item.revenue)));
                row.lastChild.append(node('meter', null, { max, value: item.revenue, 'aria-label': 'Doanh thu ' + item.month }));
            }
            const scroll = node('div', null, { class: 'sg-table-scroll', tabindex: '0', role: 'region', 'aria-label': 'Báo cáo doanh thu' });
            scroll.append(table);
            body.replaceChildren(rows.length ? scroll : message('Chưa có báo cáo.'));
            loaded = true;
        } catch (error) {
            body.replaceChildren(node('p', error.message, { class: 'sg-state', role: 'alert' }));
            body.hidden = true;
            button.textContent = 'Tải báo cáo';
        } finally {
            button.disabled = false;
        }
    });
    return block;
}
