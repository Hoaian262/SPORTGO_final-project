// Giao diện đăng nhập / đăng ký / khôi phục. Chỉ sắp xếp lại DOM, không đổi logic gửi form.
import { api, node } from './live-pages.js';

const TEXT = {
    login: ['Chào mừng trở lại', 'Đăng nhập để đặt sân và theo dõi lịch của bạn.'],
    register: ['Tạo tài khoản', 'Chỉ cần vài thông tin để bắt đầu đặt sân.'],
    recover: ['Quên mật khẩu?', 'Nhập email tài khoản để nhận hướng dẫn đặt lại mật khẩu.'],
    resend: ['Xác nhận email', 'Nhập email đã đăng ký để nhận lại thư xác nhận.']
};

const svg = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const ICONS = {
    email: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>'),
    password: svg('<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'),
    confirmPassword: svg('<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'),
    fullName: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>'),
    otp: svg('<circle cx="6" cy="6" r="1"/><circle cx="12" cy="6" r="1"/><circle cx="18" cy="6" r="1"/><circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="12" r="1"/><path d="M5 18h14"/>'),
    eye: svg('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'),
    eyeOff: svg('<path d="M3 3l18 18M10 5.2A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.7M6 6.5A17 17 0 0 0 2 12s4 7 10 7a10 10 0 0 0 4-.8"/>')
};

const BRAND = `
    <div class="sg-auth-brand">
        <svg class="sg-auth-court" viewBox="0 0 300 180" aria-hidden="true">
            <path pathLength="100" d="M10 10H290V170H10Z"/><path pathLength="100" d="M150 10V170"/>
            <path pathLength="100" d="M103 10V170M197 10V170"/><path pathLength="100" d="M10 90H103M197 90H290"/>
        </svg>
        <p class="sg-auth-headline" lang="en">Game <span>on.</span></p>
        <p class="sg-auth-lead">Tìm sân, chọn giờ và ra sân cùng SportGo.</p>
        <ul>
            <li>Đặt sân trực tuyến</li>
            <li>Xem lại lịch sử đặt sân</li>
            <li>Lưu địa điểm yêu thích</li>
        </ul>
    </div>`;

// Đổi <label>chữ<input></label> thành ô nhập có biểu tượng
function decorateField(input, mode, returnQuery) {
    const old = input.parentElement;
    const name = input.name;
    input.id = 'auth-' + name;
    input.placeholder = {
        email: 'ban@example.com',
        fullName: 'Nguyễn Văn A',
        password: 'Nhập mật khẩu',
        confirmPassword: 'Nhập lại mật khẩu'
    }[name];

    const wrapper = node('div', null, { class: 'sg-auth-field', 'data-field': name });
    const top = node('div', null, { class: 'sg-auth-label' });
    top.append(node('label', old.firstChild.textContent, { for: input.id }));
    let forgot = null;
    if (name === 'password' && mode === 'login') {
        forgot = node('p', null, { class: 'sg-auth-forgot' });
        forgot.append(node('a', 'Quên mật khẩu ?', { href: 'profile.html?view=recover' + returnQuery }));
    }
    const box = node('div', null, { class: 'sg-auth-input' });
    box.innerHTML = ICONS[name];
    box.append(input);

    if (name === 'password' || name === 'confirmPassword') {
        const toggle = node('button', null, { type: 'button', 'aria-label': 'Hiện mật khẩu', 'aria-pressed': 'false' });
        toggle.innerHTML = ICONS.eyeOff;
        toggle.addEventListener('click', () => {
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            toggle.innerHTML = show ? ICONS.eye : ICONS.eyeOff;
            toggle.setAttribute('aria-pressed', String(show));
            toggle.setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
        });
        box.append(toggle);
    }
    wrapper.append(top, box);
    if (forgot) wrapper.append(forgot);
    old.replaceWith(wrapper);
    return wrapper;
}

