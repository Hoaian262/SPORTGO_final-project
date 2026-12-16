import { appendBookingCount } from './venue-bookings.js';

import {
    api, query, venueLink, secured, write, node, field,
    action, message, link, section, wire, requireSession, run
} from './live-pages.js';
import { decorateAuth } from './auth-ui.js?v=14';
import { createAccountShell, accountHeader, accountMessage } from './account-ui.js?v=3';

async function registrationSuccess(status, signedIn) {
    status.textContent = '';
    const title = 'Bạn đã đăng ký thành công';
    const dialog = node('dialog', null, { class: 'registration-success', 'aria-label': title });
    dialog.append(node('h2', title), node('p', signedIn
        ? 'Đang chuyển về trang chủ…'
        : 'Đang chuyển về trang chủ. Hãy đăng nhập để nhận ưu đãi dành cho thành viên mới.'));
    document.body.append(dialog);
    dialog.showModal();
    if (signedIn) sessionStorage.removeItem('sportgoAfterVerification');
    else sessionStorage.setItem('sportgoAfterVerification', 'login');
    await new Promise(resolve => {
        const timer = setTimeout(resolve, signedIn ? 2000 : 3500);
        dialog.addEventListener('close', () => {
            clearTimeout(timer);
            resolve();
        }, { once: true });
    });
    location.replace('index.html');
}

async function emailAction(reset) {
    // Fragments stay out of HTTP logs. Require a user action before consuming the link.
    const tokenHash = new URLSearchParams(location.hash.slice(1)).get('token_hash');
    const cleanUrl = new URL(location.href);
    cleanUrl.searchParams.delete('token_hash');
    cleanUrl.searchParams.delete('type');
    cleanUrl.hash = '';
    history.replaceState(null, '', cleanUrl);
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
        if (!reset) return registrationSuccess(status, false);
        status.textContent = 'Đã đổi mật khẩu. Hãy đăng nhập bằng mật khẩu mới.';
        panel.append(link(api.session() ? 'Về tài khoản' : 'Đăng nhập', 'profile.html?view=login'));
    });
}

async function confirmRegistrationEmail() {
    const challengeId = query.get('challenge') || '';
    const fragment = new URLSearchParams(location.hash.slice(1));
    let session = {
        access_token: fragment.get('access_token'),
        refresh_token: fragment.get('refresh_token'),
        expires_in: Number(fragment.get('expires_in') || 3600),
        token_type: fragment.get('token_type') || 'bearer'
    };
    const tokenHash = fragment.get('token_hash') || query.get('token_hash');
    const tokenType = fragment.get('type') || query.get('type') || 'magiclink';
    const cleanUrl = new URL(location.href);
    cleanUrl.searchParams.delete('token_hash');
    cleanUrl.searchParams.delete('type');
    cleanUrl.hash = '';
    history.replaceState(null, '', cleanUrl);

    const panel = section('Xác nhận email');
    const status = message('Đang xác nhận email…');
    panel.append(status);
    if (!/^[A-Za-z0-9_-]{43}$/.test(challengeId) || (!session.access_token && !tokenHash)) {
        status.textContent = 'Liên kết xác nhận không hợp lệ hoặc đã hết hạn. Hãy quay lại trang đăng ký và gửi email mới.';
        panel.append(link('Về đăng ký', 'profile.html?view=register'));
        return;
    }

    try {
        if (!session.access_token) {
            session = await api.request('auth/register/verify-link', {
                method: 'POST',
                body: { challengeId, tokenHash, type: tokenType }
            });
        }
        const form = node('form', null, { class: 'sg-live-form' });
        const confirm = action('Xác nhận email');
        form.append(confirm);
        panel.append(form);
        status.textContent = 'Email của bạn đã được xác thực. Bấm nút bên dưới để tiếp tục tạo tài khoản.';
        wire(form, status, async () => {
            confirm.disabled = true;
            api.save(session);
            try {
                await api.request('auth/register/confirm', {
                    method: 'POST',
                    body: { challengeId, refreshToken: session.refresh_token, expiresIn: session.expires_in },
                    auth: true
                });
                sessionStorage.setItem('sportGoRegistrationChallenge', challengeId);
                api.save(null);
                location.replace('profile.html?view=register&challenge=' + encodeURIComponent(challengeId) + '&step=details');
            } catch (error) {
                api.save(null);
                throw error;
            }
        });
    } catch (error) {
        api.save(null);
        status.textContent = error.message || 'Chưa xác nhận được email. Hãy thử lại hoặc gửi email xác nhận mới.';
        panel.append(link('Về đăng ký', 'profile.html?view=register'));
    }
}

