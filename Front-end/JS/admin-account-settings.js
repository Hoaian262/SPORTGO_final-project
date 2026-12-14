import { api, secured, write, node, field, action, message, wire } from './live-pages.js';

export function adminAccountSettings() {
    const panel = node('section', null, { id: 'account-settings', class: 'sg-card sg-portal-section sg-account-settings' });
    panel.dataset.portalView = 'account-settings';
    const header = node('header', null, { class: 'sg-settings-heading' });
    header.append(node('p', 'TÀI KHOẢN', { class: 'sg-eyebrow' }), node('h2', 'Cài đặt tài khoản'),
        node('p', 'Quản lý hồ sơ, bảo mật và phiên đăng nhập của bạn.'));
    const status = message('');
    status.className = 'sg-portal-notice';
    panel.append(header, status);

    const profileCard = node('section', null, { class: 'sg-settings-card' });
    profileCard.append(node('h3', 'Thông tin hồ sơ'));
    const identity = node('div', null, { class: 'sg-settings-identity' });
    const avatar = node('div', 'A', { class: 'sg-settings-avatar', 'aria-label': 'Ảnh đại diện' });
    const identityText = node('div');
    identityText.append(node('strong', 'Đang tải hồ sơ…'), node('span', ''));
    identity.append(avatar, identityText);
    const profile = node('form', null, { class: 'sg-live-form sg-settings-form' });
    const fullName = field(profile, 'Họ và tên', 'fullName', { required: '', maxlength: 120, autocomplete: 'name' });
    field(profile, 'Email đăng nhập', 'email', { type: 'email', readonly: '', autocomplete: 'email' });
    field(profile, 'Số điện thoại', 'phone', { type: 'tel', maxlength: 30, autocomplete: 'tel' });
    const avatarUrl = field(profile, 'Liên kết ảnh đại diện (HTTPS)', 'avatarUrl', { type: 'url', maxlength: 500, placeholder: 'https://...' });
    const role = field(profile, 'Vai trò hệ thống', 'role', { readonly: '' });
    profile.append(action('Lưu thay đổi'));
    profileCard.append(identity, profile, node('p', 'Dùng liên kết ảnh HTTPS để cập nhật avatar; ứng dụng hiện chưa có kho tải ảnh trực tiếp.', { class: 'sg-settings-note' }));

    const securityCard = node('section', null, { class: 'sg-settings-card' });
    securityCard.append(node('h3', 'Bảo mật'));
    const password = node('form', null, { class: 'sg-live-form sg-settings-form' });
    field(password, 'Mật khẩu hiện tại', 'currentPassword', { type: 'password', required: '', maxlength: 256, autocomplete: 'current-password' });
    field(password, 'Mật khẩu mới', 'newPassword', { type: 'password', required: '', minlength: 8, maxlength: 256, autocomplete: 'new-password' });
    field(password, 'Xác nhận mật khẩu mới', 'confirmPassword', { type: 'password', required: '', minlength: 8, maxlength: 256, autocomplete: 'new-password' });
    password.append(action('Cập nhật mật khẩu'));
    securityCard.append(password, node('p', 'Mật khẩu mới cần ít nhất 8 ký tự. Để bảo vệ tài khoản, hệ thống yêu cầu xác minh mật khẩu hiện tại.', { class: 'sg-settings-note' }));

    const sessionsCard = node('section', null, { class: 'sg-settings-card sg-settings-session' });
    sessionsCard.append(node('h3', 'Phiên đăng nhập'));
    const currentSession = node('div', null, { class: 'sg-current-session' });
    currentSession.append(node('span', '●', { class: 'sg-session-indicator', 'aria-hidden': 'true' }),
        node('div', null));
    currentSession.lastElementChild.append(node('strong', 'Phiên hiện tại'),
        node('span', 'Đang hoạt động trên trình duyệt này'));
    const logout = action('Đăng xuất khỏi tài khoản', 'button');
    logout.classList.add('sg-settings-logout');
    sessionsCard.append(currentSession, node('p', 'Ứng dụng hiện hỗ trợ đăng xuất phiên hiện tại; chức năng xem hoặc kết thúc các phiên khác chưa được cung cấp bởi dịch vụ xác thực.', { class: 'sg-settings-note' }), logout);

    const grid = node('div', null, { class: 'sg-settings-grid' });
    grid.append(profileCard, securityCard, sessionsCard);
    panel.append(grid);

    api.request('auth/me', secured).then(user => {
        fullName.value = user.fullName || '';
        profile.elements.email.value = getSessionEmail() || 'Không có trong phiên đăng nhập';
        profile.elements.phone.value = user.phone || '';
        avatarUrl.value = user.avatarUrl || '';
        role.value = roleName(user.role);
        identityText.firstElementChild.textContent = user.fullName || 'Quản trị viên SportGo';
        identityText.lastElementChild.textContent = profile.elements.email.value;
        avatar.textContent = (user.fullName || 'A').trim().charAt(0).toLocaleUpperCase('vi-VN');
        renderAvatar(user.avatarUrl, user.fullName);
    }).catch(error => { status.textContent = 'Không tải được thông tin hồ sơ: ' + error.message; });

    avatarUrl.addEventListener('input', () => renderAvatar(avatarUrl.value, fullName.value));

    wire(profile, status, async values => {
        await write('auth/profile', 'PUT', {
            fullName: values.get('fullName'), phone: values.get('phone') || null,
            avatarUrl: values.get('avatarUrl') || null
        });
        identityText.firstElementChild.textContent = values.get('fullName');
        renderAvatar(values.get('avatarUrl'), values.get('fullName'));
        status.textContent = 'Đã lưu thông tin hồ sơ.';
    });
    wire(password, status, async values => {
        if (values.get('newPassword') !== values.get('confirmPassword')) throw new Error('Mật khẩu xác nhận không khớp.');
        if (values.get('currentPassword') === values.get('newPassword')) throw new Error('Mật khẩu mới phải khác mật khẩu hiện tại.');
        await write('auth/password', 'PUT', { currentPassword: values.get('currentPassword'), newPassword: values.get('newPassword') });
        password.reset();
        status.textContent = 'Đã cập nhật mật khẩu.';
    });
    logout.addEventListener('click', async () => {
        if (!window.confirm('Bạn có chắc chắn muốn đăng xuất không?')) return;
        logout.disabled = true;
        try { await write('auth/logout', 'POST'); } catch { /* Clear local state even if the remote session expired. */ }
        api.save(null);
        location.replace('../profile.html');
    });
    return panel;

    function renderAvatar(url, name) {
        if (!url) {
            avatar.textContent = (name || 'A').trim().charAt(0).toLocaleUpperCase('vi-VN');
            return;
        }
        const image = node('img', null, { src: url, alt: 'Ảnh đại diện tài khoản' });
        image.addEventListener('error', () => {
            avatar.textContent = (name || 'A').trim().charAt(0).toLocaleUpperCase('vi-VN');
            status.textContent = 'Không tải được ảnh xem trước. Hãy kiểm tra liên kết HTTPS.';
        }, { once: true });
        avatar.replaceChildren(image);
    }
}

function getSessionEmail() {
    try {
        const payload = api.session()?.access_token?.split('.')[1];
        if (!payload) return '';
        const normalized = payload.replaceAll('-', '+').replaceAll('_', '/');
        return JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='))).email || '';
    } catch { return ''; }
}

function roleName(role) {
    return ({ admin: 'Quản trị viên', host: 'Chủ sân', customer: 'Người đặt sân' })[role] || role || '—';
}
