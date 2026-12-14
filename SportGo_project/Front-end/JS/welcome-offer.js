import { api, secured, node, action } from './live-pages.js';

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

function buildMarkup(offer) {
    const percent = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(Number(offer.percent));
    const code = String(offer.code || '');
    const expires = new Date(offer.expiresAt);
    const expiryText = Number.isNaN(expires.getTime())
        ? ''
        : new Intl.DateTimeFormat('vi-VN', {
            dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh'
        }).format(expires);
    const terms = [
        Number(offer.minimum) > 0 ? `Áp dụng cho đơn từ ${money(offer.minimum)}` : '',
        Number(offer.maximum) > 0 ? `Mức giảm tối đa ${money(offer.maximum)}` : '',
        expiryText ? `Dùng một lần, đến ${expiryText} (giờ Việt Nam).` : 'Dùng một lần cho tài khoản đủ điều kiện.'
    ].filter(Boolean).join(' · ');

    const dialog = node('dialog', null, {
        class: 'sg-promo',
        'aria-labelledby': 'sg-promo-title'
    });
    dialog.innerHTML = `
        <button type="button" class="sg-promo-close" aria-label="Đóng">&times;</button>
        <div class="sg-promo-body">
            <div class="sg-promo-copy">
                <h2 id="sg-promo-title" lang="en">Welcome <span>to the game</span></h2>
                <p class="sg-promo-sub">Chào mừng bạn đến với SportGo</p>
                <div class="sg-ticket">
                    <div class="sg-ticket-main">
                        <span class="sg-ticket-label">VOUCHER ĐẶT SÂN</span>
                        <strong class="sg-ticket-value">GIẢM ${percent}%</strong>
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

function hasSeen(key) {
    try { return sessionStorage.getItem(key) === '1'; } catch { return false; }
}

function remember(key) {
    try { sessionStorage.setItem(key, '1'); } catch { /* Session storage may be unavailable. */ }
}

export async function showWelcomeOffer(content, user, onHome = false) {
    const offer = await api.request('customer/welcome-offer', secured);
    if (!offer || !content.isConnected || !Number.isFinite(Number(offer.percent)) || !offer.code) return;
    await loadStyles();

    const key = ['sportgo-offer', user.id, offer.code, offer.expiresAt].join(':');
    const dialog = buildMarkup(offer);
    const copy = dialog.querySelector('.sg-ticket-copy');
    copy.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(offer.code);
            copy.textContent = 'Đã chép ✓';
        } catch {
            const range = document.createRange();
            range.selectNodeContents(dialog.querySelector('.sg-ticket-code'));
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            copy.textContent = 'Nhấn Ctrl+C';
        }
    });

    dialog.querySelector('.sg-promo-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
        if (event.target === dialog) dialog.close();
    });

    let stopAnimation = () => {};
    const openDialog = () => {
        if (dialog.open) return;
        dialog.showModal();
        stopAnimation = play(dialog);
    };
    dialog.addEventListener('close', () => stopAnimation());

    if (!onHome) {
        const open = action(`Ưu đãi thành viên · ${offer.code}`, 'button');
        open.addEventListener('click', openDialog);
        content.append(open);
    }
    content.append(dialog);

    if (!hasSeen(key)) {
        openDialog();
        remember(key);
    }
}

export async function welcomeOnHome() {
    if (sessionStorage.getItem('sportgoWelcome') !== 'ready') return;
    sessionStorage.removeItem('sportgoWelcome');
    if (!api.session()) return;
    const user = await api.request('auth/me', secured);
    if (user.role === 'customer') await showWelcomeOffer(document.body, user, true);
}
