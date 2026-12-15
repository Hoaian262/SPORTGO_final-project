// Popup thông báo lỗi dùng chung: showError(error, { retry, backHref, backLabel })
// - Tự nạp CSS/error-dialog.css, không cần sửa HTML.
// - Nhận Error (có thể kèm error.message là mã như SLOT_NOT_AVAILABLE hoặc câu tiếng Việt).

const ICONS = {
    alert: '<path pathLength="1" d="M26 14v14"/><path pathLength="1" d="M26 36v.5"/>',
    clock: '<circle pathLength="1" cx="26" cy="26" r="13"/><path pathLength="1" d="M26 19v8l5 3"/>',
    wifi: '<path pathLength="1" d="M13 24a19 19 0 0 1 26 0M18 30a11 11 0 0 1 16 0"/><path pathLength="1" d="M26 37v.5"/><path pathLength="1" d="M14 14l24 24"/>'
};

// kind: tone (màu), icon, title, text mặc định
const CATALOG = [
    { match: /SLOT_NOT_AVAILABLE|SLOT_UNAVAILABLE|SLOT_NOT_FOUND|đã được đặt hoặc không còn trống|đã có lịch đặt khác/i, tone: 'warn', icon: 'clock',
      title: 'Khung giờ vừa có người đặt', text: 'Rất tiếc, khung giờ này đã được đặt hoặc không còn trống. Bạn hãy chọn một khung giờ khác nhé.', back: 'Chọn khung giờ khác' },
    { match: /SLOT_IN_THE_PAST/i, tone: 'warn', icon: 'clock',
      title: 'Khung giờ đã qua', text: 'Khung giờ này đã bắt đầu hoặc đã kết thúc. Vui lòng chọn khung giờ còn lại trong ngày.', back: 'Chọn khung giờ khác' },
    { match: /COURT_NOT_AVAILABLE|VENUE_NOT_AVAILABLE/i, tone: 'warn', icon: 'alert',
      title: 'Sân tạm thời không khả dụng', text: 'Sân này đang tạm ngừng nhận đặt. Hãy thử sân hoặc khung giờ khác.', back: 'Xem sân khác' },
    { match: /BOOKING_EXPIRED|Thời gian giữ sân đã hết/i, tone: 'warn', icon: 'clock',
      title: 'Đã hết thời gian giữ sân', text: 'Sân không còn được giữ cho bạn. Hãy chọn lại khung giờ để đặt mới.', back: 'Đặt lại' },
    { match: /PAYMENT_ALREADY_INITIATED|INVALID_BOOKING_STATUS/i, tone: 'info', icon: 'alert',
      title: 'Đơn đã ở bước thanh toán', text: 'Đơn này đã tạo giao dịch hoặc không còn chờ thanh toán. Hãy kiểm tra trong lịch sử đặt sân.', back: 'Lịch sử đặt sân', href: 'booking-history.html' },
    { match: /Failed to fetch|NetworkError|Load failed/i, tone: 'info', icon: 'wifi',
      title: 'Mất kết nối', text: 'Không kết nối được tới máy chủ. Hãy kiểm tra mạng và thử lại.' }
];
const FALLBACK = { tone: 'error', icon: 'alert', title: 'Chưa thể hoàn tất', text: 'Có lỗi xảy ra. Vui lòng thử lại sau ít phút.' };

let stylesReady;
function loadStyles() {
    stylesReady ??= new Promise(resolve => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = new URL('../CSS/error-dialog.css', import.meta.url);
        link.addEventListener('load', resolve, { once: true });
        link.addEventListener('error', resolve, { once: true });
        document.head.append(link);
    });
    return stylesReady;
}

function make(tag, className, text) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (text != null) item.textContent = text;
    return item;
}

let open;
export async function showError(error, options = {}) {
    await loadStyles();
    open?.close('replaced');
    const raw = String(error?.message ?? error ?? '');
    const kind = CATALOG.find(item => item.match.test(raw)) ?? FALLBACK;
    const known = kind !== FALLBACK;
    const title = options.title ?? kind.title;
    // Lỗi đã là câu tiếng Việt thì giữ nguyên; mã kỹ thuật thì dùng câu mặc định
    const readable = raw && !/^[A-Z_]{4,}$/.test(raw) ? raw : '';
    const text = options.text ?? (known ? kind.text : readable || kind.text);

    const opener = options.returnFocus ?? document.activeElement;
    const dialog = make('dialog', 'sg-error');
    dialog.dataset.tone = kind.tone;
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-labelledby', 'sg-error-title');
    dialog.setAttribute('aria-describedby', 'sg-error-text');

    const icon = make('div', 'sg-error-icon');
    icon.innerHTML = `<svg viewBox="0 0 52 52" aria-hidden="true">${ICONS[kind.icon]}</svg>`;
    const heading = make('h2', null, title);
    heading.id = 'sg-error-title';
    const body = make('p', null, text);
    body.id = 'sg-error-text';
    const actions = make('div', 'sg-error-actions');

    const back = options.backHref ?? kind.href;
    if (back) {
        const primary = make('a', 'sg-error-btn sg-error-btn--primary', options.backLabel ?? kind.back ?? 'Quay lại');
        primary.href = back;
        actions.append(primary);
    }
    if (options.retry) {
        const retry = make('button', 'sg-error-btn ' + (back ? 'sg-error-btn--ghost' : 'sg-error-btn--primary'), 'Thử lại');
        retry.type = 'button';
        retry.addEventListener('click', () => dialog.close('retry'));
        actions.append(retry);
    }
    const close = make('button', 'sg-error-btn ' + (actions.children.length ? 'sg-error-btn--text' : 'sg-error-btn--primary'), actions.children.length ? 'Để sau' : 'Đã hiểu');
    close.type = 'button';
    close.addEventListener('click', () => dialog.close('dismiss'));
    actions.append(close);

    const x = make('button', 'sg-error-x', '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'Đóng thông báo');
    x.addEventListener('click', () => dialog.close('dismiss'));
    dialog.append(x, icon, heading, body, actions);
    document.body.append(dialog);

    // Đóng có hiệu ứng: Esc, nút đóng, bấm ra ngoài
    const realClose = dialog.close.bind(dialog);
    let closing = false;
    dialog.close = value => {
        if (closing) return;
        closing = true;
        dialog.dataset.closing = '';
        const done = () => realClose(value);
        if (getComputedStyle(dialog).animationName === 'none') done();
        else dialog.addEventListener('animationend', done, { once: true });
    };
    dialog.addEventListener('cancel', event => { event.preventDefault(); dialog.close('dismiss'); });
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close('dismiss'); });

    return new Promise(resolve => {
        dialog.addEventListener('close', () => {
            dialog.remove();
            if (open === dialog) open = null;
            const back = () => opener?.isConnected && !opener.disabled && opener.focus?.({ preventScroll: true });
            back();
            requestAnimationFrame(back);
            resolve(dialog.returnValue);
        }, { once: true });
        open = dialog;
        dialog.showModal();
        (dialog.querySelector('.sg-error-btn--primary') ?? close).focus();
    });
}
