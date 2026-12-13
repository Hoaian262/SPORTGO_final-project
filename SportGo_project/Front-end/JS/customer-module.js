
import {
    api, query, venueLink, secured, write, node, field,
    action, message, link, section, wire, requireSession, run
} from './live-pages.js';
import { createAccountShell, accountHeader, accountMessage } from './account-ui.js?v=2';

async function showWelcomeOffer(content, user) {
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
    content.append(open, dialog);
    const key = ['sportgo-offer', user.id, offer.code, offer.expiresAt].join(':');
    if (!sessionStorage.getItem(key)) {
        dialog.showModal();
        sessionStorage.setItem(key, '1');
    }
}

async function emailAction(reset) {
    // Fragments stay out of HTTP logs. Require a user action before consuming the link.
    const tokenHash = new URLSearchParams(location.hash.slice(1)).get('token_hash');
    history.replaceState(null, '', location.pathname + location.search);
    const title = reset ? 'Đặt lại mật khẩu' : 'Xác nhận email';
    const panel = section(title);
    const status = message('');
    panel.append(status);
    if (!tokenHash || !/^[a-zA-Z0-9_-]{32,256}$/.test(tokenHash)) {
        status.textContent = 'Liên kết không hợp lệ. Vui lòng mở lại email mới nhất.';
        panel.append(link('Về đăng nhập', 'profile.html?view=login'));
        return;
    }
    const form = node('form', null, { class: 'sg-live-form' });
    if (reset) {
        const rules = { required: '', type: 'password', minlength: 8, maxlength: 256, autocomplete: 'new-password' };
        field(form, 'Mật khẩu mới (từ 8 ký tự)', 'password', rules);
        field(form, 'Nhập lại mật khẩu mới', 'repeat', rules);
    } else {
        status.textContent = 'Nhấn xác nhận để hoàn tất đăng ký tài khoản SportGo.';
    }
    form.append(action(title));
    panel.append(form);
    wire(form, status, async values => {
        const body = { tokenHash };
        if (reset) {
            body.newPassword = values.get('password');
            if (body.newPassword !== values.get('repeat')) throw new Error('Hai mật khẩu chưa khớp.');
        }
        await api.request(reset ? 'auth/reset-password' : 'auth/verify-email', { method: 'POST', body });
        form.remove();
        status.textContent = reset ? 'Đã đổi mật khẩu. Hãy đăng nhập bằng mật khẩu mới.' : 'Đã xác nhận email. Bạn có thể đăng nhập.';
        panel.append(link(api.session() ? 'Về tài khoản' : 'Đăng nhập', 'profile.html?view=login'));
    });
}