async function finishSignIn(session) {
    api.save(session);
    const afterVerification = sessionStorage.getItem('sportgoAfterVerification') === 'login';
    sessionStorage.removeItem('sportgoAfterVerification');

    const target = query.get('return') || '';

    const allowedReturn = /^(?:\/?(?:host|admin)\/|(?:checkout|booking-history|change-password|courts-details)\.html(?:\?|$))/.test(target);
    if (allowedReturn) {
        let destination = target.startsWith('/') ? target : '/' + target;
        const frontendRoot = location.pathname.match(/^(.*\/Front-end)(?:\/|$)/i)?.[1] || '';
        if (frontendRoot && /^\/(?:admin|host)\//i.test(destination)) {
            destination = frontendRoot + destination;
        }
        location.replace(destination);
        return;
    }

    const user = await api.request('auth/me', secured);
    if (afterVerification && user.role === 'customer') {
        location.replace('index.html');
        return;
    }
    const frontendRoot = location.pathname.match(/^(.*\/Front-end)(?:\/|$)/i)?.[1] || '';
    const destination = user.role === 'admin'
        ? frontendRoot + '/admin/index.html'
        : user.role === 'host'
            ? '/host/'
            : 'profile.html';
    location.replace(destination);
}

function enableAuthSlider() {
    const mode = url => url.searchParams.get('view') || 'login';
    const isSwitchable = url => ['login', 'register'].includes(mode(url));
    if (api.session() || !isSwitchable(new URL(location.href))) return;

    function switchForm() {
        const current = document.querySelector('.sg-auth');
        const url = new URL(location.href);
        if (!current || !isSwitchable(url) || api.session()) return;
        const height = current.getBoundingClientRect().height;
        run(async () => {
            await profile();
            const panel = document.querySelector('.sg-auth');
            if (!panel) return;
            const title = panel.querySelector('h1');
            title.tabIndex = -1;
            title.focus({ preventScroll: true });
            if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            const direction = mode(url) === 'register' ? 1 : -1;
            const mobile = matchMedia('(max-width: 768px)').matches;
            const timing = { duration: mobile ? 320 : 520, easing: 'cubic-bezier(.22,.8,.25,1)' };
            if (!mobile) {
                panel.querySelector('.sg-auth-brand').animate([
                    { transform: `translateX(${-direction * 100}%)` }, { transform: 'none' }
                ], timing);
            }
            panel.querySelector('.sg-auth-main').animate([
                { transform: `translateX(${direction * (mobile ? 100 : 75)}%)`, opacity: 0 },
                { transform: 'none', opacity: 1 }
            ], timing);
            panel.animate([{ height: height + 'px' }, { height: panel.getBoundingClientRect().height + 'px' }], timing);
        });
    }

    document.addEventListener('click', event => {
        const link = event.target.closest('.sg-auth-foot a, .site-header .auth-link');
        if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey ||
            event.ctrlKey || event.shiftKey || event.altKey || api.session()) return;
        const next = new URL(link.href);
        const current = new URL(location.href);
        if (next.origin !== current.origin || next.pathname !== current.pathname || !isSwitchable(next)) return;
        event.preventDefault();
        if (mode(current) === mode(next)) return;
        if (current.searchParams.has('return')) next.searchParams.set('return', current.searchParams.get('return'));
        history.pushState(null, '', next);
        switchForm();
    });
    window.addEventListener('popstate', switchForm);
}