function prepareRegistrationSteps(form, fields, status, intro) {
    const emailField = fields.email;
    const nameField = fields.fullName;
    const passwordField = fields.password;
    const confirmPasswordField = fields.confirmPassword;
    const emailInput = emailField.querySelector('input');
    const nameInput = nameField.querySelector('input');
    const passwordInput = passwordField.querySelector('input');
    const confirmPasswordInput = confirmPasswordField.querySelector('input');
    const submit = form.querySelector('.court-card-button');

    form.prepend(emailField);
    for (const [wrapper, input] of [[nameField, nameInput], [passwordField, passwordInput], [confirmPasswordField, confirmPasswordInput]]) {
        wrapper.hidden = true;
        input.disabled = true;
    }

    const otpInput = node('input', null, {
        id: 'auth-registration-otp',
        name: 'registrationOtp',
        type: 'text',
        inputmode: 'numeric',
        autocomplete: 'one-time-code',
        maxlength: '6',
        pattern: '[0-9]{6}',
        placeholder: 'Nhập mã OTP',
        required: ''
    });
    const otpLabel = node('div', null, { class: 'sg-auth-label' });
    otpLabel.append(node('label', 'Mã OTP', { for: otpInput.id }));
    const otpBox = node('div', null, { class: 'sg-auth-input' });
    otpBox.innerHTML = ICONS.otp;
    otpBox.append(otpInput);
    const otpField = node('div', null, { class: 'sg-auth-field', hidden: '' });
    otpField.append(otpLabel, otpBox);
    otpInput.disabled = true;

    const resendRow = node('p', null, { class: 'sg-auth-resend', hidden: '' });
    const resendLink = node('a', 'Gửi lại', { href: '#resend-otp' });
    resendRow.append(document.createTextNode('Chưa nhận được OTP? '), resendLink);
    resendLink.addEventListener('click', event => {
        event.preventDefault();
        status.textContent = 'Giao diện xem trước: chức năng gửi lại OTP chưa được kết nối.';
    });

    form.insertBefore(otpField, submit);
    form.insertBefore(resendRow, submit);
    submit.textContent = 'Nhận OTP';

    let step = 'email';
    form.addEventListener('submit', event => {
        if (step === 'details') {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (!nameInput.reportValidity() || !passwordInput.reportValidity() || !confirmPasswordInput.reportValidity()) return;
            if (passwordInput.value !== confirmPasswordInput.value) {
                confirmPasswordInput.setCustomValidity('Mật khẩu xác nhận chưa khớp.');
                confirmPasswordInput.reportValidity();
                confirmPasswordInput.addEventListener('input', () => confirmPasswordInput.setCustomValidity(''), { once: true });
                return;
            }
            status.textContent = 'Giao diện xem trước: đăng ký chưa được kết nối với dịch vụ OTP.';
            return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();

        if (step === 'email') {
            if (!emailInput.reportValidity()) return;
            step = 'otp';
            otpField.hidden = false;
            otpInput.disabled = false;
            resendRow.hidden = false;
            submit.textContent = 'Xác thực';
            intro.textContent = 'Nhập mã OTP để xác minh email của bạn.';
            status.textContent = 'Giao diện xem trước: mã OTP chưa được gửi thật.';
            otpInput.focus();
            return;
        }

        if (!otpInput.reportValidity()) return;
        step = 'details';
        otpField.hidden = true;
        otpInput.disabled = true;
        resendRow.hidden = true;
        nameField.hidden = false;
        nameInput.disabled = false;
        passwordField.hidden = false;
        passwordInput.disabled = false;
        confirmPasswordField.hidden = false;
        confirmPasswordInput.disabled = false;
        emailInput.readOnly = true;
        submit.textContent = 'Đăng ký';
        intro.textContent = 'Nhập họ tên và mật khẩu để hoàn tất tạo tài khoản.';
        status.textContent = 'Giao diện xem trước: mã OTP chưa được xác thực với máy chủ.';
        nameInput.focus();
    });
}

// ---------- Đăng nhập Google / Apple ----------
const VERIFIER_KEY = 'sg-oauth-verifier';
const base64url = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

async function startOAuth(provider, status, returnQuery) {
    status.textContent = 'Đang chuyển hướng…';
    try {
        const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
        const redirectTo = location.origin + location.pathname + '?view=login' + returnQuery;
        const options = new URLSearchParams({ challenge: base64url(new Uint8Array(hash)), redirectTo });
        const { url } = await api.request('auth/oauth/' + provider + '?' + options);
        sessionStorage.setItem(VERIFIER_KEY, verifier);
        location.assign(url);
    } catch (error) {
        status.textContent = error.message;
    }
}

// Khi nhà cung cấp chuyển về kèm ?code=... thì đổi mã lấy phiên đăng nhập
async function completeOAuth(status, query, finishSignIn) {
    const code = query.get('code');
    const failed = query.get('error');
    if (!code && !failed) return;
    const verifier = sessionStorage.getItem(VERIFIER_KEY);
    sessionStorage.removeItem(VERIFIER_KEY);
    const clean = new URL(location.href);
    ['code', 'error', 'error_code', 'error_description'].forEach(key => clean.searchParams.delete(key));
    clean.hash = '';
    history.replaceState(null, '', clean);
    if (failed || !verifier) {
        status.textContent = 'Chưa đăng nhập được. Vui lòng thử lại.';
        return;
    }
    status.textContent = 'Đang đăng nhập…';
    try {
        await finishSignIn(await api.request('auth/oauth/exchange', { method: 'POST', body: { code, verifier } }));
    } catch (error) {
        status.textContent = error.message;
    }
}

async function social(main, form, status, returnQuery) {
    const enabled = await api.request('auth/oauth/providers').catch(() => []);
    if (!Array.isArray(enabled) || !main.isConnected) return;
    const block = node('div', null, { class: 'sg-auth-social' });
    block.append(node('p', 'hoặc tiếp tục với', { class: 'sg-auth-divider' }));
    const row = node('div', null, { class: 'sg-auth-providers' });
    for (const [key, label] of [['google', 'Google'], ['apple', 'Apple']]) {
        if (!enabled.includes(key)) continue;
        const button = node('button', null, { type: 'button', 'data-provider': key });
        button.append(node('i', null, { class: 'fa-brands fa-' + key, 'aria-hidden': 'true' }), node('span', label));
        button.addEventListener('click', () => startOAuth(key, status, returnQuery));
        row.append(button);
    }
    block.append(row);
    if (row.childElementCount) form.after(block);
}

export function decorateAuth({ panel, form, status, tabs, mode, query, finishSignIn }) {
    const options = query.has('return') ? '&' + new URLSearchParams({ return: query.get('return') }) : '';
    const [title, intro] = TEXT[mode];

    panel.classList.add('sg-auth');
    panel.querySelector('h1').textContent = title;

    const fields = Object.fromEntries(
        [...form.querySelectorAll('input')].map(input => [input.name, decorateField(input, mode, options)])
    );
    if (fields.fullName) form.prepend(fields.fullName); // họ tên lên đầu khi đăng ký

    status.classList.add('sg-auth-status');
    form.append(status);

    const main = node('div', null, { class: 'sg-auth-main' });
    main.append(panel.querySelector('h1'), node('p', intro, { class: 'sg-auth-intro' }));

    tabs.remove(); // thay bằng liên kết chuyển đổi ở cuối biểu mẫu
    const switchTo = (view, text) => node('a', text, { href: 'profile.html?view=' + view + options });

    if (mode === 'login' || mode === 'register') {
        const foot = node('p', mode === 'login' ? 'Chưa có tài khoản? ' : 'Đã có tài khoản? ', { class: 'sg-auth-foot' });
        foot.append(mode === 'login' ? switchTo('register', 'Đăng ký') : switchTo('login', 'Đăng nhập'));
        main.append(form, foot);
        if (mode === 'register') {
            prepareRegistrationSteps(form, fields, status, main.querySelector('.sg-auth-intro'));
        }
        if (!query.has('code') && mode === 'login') social(main, form, status, options);
    } else {
        const foot = node('p', null, { class: 'sg-auth-foot' });
        foot.append(node('a', '← Về đăng nhập', { href: 'profile.html?view=login' + options }));
        main.append(form, foot);
    }

    panel.insertAdjacentHTML('afterbegin', BRAND);
    panel.append(main);
    completeOAuth(status, query, finishSignIn);
}