async function profile() {
    const modes = {
        login: 'Đăng nhập',
        register: 'Đăng ký',
        recover: 'Quên mật khẩu',
        resend: 'Gửi lại email xác nhận'
    };

    const view = query.get('view');
    if (view === 'reset' || view === 'verify') return emailAction(view === 'reset');
    const mode = Object.hasOwn(modes, view) ? view : 'login';

    const panel = section(
        api.session()
            ? (view === 'wishlist' ? 'Địa điểm yêu thích' : 'Tài khoản SportGo')
            : modes[mode]
    );

    const status = message('');
    panel.append(status);

    if (!api.session()) {
        const tabs = node('nav', null, {
            class: 'sg-tabs',
            'aria-label': 'Tùy chọn tài khoản'
        });

        for (const [key, label] of Object.entries(modes)) {
            const options = new URLSearchParams({ view: key });

            if (query.has('return')) {
                options.set('return', query.get('return'));
            }

            const tab = node('a', label, {
                href: 'profile.html?' + options,
                class: 'sg-text-link'
            });

            if (key === mode) {
                tab.setAttribute('aria-current', 'page');
            }

            tabs.append(tab);
        }

        panel.append(tabs);

        const form = node('form', null, {
            class: 'sg-live-form'
        });

        field(form, 'Email', 'email', {
            type: 'email',
            required: '',
            autocomplete: 'username'
        });

        if (mode === 'login' || mode === 'register') {
            field(form, 'Mật khẩu', 'password', {
                type: 'password',
                required: '',
                autocomplete: mode === 'register'
                    ? 'new-password'
                    : 'current-password'
            });
        }

        if (mode === 'register') {
            field(form, 'Họ và tên', 'fullName', {
                required: '',
                maxlength: 120,
                autocomplete: 'name'
            });
        }

        form.append(action(
            mode === 'recover'
                ? 'Gửi yêu cầu khôi phục'
                : modes[mode]
        ));

        panel.append(form);

        wire(form, status, async values => {
            const method = mode;
            const body = {
                email: values.get('email').trim()
            };

            if (method === 'login' || method === 'register') {
                body.password = values.get('password');

                if (!body.password) {
                    throw new Error('Nhập mật khẩu để tiếp tục.');
                }
            }

            if (method === 'register') {
                body.fullName = values.get('fullName').trim();

                if (!body.fullName) {
                    throw new Error('Nhập họ tên để đăng ký.');
                }
            }

            const session = await write(
                'auth/' + method,
                'POST',
                body
            );

            if (session?.access_token) {
                api.save(session);

                const target = query.get('return') || '';

                const allowedReturn = /^(?:\/?(?:host|admin)\/|(?:checkout|booking-history|change-password)\.html(?:\?|$))/.test(target);
                if (allowedReturn) {
                    location.replace(target);
                    return;
                }

                const user = await api.request('auth/me', secured);
                const destination = user.role === 'admin'
                    ? 'admin/'
                    : user.role === 'host'
                        ? 'host/'
                        : 'profile.html';
                location.replace(destination);
            } else {
                if (method === 'resend') {
                    status.textContent = 'Nếu tài khoản đang chờ xác nhận, hãy kiểm tra hộp thư và thư rác.';
                    return;
                }
                status.textContent = method === 'recover'
                    ? 'Nếu tài khoản tồn tại, bạn sẽ nhận được liên kết đặt lại mật khẩu. Vui lòng kiểm tra cả thư rác.'
                    : 'Hãy mở email xác nhận mới nhất để hoàn tất đăng ký.';
            }
        });

        return;
    }

    const user = await api.request('auth/me', secured);

    if (view === 'wishlist' && user.role === 'customer') {
        const shell = createAccountShell(user, 'info');
        shell.content.append(accountHeader('Địa điểm yêu thích'), status);
        await renderWishlist(shell.content, status);
        return;
    }

    const shell = createAccountShell(user, 'info');
    const content = shell.content;
    const edit = node('button', 'Chỉnh sửa', {
        type: 'button',
        class: 'edit-profile-btn',
        'aria-expanded': 'false'
    });
    edit.prepend(node('i', null, 'fa-solid fa-pen'));
    content.append(accountHeader('Thông tin cá nhân', edit));

    const info = node('div', null, { class: 'profile-info-list account-info-list' });
    const paintInfo = () => {
        const roles = { customer: 'Khách hàng', host: 'Chủ sân', admin: 'Quản trị viên' };
        const rows = [
            ['Họ và tên', user.fullName || 'Chưa cập nhật'],
            ['Email', shell.email],
            ['Số điện thoại', user.phone || 'Chưa cập nhật'],
            ['Vai trò tài khoản', roles[user.role] || 'Khách hàng']
        ];
        info.replaceChildren(...rows.map(([label, value]) => {
            const row = node('div', null, { class: 'profile-info-row' });
            row.append(node('span', label, { class: 'info-label' }), node('span', value, { class: 'info-value' }));
            return row;
        }));
        const name = shell.identity.querySelector('h2');
        if (name) name.textContent = user.fullName || 'Người dùng';
    };
    paintInfo();
    content.append(info);
    if (user.role === 'customer') {
        showWelcomeOffer(content, user).catch(() => {
            // A temporary offer lookup failure must not block profile editing.
            content.append(message('Chưa tải được ưu đãi. Vui lòng thử lại sau.'));
        });
    }

    const form = node('form', null, { class: 'sg-live-form account-edit-form', hidden: '' });
    field(form, 'Họ và tên', 'fullName', { required: '', maxlength: 120, autocomplete: 'name' }).value = user.fullName || '';
    field(form, 'Số điện thoại', 'phone', { type: 'tel', maxlength: 30, autocomplete: 'tel' }).value = user.phone || '';
    form.append(action('Lưu thông tin'));
    const saveStatus = accountMessage();
    content.append(form, saveStatus);

    edit.addEventListener('click', () => {
        form.hidden = !form.hidden;
        edit.setAttribute('aria-expanded', String(!form.hidden));
        edit.lastChild.textContent = form.hidden ? 'Chỉnh sửa' : 'Đóng chỉnh sửa';
        if (!form.hidden) form.elements.fullName.focus();
    });
    wire(form, saveStatus, async values => {
        const fullName = values.get('fullName').trim();
        const phone = values.get('phone').trim();
        await write('auth/profile', 'PUT', { fullName, phone: phone || null });
        user.fullName = fullName;
        user.phone = phone;
        paintInfo();
        form.hidden = true;
        edit.setAttribute('aria-expanded', 'false');
        edit.lastChild.textContent = 'Chỉnh sửa';
        saveStatus.textContent = 'Đã cập nhật thông tin tài khoản.';
    });

    if (user.role === 'customer') {
        const favorites = node('p', null, { class: 'account-favorites-link' });
        favorites.append(link('Địa điểm yêu thích', 'profile.html?view=wishlist'));
        content.append(favorites);
    }
}

