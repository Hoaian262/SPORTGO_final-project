
import {
    api, query, venueLink, secured, write, node, field,
    action, message, link, section, wire, requireSession, run
} from './live-pages.js';

async function profile() {
    const modes = {
        login: 'Đăng nhập',
        register: 'Đăng ký',
        recover: 'Quên mật khẩu'
    };

    const view = query.get('view');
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

        if (mode !== 'recover') {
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
                email: values.get('email')
            };

            if (method !== 'recover') {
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
                status.textContent = 'Kiểm tra email để tiếp tục.';
            }
        });

        return;
    }

    const user = await api.request('auth/me', secured);

    if (view === 'wishlist' && user.role === 'customer') {
        panel.append(link('Về tài khoản', 'profile.html'));
        await renderWishlist(panel, status);
        return;
    }

    const form = node('form', null, {
        class: 'sg-live-form'
    });

    field(form, 'Họ và tên', 'fullName', {
        required: '',
        maxlength: 120
    }).value = user.fullName || '';

    field(form, 'Điện thoại', 'phone', {
        type: 'tel',
        maxlength: 30
    }).value = user.phone || '';

    form.append(action('Lưu thông tin'));

    panel.append(
        form,
        link('Đổi mật khẩu', 'change-password.html'),
        link('Lịch sử đặt sân', 'booking-history.html')
    );

    if (user.role === 'host') {
        panel.append(link('Quản lý chủ sân', 'host/'));
    }

    if (user.role === 'admin') {
        panel.append(link('Quản trị SportGo', 'admin/'));
    }

    wire(form, status, async values => {
        await write('auth/profile', 'PUT', {
            fullName: values.get('fullName'),
            phone: values.get('phone') || null
        });

        status.textContent = 'Đã cập nhật thông tin.';
    });

    const logout = node('form');
    logout.append(action('Đăng xuất'));
    panel.append(logout);

    wire(logout, status, async () => {
        await write('auth/logout', 'POST');
        api.save(null);
        location.replace('profile.html');
    });

    if (user.role === 'customer') {
        panel.append(node('h2', 'Địa điểm yêu thích'));
        panel.append(
            link('Mở danh sách yêu thích', 'profile.html?view=wishlist')
        );

        await renderWishlist(panel, status);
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

    const form = node('form', null, {
        class: 'sg-live-form'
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

    form.append(action('Cập nhật mật khẩu'));

    const status = message('');
    panel.append(form, status);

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
