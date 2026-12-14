import { api, secured, node } from './live-pages.js';

const DWELL_MS = 3500;
const VISIT_START_KEY = 'sportgo-promo-visit-start';
const OUTER = 'M10 10H290V170H10Z';
const SPORTS = [
    {
        name: 'Cầu lông',
        lines: [OUTER, 'M10 22H290M10 158H290', 'M150 10V170', 'M117 10V170M183 10V170', 'M30 10V170M270 10V170M30 90H117M183 90H270'],
        ball: '<path d="M-13-12L-4 6H4L13-12Z" fill="#fff" stroke="#096047" stroke-width="2"/><path d="M-4-12L0 6L4-12" fill="none" stroke="#096047" stroke-width="1.5"/><circle cy="10" r="6" fill="#096047"/>'
    },
    {
        name: 'Pickleball',
        lines: [OUTER, 'M150 10V170', 'M103 10V170', 'M197 10V170', 'M10 90H103M197 90H290'],
        ball: '<circle r="15" fill="#d9ee3f"/><g fill="#096047"><circle cy="-7" r="2.6"/><circle cx="-7" cy="3" r="2.6"/><circle cx="7" cy="3" r="2.6"/><circle cy="8" r="2"/></g>'
    },
    {
        name: 'Bóng đá',
        lines: [OUTER, 'M150 10V170', 'M150 58A32 32 0 1 1 149.9 58', 'M10 40H55V140H10M290 40H245V140H290', 'M10 65H28V115H10M290 65H272V115H290'],
        ball: '<circle r="15" fill="#fff" stroke="#082d25" stroke-width="1.5"/><path d="M0-6L6-2L4 5H-4L-6-2Z M0-6V-15M6-2L14-5M4 5L9 12M-4 5L-9 12M-6-2L-14-5" fill="#082d25" stroke="#082d25" stroke-width="1.6"/>'
    },
    {
        name: 'Tennis',
        lines: [OUTER, 'M10 30H290M10 150H290', 'M80 30V150M220 30V150', 'M80 90H220', 'M150 6V174'],
        ball: '<circle r="15" fill="#e8f95a"/><path d="M-11-10C0-5 0 5-11 10M11-10C0-5 0 5 11 10" fill="none" stroke="#fff" stroke-width="2.5"/>'
    },
    {
        name: 'Bóng rổ',
        lines: [OUTER, 'M150 10V170M150 66A24 24 0 1 1 149.9 66', 'M10 62H68V118H10M290 62H232V118H290', 'M68 66A24 24 0 0 1 68 114M232 66A24 24 0 0 0 232 114', 'M10 22H40A68 68 0 0 1 40 158H10M290 22H260A68 68 0 0 0 260 158H290'],
        ball: '<circle r="15" fill="#f29d38"/><path d="M-15 0H15M0-15V15M-10-11C-3-4-3 4-10 11M10-11C3-4 3 4 10 11" fill="none" stroke="#082d25" stroke-width="1.6"/>'
    }
];

const court = `
<svg class="sg-court" viewBox="0 0 300 180" aria-hidden="true">
    <rect class="sg-court-floor" width="300" height="180" rx="8"/>
    ${SPORTS.map(sport => `<g class="sg-lines">${sport.lines.map(d => `<path d="${d}" pathLength="100"/>`).join('')}</g>`).join('')}
    <rect class="sg-beam" x="10" y="10" width="280" height="160" pathLength="100"/>
</svg>`;

let stylesReady;
function loadStyles() {
    if (stylesReady) return stylesReady;
    stylesReady = new Promise(resolve => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = new URL('../CSS/welcome-offer.css', import.meta.url);
        link.dataset.sgWelcomeOffer = '';
        link.addEventListener('load', resolve, { once: true });
        link.addEventListener('error', resolve, { once: true });
        document.head.append(link);
    });
    return stylesReady;
}

function money(value) {
    return new Intl.NumberFormat('vi-VN').format(Number(value)) + 'đ';
}

function headline(text, letters) {
    return text.split(' ').map(word => `<span class="sg-word">${[...word].map(char =>
        `<span class="sg-letter" style="--i:${letters.index++}">${char}</span>`
    ).join('')}</span>`).join(' ');
}