async function renderWishlist(panel, status) {
    const favorites = await api.request(
        'customer/wishlist',
        secured
    );

    if (!favorites.length) {
        panel.append(message('Chưa có địa điểm yêu thích.'));
    }

    for (const venue of favorites) {
        const entry = node('form', null, {
            class: 'sg-live-actions'
        });

        entry.append(
            link(venue.name, venueLink(venue.id)),
            action('Bỏ lưu')
        );

        panel.append(entry);

        wire(entry, status, async () => {
            await write(
                'customer/wishlist/' + venue.id,
                'DELETE'
            );

            entry.remove();
            status.textContent = 'Đã bỏ lưu địa điểm.';
        });
    }
}

// ĐỔI MẬT KHẨU
async function password() {
    const panel = section('Đổi mật khẩu');
    if (!requireSession(panel)) return;
    const user = await api.request('auth/me', secured);
    const shell = createAccountShell(user, 'password');
    const content = shell.content;
    content.append(accountHeader('Đổi mật khẩu'));

    const form = node('form', null, {
        class: 'sg-live-form account-password-form'
    });

    field(form, 'Mật khẩu hiện tại', 'currentPassword', {
        type: 'password',
        required: '',
        maxlength: 256,
        autocomplete: 'current-password'
    });

    field(form, 'Mật khẩu mới', 'newPassword', {
        type: 'password',
        required: '',
        minlength: 8,
        maxlength: 256,
        autocomplete: 'new-password'
    });

    field(form, 'Xác nhận mật khẩu mới', 'confirmPassword', {
        type: 'password',
        required: '',
        minlength: 8,
        maxlength: 256,
        autocomplete: 'new-password'
    });

    const formActions = node('div', null, { class: 'account-form-actions' });
    const cancel = node('button', 'Hủy', { type: 'reset', class: 'edit-profile-btn' });
    const submit = action('Cập nhật mật khẩu');
    formActions.append(cancel, submit);
    form.append(formActions);

    const status = message('');
    const guidance = node('div', null, { class: 'password-description' });
    guidance.append(node('i', null, 'fa-solid fa-shield-halved'), node('p', 'Để bảo vệ tài khoản SportGo, vui lòng xác nhận mật khẩu hiện tại và chọn mật khẩu mới.'));
    const tips = node('aside', null, { class: 'account-password-tips' });
    tips.append(node('strong', 'Lưu ý khi tạo mật khẩu'));
    const tipList = node('ul');
    for (const tip of ['Mật khẩu nên có ít nhất 8 ký tự.', 'Nên kết hợp chữ cái và chữ số.', 'Không dùng mật khẩu dễ đoán hoặc đã dùng ở nơi khác.']) {
        tipList.append(node('li', tip));
    }
    tips.append(tipList);
    content.append(guidance, form, tips, status);

    wire(form, status, async values => {
        const currentPassword = values.get('currentPassword');
        const newPassword = values.get('newPassword');
        const confirmPassword = values.get('confirmPassword');

        if (!currentPassword || !newPassword || !confirmPassword) {
            throw new Error('Vui lòng nhập đầy đủ thông tin.');
        }

        if (newPassword.length < 8) {
            throw new Error('Mật khẩu mới phải có ít nhất 8 ký tự.');
        }

        if (newPassword !== confirmPassword) {
            throw new Error('Mật khẩu xác nhận không khớp.');
        }

        if (currentPassword === newPassword) {
            throw new Error('Mật khẩu mới phải khác mật khẩu hiện tại.');
        }

        await write('auth/password', 'PUT', {
            currentPassword,
            newPassword
        });

        form.reset();
        status.textContent = 'Đã cập nhật mật khẩu thành công.';
    });
}

run(
    location.pathname.endsWith('change-password.html')
        ? password
        : profile
);