async function profile() {
    const query = new URLSearchParams(location.search);
    const modes = {
        login: 'Đăng nhập',
        register: 'Đăng ký',
        recover: 'Quên mật khẩu',
        resend: 'Gửi lại email xác nhận'
    };

    const view = query.get('view');
    if (view === 'register-confirm') return confirmRegistrationEmail();
    if (api.session() || view === 'reset' || view === 'verify') {
        document.body.classList.remove('auth-page');
    }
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
            const passwordInput = field(form, 'Mật khẩu', 'password', {
                type: 'password',
                required: '',
                autocomplete: mode === 'register'
                    ? 'new-password'
                    : 'current-password'
            });
            passwordInput.minLength = 8;
            passwordInput.pattern = '(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9]).+';
        }

        if (mode === 'register') {
            field(form, 'Họ và tên', 'fullName', {
                required: '',
                maxlength: 120,
                autocomplete: 'name'
            });
            field(form, 'Xác nhận mật khẩu', 'confirmPassword', {
                type: 'password',
                required: '',
                minlength: 8,
                autocomplete: 'new-password'
            });
        }

        form.append(action(
            mode === 'recover'
                ? 'Gửi yêu cầu khôi phục'
                : modes[mode]
        ));

        panel.append(form);
        const registration = mode === 'register' ? {
            start: email => api.request('auth/register/start', { method: 'POST', body: { email } }),
            status: challengeId => api.request('auth/register/status?challengeId=' + encodeURIComponent(challengeId)),
            complete: async payload => {
                const session = await api.request('auth/register/complete', { method: 'POST', body: payload });
                if (!form.isConnected) return;
                api.save(session);
                sessionStorage.removeItem('sportgoAfterVerification');
                location.replace('index.html');
            }
        } : null;
        const fields = decorateAuth({ panel, form, status, tabs, mode, query, finishSignIn, registration });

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

            let session;
            try {
                session = await write('auth/' + method, 'POST', body);
            } catch (error) {
                if (method === 'login' && [400, 401].includes(error.status)) {
                    status.textContent = 'Tài khoản không tồn tại hoặc sai mật khẩu.';
                    status.dataset.state = 'error';
                    for (const name of ['email', 'password']) {
                        const wrapper = fields[name];
                        wrapper.querySelector('input').setAttribute('aria-invalid', 'true');
                        wrapper.querySelector('.sg-auth-input').classList.add('is-invalid');
                    }
                    return;
                }
                throw error;
            }

            if (!form.isConnected) return;
            if (session?.access_token) {
                if (method === 'register') {
                    api.save(session);
                    return registrationSuccess(status, true);
                }
                await finishSignIn(session);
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
        const shell = createAccountShell(user, 'wishlist');
        shell.content.append(accountHeader('Địa điểm yêu thích'), status);
        await renderWishlist(shell.content, status);
        return;
    }

    const shell = createAccountShell(user, 'info');
    const content = shell.content;
    const edit = node('button', null, {
        type: 'button',
        class: 'edit-profile-btn',
        'aria-expanded': 'false'
    });
    edit.append(node('span', 'Chỉnh sửa'));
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

}

