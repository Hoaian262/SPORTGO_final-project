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
const PASSWORD_GUIDANCE = 'Vui lòng nhập mật khẩu có ít nhất 8 ký tự, ít nhất 1 ký tự hoa, 1 ký tự thường và 1 số!';

function setFieldError(wrapper, text) {
    const input = wrapper.querySelector('input');
    const box = wrapper.querySelector('.sg-auth-input');
    const error = wrapper.querySelector('.sg-auth-error');
    const invalid = Boolean(text);
    input.setAttribute('aria-invalid', String(invalid));
    input.setCustomValidity(text || '');
    box.classList.toggle('is-invalid', invalid);
    if (error) {
        error.textContent = text || '';
        error.hidden = !text;
    }
}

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
    const error = node('p', null, { id: input.id + '-error', class: 'sg-auth-error', hidden: '' });
    input.setAttribute('aria-describedby', error.id);
    input.setAttribute('aria-invalid', 'false');
    input.addEventListener('input', () => setFieldError(wrapper, ''));
    input.addEventListener('invalid', event => {
        event.preventDefault();
        if (input.validity.customError) {
            setFieldError(wrapper, input.validationMessage);
            return;
        }
        let text = '';
        if (name === 'email') {
            text = input.validity.valueMissing
                ? 'Vui lòng nhập email.'
                : 'Email không đúng định dạng';
        } else if (name === 'password') {
            text = PASSWORD_GUIDANCE;
        } else if (name === 'confirmPassword') {
            text = input.validity.valueMissing
                ? 'Vui lòng xác nhận mật khẩu.'
                : 'Mật khẩu xác nhận chưa đúng định dạng.';
        } else if (name === 'fullName') {
            text = 'Vui lòng nhập họ và tên.';
        }
        setFieldError(wrapper, text || 'Thông tin chưa hợp lệ.');
    });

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
    wrapper.append(top, box, error);
    if (forgot) wrapper.append(forgot);
    old.replaceWith(wrapper);
    return wrapper;
}

