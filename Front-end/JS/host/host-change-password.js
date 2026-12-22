const initHostChangePassword = async () => {
    const api = window.sportGoApi;
    const form = document.getElementById('passwordForm');
    const status = document.getElementById('passwordStatus');

    try {
        if (!api?.session()) {
            location.replace(`/profile.html?return=${encodeURIComponent('/host/change-password.html')}`);
            return;
        }
        const user = await api.request('auth/me', { auth: true });
        if (user?.role !== 'host' || user?.isActive === false) {
            location.replace('../index.html');
            return;
        }
        document.getElementById('hostName').textContent = user.fullName || 'Chủ sân SportGo';
        document.getElementById('hostEmail').textContent = user.email || api.session()?.user?.email || '';
    } catch (error) {
        status.textContent = error.message || 'Không tải được thông tin tài khoản.';
        status.classList.add('is-error');
        return;
    }

    form.addEventListener('reset', () => {
        status.textContent = '';
        status.classList.remove('is-error');
    });

    form.addEventListener('submit', async event => {
        event.preventDefault();
        const currentPassword = form.elements.currentPassword.value;
        const newPassword = form.elements.newPassword.value;
        const confirmPassword = form.elements.confirmPassword.value;
        status.classList.remove('is-error');

        if (newPassword.length < 8) {
            status.textContent = 'Mật khẩu mới phải có ít nhất 8 ký tự.';
            status.classList.add('is-error');
            return;
        }
        if (newPassword !== confirmPassword) {
            status.textContent = 'Mật khẩu xác nhận không khớp.';
            status.classList.add('is-error');
            return;
        }
        if (currentPassword === newPassword) {
            status.textContent = 'Mật khẩu mới phải khác mật khẩu hiện tại.';
            status.classList.add('is-error');
            return;
        }

        const submit = form.querySelector('[type="submit"]');
        submit.disabled = true;
        status.textContent = 'Đang cập nhật mật khẩu...';
        try {
            await api.request('auth/password', {
                method: 'PUT',
                body: { currentPassword, newPassword },
                auth: true
            });
            form.reset();
            status.textContent = 'Đã cập nhật mật khẩu thành công.';
        } catch (error) {
            status.textContent = error.message || 'Không thể đổi mật khẩu. Vui lòng thử lại.';
            status.classList.add('is-error');
        } finally {
            submit.disabled = false;
        }
    });
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initHostChangePassword, { once: true });
window.addEventListener('host:page-load', event => { if (event.detail?.script === 'host-change-password.js') initHostChangePassword(); });