function buildMarkup(offer) {
    const unit = offer.discountType === 'percentage' ? '%' : ' ₫';
    const code = String(offer.code || '');
    const expires = new Date(offer.expiresAt);
    const expiryText = Number.isNaN(expires.getTime()) ? '' : new Intl.DateTimeFormat('vi-VN', {
        dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh'
    }).format(expires);
    const terms = [
        'Ưu đãi dành cho thành viên mới đủ điều kiện',
        Number(offer.minimum) > 0 ? `Áp dụng cho đơn từ ${money(offer.minimum)}` : '',
        Number(offer.maximum) > 0 ? `Mức giảm tối đa ${money(offer.maximum)}` : '',
        expiryText ? `Dùng một lần, đến ${expiryText} (giờ Việt Nam).` : 'Dùng một lần cho tài khoản thành viên đủ điều kiện.'
    ].filter(Boolean).join(' · ');

    const dialog = node('dialog', null, {
        class: 'sg-promo',
        'aria-labelledby': 'sg-promo-title'
    });
    const letters = { index: 0 };
    dialog.innerHTML = `
        <button type="button" class="sg-promo-close" aria-label="Đóng">&times;</button>
        <div class="sg-promo-body">
            <div class="sg-promo-copy">
                <h2 id="sg-promo-title" lang="en" aria-label="Welcome to the game">
                    <span aria-hidden="true">${headline('Welcome', letters)}</span>
                    <span aria-hidden="true">${headline('to the game', letters)}</span>
                </h2>
                <p class="sg-promo-sub">Chào mừng bạn đến với SportGo</p>
                <div class="sg-ticket">
                    <div class="sg-ticket-main">
                        <span class="sg-ticket-label">VOUCHER ĐẶT SÂN</span>
                        <strong class="sg-ticket-value">GIẢM <span class="sg-count" data-value="${Number(offer.discountValue)}">0</span>${unit}</strong>
                        <span class="sg-ticket-code"></span>
                    </div>
                    <div class="sg-ticket-stub">
                        <span class="sg-ticket-bars" aria-hidden="true"></span>
                        <button type="button" class="sg-ticket-copy" aria-live="polite">Sao chép</button>
                    </div>
                </div>
                <p class="sg-promo-terms"></p>
                <a class="sg-promo-cta" href="courts.html" autofocus>Đặt sân ngay <span aria-hidden="true">&rarr;</span></a>
            </div>
            <div class="sg-show" aria-hidden="true">
                <span class="sg-show-word">GO!</span>
                <div class="sg-stage">
                    ${court}
                    <span class="sg-ripple"></span>
                    <div class="sg-pin">
                        <svg viewBox="-30 -30 60 76">
                            <path d="M0 44C-8 30-26 18-26 0a26 26 0 1 1 52 0C26 18 8 30 0 44Z" fill="#b7ed62"/>
                            <circle r="20" fill="#fff"/><g class="sg-ball"></g>
                        </svg>
                    </div>
                </div>
                <p class="sg-sport"></p>
                <p class="sg-tagline">Chọn môn, chọn sân, ra sân ngay</p>
                <div class="sg-dots">${SPORTS.map(() => '<i></i>').join('')}</div>
            </div>
        </div>`;

    dialog.querySelector('.sg-ticket-code').textContent = code;
    dialog.querySelector('.sg-promo-terms').textContent = terms;
    return dialog;
}

function countUp(target) {
    const finalValue = Number(target.dataset.value);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        target.textContent = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(finalValue);
        return () => {};
    }
    let frameId;
    const timerId = window.setTimeout(() => {
        const startedAt = performance.now();
        const tick = now => {
            const progress = Math.min((now - startedAt) / 700, 1);
            const value = finalValue * progress;
            target.textContent = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value);
            if (progress < 1) frameId = requestAnimationFrame(tick);
        };
        frameId = requestAnimationFrame(tick);
    }, 1500);
    return () => {
        window.clearTimeout(timerId);
        if (frameId) cancelAnimationFrame(frameId);
    };
}