function prepareRegistrationSteps(form, fields, status, intro, query, registration) {
    const emailField = fields.email;
    const nameField = fields.fullName;
    const passwordField = fields.password;
    const confirmPasswordField = fields.confirmPassword;
    const emailInput = emailField.querySelector('input');
    const nameInput = nameField.querySelector('input');
    const passwordInput = passwordField.querySelector('input');
    const confirmPasswordInput = confirmPasswordField.querySelector('input');
    const submit = form.querySelector('.court-card-button');
    const waitForNextPoll = () => new Promise(resolve => setTimeout(resolve, 2500));

    form.prepend(emailField);
    for (const [wrapper, input] of [[nameField, nameInput], [passwordField, passwordInput], [confirmPasswordField, confirmPasswordInput]]) {
        wrapper.hidden = true;
        input.disabled = true;
    }
    let step = 'email';
    let challengeId = '';

    const setLoading = (text, loading) => {
        status.textContent = text;
        if (loading) status.dataset.loading = 'true';
        else delete status.dataset.loading;
    };

    const returnToEmail = text => {
        step = 'email';
        emailField.hidden = false;
        emailInput.disabled = false;
        emailInput.readOnly = false;
        submit.hidden = false;
        submit.disabled = false;
        submit.textContent = 'Xác nhận email';
        intro.textContent = 'Chỉ cần xác nhận email để bắt đầu tạo tài khoản.';
        setLoading(text, false);
        const next = new URL(location.href);
        next.searchParams.delete('challenge');
        next.searchParams.delete('step');
        history.replaceState(null, '', next);
    };

    const showDetails = email => {
        step = 'details';
        emailField.hidden = false;
        emailInput.disabled = false;
        if (email) emailInput.value = email;
        emailInput.readOnly = true;
        for (const [wrapper, input] of [[nameField, nameInput], [passwordField, passwordInput], [confirmPasswordField, confirmPasswordInput]]) {
            wrapper.hidden = false;
            input.disabled = false;
        }
        submit.hidden = false;
        submit.disabled = false;
        submit.textContent = 'Tạo tài khoản';
        intro.textContent = 'Email đã xác nhận. Nhập thông tin để hoàn tất tạo tài khoản.';
        setLoading('', false);
        nameInput.focus();
        const next = new URL(location.href);
        next.searchParams.set('step', 'details');
        next.searchParams.set('challenge', challengeId);
        history.replaceState(null, '', next);
    };

    const pollUntilVerified = async () => {
        step = 'waiting';
        emailField.hidden = true;
        submit.hidden = true;
        intro.textContent = 'Mở email SportGo đã gửi và bấm Xác nhận để tiếp tục.';
        setLoading('Chờ xác nhận email…\nTrang này sẽ tự chuyển khi bạn xác nhận.', true);
        while (step === 'waiting' && form.isConnected) {
            try {
                const current = await registration.status(challengeId);
                if (!form.isConnected) return;
                if (current.state === 'verified') {
                    showDetails(current.email);
                    return;
                }
                if (current.state === 'failed') {
                    returnToEmail(current.message || 'Không thể xác nhận email này.');
                    return;
                }
            } catch (error) {
                if (!form.isConnected) return;
                if (error.status === 404) {
                    returnToEmail('Yêu cầu xác nhận đã hết hạn. Vui lòng gửi email xác nhận mới.');
                    return;
                }
                setLoading(error.message || 'Đang kiểm tra xác nhận email…', true);
            }
            await waitForNextPoll();
        }
    };

    const existingChallenge = query.get('challenge');
    if (existingChallenge) {
        challengeId = existingChallenge;
        emailInput.value = sessionStorage.getItem('sportGoRegistrationEmail') || '';
        // The form is attached to the new panel after the fields are prepared.
        queueMicrotask(pollUntilVerified);
    } else {
        submit.textContent = 'Xác nhận email';
    }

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
            submit.disabled = true;
            setLoading('Đang tạo tài khoản…', true);
            registration.complete({
                challengeId,
                fullName: nameInput.value.trim(),
                password: passwordInput.value
            }).catch(error => {
                submit.disabled = false;
                setLoading(error.message || 'Chưa tạo được tài khoản. Vui lòng thử lại.', false);
            });
            return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();
        if (step !== 'email' || !emailInput.reportValidity()) return;
        submit.disabled = true;
        setLoading('Đang gửi email xác nhận…', true);
        registration.start(emailInput.value.trim()).then(result => {
            if (!form.isConnected) return;
            challengeId = result.challengeId;
            sessionStorage.setItem('sportGoRegistrationChallenge', challengeId);
            sessionStorage.setItem('sportGoRegistrationEmail', emailInput.value.trim());
            const next = new URL(location.href);
            next.searchParams.set('challenge', challengeId);
            history.replaceState(null, '', next);
            submit.disabled = false;
            pollUntilVerified();
        }).catch(error => {
            submit.disabled = false;
            setLoading(error.message || 'Chưa gửi được email xác nhận. Vui lòng thử lại.', false);
        });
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

export function decorateAuth({ panel, form, status, tabs, mode, query, finishSignIn, registration }) {
    const options = query.has('return') ? '&' + new URLSearchParams({ return: query.get('return') }) : '';
    const [title, intro] = TEXT[mode];

    panel.classList.add('sg-auth');
    panel.dataset.mode = mode;
    panel.querySelector('h1').textContent = title;
    if (mode === 'login' || mode === 'register') {
        panel.querySelector('h1').classList.add('sg-auth-display-title');
    }

    const fields = Object.fromEntries(
        [...form.querySelectorAll('input')].map(input => [input.name, decorateField(input, mode, options)])
    );
    if (fields.fullName) form.prepend(fields.fullName); // họ tên lên đầu khi đăng ký

    status.classList.add('sg-auth-status');
    form.append(status);

    const main = node('div', null, { class: 'sg-auth-main' });
    const introText = node('p', intro, { class: 'sg-auth-intro' });
    if (mode === 'login' || mode === 'register') introText.classList.add('sg-auth-intro-centered');
    main.append(panel.querySelector('h1'), introText);

    tabs.remove(); // thay bằng liên kết chuyển đổi ở cuối biểu mẫu
    const switchTo = (view, text) => node('a', text, { href: 'profile.html?view=' + view + options });

    if (mode === 'login' || mode === 'register') {
        if (mode === 'login') {
            form.addEventListener('input', () => {
                status.textContent = '';
                delete status.dataset.state;
            });
        }
        const foot = node('p', mode === 'login' ? 'Chưa có tài khoản? ' : 'Đã có tài khoản? ', { class: 'sg-auth-foot' });
        foot.append(mode === 'login' ? switchTo('register', 'Đăng ký') : switchTo('login', 'Đăng nhập'));
        main.append(status, form, foot);
        if (mode === 'register') {
            prepareRegistrationSteps(form, fields, status, main.querySelector('.sg-auth-intro'), query, registration);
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
    return fields;
}