async function renderWishlist(panel, status) {
    const favorites = await api.request(
        'customer/wishlist',
        secured
    );
    const count = node('p', `Hiện có ${favorites.length} sân`, {
        class: 'account-favorites-intro',
        'aria-label': `Hiện có ${favorites.length} sân được yêu thích`
    });
    const grid = node('div', null, { class: 'account-favorites-grid' });
    panel.append(count, grid);

    const showEmpty = () => {
        grid.replaceChildren();
        const empty = node('div', null, { class: 'account-favorites-empty' });
        empty.append(node('i', null, { class: 'fa-regular fa-heart', 'aria-hidden': 'true' }),
            node('h3', 'Chưa có sân yêu thích'),
            link('Khám phá sân', 'courts.html'));
        grid.append(empty);
    };
    const updateCount = () => {
        const total = grid.querySelectorAll('.account-favorite-card').length;
        count.textContent = `Hiện có ${total} sân`;
        count.setAttribute('aria-label', `Hiện có ${total} sân được yêu thích`);
        if (!total) showEmpty();
    };

    if (!favorites.length) {
        showEmpty();
        return;
    }

    for (const venue of favorites) {
        const card = node('article', null, { class: 'account-favorite-card' });
        const photo = node('img', null, {
            src: /^https:\/\//i.test(venue.coverImage || '') || /^images\//i.test(venue.coverImage || '')
                ? venue.coverImage : 'images/court-header.jpeg',
            alt: venue.name,
            loading: 'lazy'
        });
        const image = node('div', null, { class: 'account-favorite-image' });
        photo.addEventListener('error', () => { photo.src = 'images/court-header.jpeg'; }, { once: true });
        const remove = node('button', null, {
            type: 'button', class: 'account-favorite-remove',
            'aria-label': `Bỏ ${venue.name} khỏi địa điểm yêu thích`, title: 'Bỏ yêu thích'
        });
        remove.append(node('i', null, { class: 'fa-solid fa-heart', 'aria-hidden': 'true' }));
        image.append(photo, remove);
        const body = node('div', null, { class: 'account-favorite-body' });
        body.append(node('h3', venue.name));
        body.append(node('p', venue.address || 'Địa chỉ đang cập nhật', { class: 'account-favorite-address' }));
        const rating = node('p', null, { class: 'account-favorite-rating' });
        const reviews = node('span');
        if (Number(venue.reviewCount) > 0 && venue.averageRating != null && Number.isFinite(Number(venue.averageRating))) {
            reviews.append(node('i', null, { class: 'fa-solid fa-star', 'aria-hidden': 'true' }),
                document.createTextNode(` ${Number(venue.averageRating).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} (${venue.reviewCount})`));
        } else {
            reviews.textContent = 'Chưa có đánh giá';
        }
        rating.append(reviews);
        appendBookingCount(rating, venue.bookingCount);
        body.append(rating);
        const price = Number(venue.minimumPrice || Math.min(...(venue.courts || []).map(court => Number(court.basePrice)).filter(Number.isFinite)));
        const priceLabel = Number.isFinite(price) && price > 0
            ? `${new Intl.NumberFormat('vi-VN').format(price)}đ/giờ`
            : 'Giá đang cập nhật';
        body.append(node('strong', priceLabel, { class: 'account-favorite-price' }));
        const actions = node('div', null, { class: 'account-favorite-actions' });
        actions.append(link('Xem sân', venueLink(venue.id)));
        body.append(actions);
        card.append(image, body);
        grid.append(card);
        remove.addEventListener('click', async () => {
            remove.disabled = true;
            try {
                await write('customer/wishlist/' + venue.id, 'DELETE');
                card.remove();
                status.textContent = `Đã bỏ ${venue.name} khỏi địa điểm yêu thích.`;
                updateCount();
            } catch (error) {
                status.textContent = error.message || 'Không thể bỏ lưu địa điểm lúc này.';
                remove.disabled = false;
            }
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

    const addPasswordField = (label, name, autocomplete, minlength) => {
        const input = field(form, label, name, {
            type: 'password',
            required: '',
            maxlength: 256,
            autocomplete,
            ...(minlength ? { minlength } : {})
        });
        const wrapper = node('span', null, { class: 'password-input-wrap' });
        input.parentElement.replaceChild(wrapper, input);
        wrapper.append(input);

        const toggle = node('button', null, {
            type: 'button',
            class: 'password-visibility-toggle',
            'aria-label': `Hiện ${label.toLowerCase()}`,
            'aria-pressed': 'false'
        });
        const icon = node('i', null, { class: 'fa-solid fa-eye-slash', 'aria-hidden': 'true' });
        toggle.append(icon);
        toggle.addEventListener('click', () => {
            const visible = input.type === 'password';
            input.type = visible ? 'text' : 'password';
            icon.className = `fa-solid ${visible ? 'fa-eye' : 'fa-eye-slash'}`;
            toggle.setAttribute('aria-label', `${visible ? 'Ẩn' : 'Hiện'} ${label.toLowerCase()}`);
            toggle.setAttribute('aria-pressed', String(visible));
            input.focus({ preventScroll: true });
        });
        wrapper.append(toggle);
    };

    addPasswordField('Mật khẩu hiện tại', 'currentPassword', 'current-password');
    addPasswordField('Mật khẩu mới', 'newPassword', 'new-password', 8);

    addPasswordField('Xác nhận mật khẩu mới', 'confirmPassword', 'new-password', 8);

    const formActions = node('div', null, { class: 'account-form-actions' });
    const cancel = node('button', 'Hủy', { type: 'reset', class: 'edit-profile-btn' });
    const submit = action('Cập nhật mật khẩu');
    formActions.append(cancel, submit);
    form.append(formActions);

    const status = message('');
    status.classList.add('account-password-status');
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

if (location.pathname.endsWith('profile.html')) enableAuthSlider();
run(
    location.pathname.endsWith('change-password.html')
        ? password
        : profile
);