function play(dialog) {
    const lines = dialog.querySelectorAll('.sg-lines');
    const dots = dialog.querySelectorAll('.sg-dots i');
    const drops = dialog.querySelectorAll('.sg-pin, .sg-ripple');
    let index = 0;
    const show = () => {
        lines.forEach((item, i) => item.classList.toggle('is-on', i === index));
        dots.forEach((item, i) => item.classList.toggle('is-on', i === index));
        dialog.querySelector('.sg-ball').innerHTML = SPORTS[index].ball;
        dialog.querySelector('.sg-sport').textContent = SPORTS[index].name;
        for (const item of drops) {
            item.classList.remove('is-drop');
            void item.getBoundingClientRect();
            item.classList.add('is-drop');
        }
    };
    show();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
    const stage = dialog.querySelector('.sg-show');
    const timer = setInterval(() => {
        if (stage.matches(':hover')) return;
        index = (index + 1) % SPORTS.length;
        show();
    }, 2800);
    return () => clearInterval(timer);
}

function readStorage(storageName, key) {
    try { return window[storageName].getItem(key); } catch { return null; }
}

function writeStorage(storageName, key, value) {
    try { window[storageName].setItem(key, value); } catch { /* Storage may be unavailable. */ }
}

function resetVisitStart() {
    try { sessionStorage.removeItem(VISIT_START_KEY); } catch { /* Storage may be unavailable. */ }
}

function hasSeen(key) {
    return Boolean(readStorage('localStorage', key) || readStorage('sessionStorage', key));
}

function remember(key) {
    writeStorage('localStorage', key, '1');
    writeStorage('sessionStorage', key, '1');
}

async function visitorOffer() {
    if (!api.session()?.access_token) return api.request('offers/welcome');
    try {
        const user = await api.request('auth/me', secured);
        if (user.role !== 'customer') return null;
        return await api.request('customer/welcome-offer', secured);
    } catch {
        return null;
    }
}

function showDialog(offer, key) {
    const dialog = buildMarkup(offer);
    const copy = dialog.querySelector('.sg-ticket-copy');
    const stopCount = countUp(dialog.querySelector('.sg-count'));
    const stopSports = play(dialog);

    copy.addEventListener('click', async () => {
        let copied = false;
        try {
            await navigator.clipboard.writeText(offer.code);
            copied = true;
        } catch {
            const field = document.createElement('textarea');
            field.value = offer.code;
            field.setAttribute('readonly', '');
            field.style.position = 'fixed';
            field.style.opacity = '0';
            dialog.append(field);
            field.select();
            try { copied = document.execCommand('copy'); } catch { copied = false; }
            field.remove();
        }
        copy.textContent = copied ? 'Đã chép ✓' : 'Nhấn Ctrl+C';
        if (!copied) {
            const range = document.createRange();
            range.selectNodeContents(dialog.querySelector('.sg-ticket-code'));
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
        }
    });

    dialog.querySelector('.sg-promo-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
        if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
        stopCount();
        stopSports();
        dialog.remove();
    }, { once: true });

    document.body.append(dialog);
    dialog.showModal();
    remember(key);
}

export function scheduleVisitorOffer() {
    const path = location.pathname.toLowerCase();
    if (path.includes('/host/') || path.includes('/admin/')) {
        resetVisitStart();
        return;
    }

    const filename = path.split('/').pop();
    const view = new URLSearchParams(location.search).get('view');
    const authViews = ['login', 'register', 'recover', 'resend', 'reset', 'verify'];
    if (filename === 'profile.html' && (!api.session() || authViews.includes(view))) {
        resetVisitStart();
        return;
    }

    let startedAt = Number(readStorage('sessionStorage', VISIT_START_KEY));
    if (!Number.isFinite(startedAt) || startedAt <= 0) {
        startedAt = Date.now();
        writeStorage('sessionStorage', VISIT_START_KEY, String(startedAt));
    }

    const remaining = Math.max(0, DWELL_MS - (Date.now() - startedAt));
    const offerRequest = visitorOffer().catch(() => null);
    const maybeShow = async () => {
        if (document.visibilityState !== 'visible') {
            document.addEventListener('visibilitychange', maybeShow, { once: true });
            return;
        }
        const offer = await offerRequest;
        if (!offer?.code || !['percentage', 'fixed_amount'].includes(offer.discountType)) return;
        const value = Number(offer.discountValue);
        if (!Number.isFinite(value) || value <= 0 || (offer.discountType === 'percentage' && value > 100)) return;
        const key = `sportgo-promo-seen:${offer.code}:${offer.expiresAt || ''}`;
        if (hasSeen(key)) return;
        await loadStyles();
        if (document.visibilityState === 'visible' && !hasSeen(key)) showDialog(offer, key);
    };
    window.setTimeout(maybeShow, remaining);
}
