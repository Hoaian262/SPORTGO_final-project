const initHostProfile = async () => {
    const api = window.sportGoApi;
    const status = document.getElementById('profileStatus');
    const info = document.getElementById('profileInfo');
    const form = document.getElementById('profileForm');
    const editButton = document.getElementById('editProfile');
    let user;

    const render = () => {
        const values = [
            ['Họ và tên', user.fullName || 'Chưa cập nhật'],
            ['Email', user.email || api.session()?.user?.email || 'Chưa cập nhật'],
            ['Số điện thoại', user.phone || 'Chưa cập nhật'],
            ['Vai trò tài khoản', 'Chủ sân']
        ];
        info.replaceChildren(...values.map(([label, value]) => {
            const row = document.createElement('div');
            row.className = 'host-profile-row';
            const name = document.createElement('span');
            name.className = 'host-profile-label';
            name.textContent = label;
            const data = document.createElement('span');
            data.className = 'host-profile-value';
            data.textContent = value;
            row.append(name, data);
            return row;
        }));
        document.getElementById('hostName').textContent = user.fullName || 'Chủ sân SportGo';
        document.getElementById('hostEmail').textContent = user.email || api.session()?.user?.email || '';
    };

    try {
        if (!api?.session()) {
            location.replace(`/profile.html?return=${encodeURIComponent('/host/profile.html')}`);
            return;
        } else {
            user = await api.request('auth/me', { auth: true });
            if (user?.role !== 'host' || user?.isActive === false) {
                location.replace('../index.html');
                return;
            }
        }
        form.elements.fullName.value = user.fullName || '';
        form.elements.email.value = user.email || api.session()?.user?.email || '';
        form.elements.phone.value = user.phone || '';
        render();
    } catch (error) {
        status.textContent = error.message || 'Không tải được thông tin tài khoản.';
        status.classList.add('is-error');
    }

    editButton.addEventListener('click', () => {
        form.hidden = !form.hidden;
        editButton.setAttribute('aria-expanded', String(!form.hidden));
        editButton.querySelector('span').textContent = form.hidden ? 'Chỉnh sửa' : 'Đóng chỉnh sửa';
        if (!form.hidden) form.elements.fullName.focus();
    });

    document.getElementById('cancelEdit').addEventListener('click', () => {
        form.elements.fullName.value = user.fullName || '';
        form.elements.phone.value = user.phone || '';
        form.hidden = true;
        editButton.setAttribute('aria-expanded', 'false');
        editButton.querySelector('span').textContent = 'Chỉnh sửa';
        status.textContent = '';
        status.classList.remove('is-error');
    });

    form.addEventListener('submit', async event => {
        event.preventDefault();
        const fullName = form.elements.fullName.value.trim();
        const phone = form.elements.phone.value.trim();
        if (!fullName) {
            status.textContent = 'Vui lòng nhập họ và tên.';
            status.classList.add('is-error');
            return;
        }
        const saveButton = form.querySelector('[type="submit"]');
        saveButton.disabled = true;
        status.textContent = 'Đang lưu thông tin...';
        status.classList.remove('is-error');
        try {
            await api.request('auth/profile', { method: 'PUT', body: { fullName, phone: phone || null }, auth: true });
            user.fullName = fullName;
            user.phone = phone;
            render();
            form.hidden = true;
            editButton.setAttribute('aria-expanded', 'false');
            editButton.querySelector('span').textContent = 'Chỉnh sửa';
            status.textContent = 'Đã cập nhật thông tin tài khoản.';
        } catch (error) {
            status.textContent = error.message || 'Không thể lưu thông tin. Vui lòng thử lại.';
            status.classList.add('is-error');
        } finally {
            saveButton.disabled = false;
        }
    });
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initHostProfile, { once: true });
window.addEventListener('host:page-load', event => { if (event.detail?.script === 'host-profile.js') initHostProfile(); });
