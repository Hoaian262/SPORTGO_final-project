import { searchRows } from './search.js';
import { confirmAction } from './ui-components.js';
import { formatShortCode } from './booking-codes.js';
import { api, currency, dateTime, secured, write, node, field, action, message, wire } from './live-pages.js';

const NAV_GROUPS = [
    {
        title: 'MENU CHÍNH',
        items: [
            { id: 'dashboard', label: 'Tổng quan', icon: 'fa-chart-pie' },
            { id: 'users', label: 'Quản lý người dùng', icon: 'fa-users' },
            { id: 'venues', label: 'Quản lý sân', icon: 'fa-building' },
            { id: 'bookings', label: 'Quản lý lịch đặt sân', icon: 'fa-clipboard-list' },
            { id: 'vouchers', label: 'Quản lý voucher', icon: 'fa-ticket' }
        ]
    },
    {
        title: 'TÀI KHOẢN',
        items: [
            { id: 'settings', label: 'Thông tin cá nhân', icon: 'fa-user-gear' }
        ]
    }
];

const ALL_TABS = NAV_GROUPS.flatMap(g => g.items);

const STATUS_MAP = {
    pending: 'Chờ duyệt',
    approved: 'Đã duyệt',
    rejected: 'Từ chối',
    draft: 'Bản nháp',
    pending_payment: 'Chờ thanh toán',
    confirmed: 'Đã xác nhận',
    completed: 'Hoàn thành',
    cancelled: 'Đã hủy',
    cancelled_refund_pending: 'Đã hủy · Chờ hoàn tiền',
    expired: 'Hết hạn',
    success: 'Thành công',
    failed: 'Thất bại',
    requires_review: 'Cần đối soát',
    refunded: 'Đã hoàn tiền',
    processing: 'Đang xử lý hoàn tiền',
    customer: 'Khách hàng',
    host: 'Chủ sân',
    admin: 'Quản trị viên'
};
const CANCEL_REQUEST_MAP = { pending: 'Đã ghi nhận · Chờ hoàn tiền', approved: 'Đã chấp nhận', rejected: 'Đã từ chối' };

const labelStatus = val => STATUS_MAP[val] || val || '—';
const REFUND_STATUS_MAP = {
    pending: 'Chờ hoàn tiền',
    processing: 'Đang xử lý hoàn tiền',
    success: 'Đã hoàn tiền',
    completed: 'Đã hoàn tiền',
    failed: 'Hoàn tiền thất bại',
    rejected: 'Từ chối hoàn tiền'
};
const labelRefundStatus = val => REFUND_STATUS_MAP[val] || labelStatus(val);

/* =====================================================
   HÀM HỖ TRỢ DỮ LIỆU, ĐỊNH DẠNG NGÀY GIỜ & RÚT GỌN MÃ
===================================================== */
const pendingAdminLists = new Map();
function fetchAllPages(basePath, maxPages = 15) {
    const key = `${basePath}|${maxPages}`;
    if (pendingAdminLists.has(key)) return pendingAdminLists.get(key);

    const task = (async () => {
        const pageSize = 30;
        const getPage = async page => {
            const sep = basePath.includes('?') ? '&' : '?';
            const result = await api.request(`${basePath}${sep}page=${page}`, secured).catch(() => []);
            return Array.isArray(result) ? result : [];
        };

        const all = await getPage(1);
        for (let firstPage = 2; all.length >= pageSize && firstPage <= maxPages; firstPage += 3) {
            const pageNumbers = [firstPage, firstPage + 1, firstPage + 2].filter(page => page <= maxPages);
            const pages = await Promise.all(pageNumbers.map(getPage));
            for (const page of pages) all.push(...page);
            if (pages.some(page => page.length < pageSize)) break;
        }
        return all;
    })();

    pendingAdminLists.set(key, task);
    return task.finally(() => {
        if (pendingAdminLists.get(key) === task) pendingAdminLists.delete(key);
    });
}

function formatRowDateTime(obj) {
    if (!obj) return '—';
    const raw = obj.createdAt || obj.created_at || obj.bookedAt || obj.booked_at || obj.startAt || obj.start_at || obj.updatedAt || obj.updated_at;
    if (!raw) return '—';
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? String(raw) : dateTime.format(d);
}

// Tạo ô mật khẩu có nút con mắt nằm gọn bên phải ô nhập
function createPasswordField(parentForm, labelText, fieldName, placeholderText) {
    const input = field(parentForm, labelText, fieldName, {
        type: 'password',
        required: '',
        minlength: 8,
        placeholder: placeholderText
    });

    const wrap = node('div', null, {
        style: 'position:relative;display:flex;align-items:center;width:100%;'
    });
    input.style.paddingRight = '38px';
    input.style.width = '100%';
    input.style.boxSizing = 'border-box';

    input.parentElement.replaceChild(wrap, input);
    wrap.append(input);

    const toggle = node('button', null, {
        type: 'button',
        'aria-label': `Hiện ${labelText.toLowerCase()}`,
        style: [
            'position:absolute',
            'right:8px',
            'top:50%',
            'transform:translateY(-50%)',
            'background:transparent',
            'border:none',
            'box-shadow:none',
            'padding:4px 6px',
            'width:auto',
            'height:auto',
            'min-width:0',
            'color:#5f6f66',
            'cursor:pointer',
            'display:inline-flex',
            'align-items:center',
            'justify-content:center',
            'line-height:1'
        ].join(';')
    });
    const icon = node('i', null, { class: 'fa-solid fa-eye-slash', 'aria-hidden': 'true' });
    toggle.append(icon);

    toggle.addEventListener('click', () => {
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        icon.className = `fa-solid ${show ? 'fa-eye' : 'fa-eye-slash'}`;
        toggle.setAttribute('aria-label', `${show ? 'Ẩn' : 'Hiện'} ${labelText.toLowerCase()}`);
    });

    wrap.append(toggle);
    return input;
}

/* =====================================================
   NHẬT KÝ THAO TÁC QUẢN TRỊ (AUDIT LOG TRONG PHIÊN)
===================================================== */
const AUDIT_KEY = 'sg_admin_audit_logs';

function logAdminAction(actionText, targetText) {
    try {
        const logs = JSON.parse(sessionStorage.getItem(AUDIT_KEY) || '[]');
        logs.unshift({
            action: actionText,
            target: targetText,
            time: new Intl.DateTimeFormat('vi-VN', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                day: '2-digit',
                month: '2-digit'
            }).format(new Date())
        });
        sessionStorage.setItem(AUDIT_KEY, JSON.stringify(logs.slice(0, 15)));
    } catch { }
}

function getAdminLogs() {
    try {
        return JSON.parse(sessionStorage.getItem(AUDIT_KEY) || '[]');
    } catch {
        return [];
    }
}

/* =====================================================
   QUẢN LÝ TRẠNG THÁI ĐÃ ĐỌC THÔNG BÁO ADMIN
===================================================== */
const ADMIN_READ_NOTIF_KEY = 'sg_admin_read_notifs';

function getReadNotifIds() {
    try {
        return new Set(JSON.parse(localStorage.getItem(ADMIN_READ_NOTIF_KEY) || '[]'));
    } catch {
        return new Set();
    }
}

function markNotifRead(ids) {
    const current = getReadNotifIds();
    ids.forEach(id => current.add(id));
    localStorage.setItem(ADMIN_READ_NOTIF_KEY, JSON.stringify([...current]));
}

async function fetchAdminNotifications() {
    const [venues, payments, vouchers] = await Promise.all([
        fetchAllPages('admin/venues?pendingOnly=false'),
        fetchAllPages('admin/records/payments'),
        fetchAllPages('admin/vouchers')
    ]);

    const notifications = [];

    for (const v of venues.filter(x => x.status === 'pending')) {
        notifications.push({
            id: `venue-pending-${v.id}`,
            category: 'venue',
            icon: 'fa-building-circle-check',
            tone: 'amber',
            title: 'Hồ sơ địa điểm mới chờ duyệt',
            desc: `Cơ sở "${v.name}" (${v.address || 'Chưa cập nhật địa chỉ'}) đang chờ phê duyệt lên sàn.`,
            time: v.createdAt ? dateTime.format(new Date(v.createdAt)) : 'Cần xử lý ngay',
            ctaText: 'Kiểm duyệt ngay →',
            onAction: () => {
                sessionStorage.setItem('sg_admin_open_venue_id', String(v.id));
                location.hash = '#venues';
            }
        });
    }

    for (const p of payments.filter(x => x.status === 'requires_review')) {
        notifications.push({
            id: `pay-review-${p.id || p.reference}`,
            category: 'payment',
            icon: 'fa-scale-balanced',
            tone: 'danger',
            title: 'Giao dịch thanh toán cần đối soát',
            desc: `Mã giao dịch ${formatShortCode(p.reference, 'GD-')} (Đơn ${formatShortCode(p.bookingCode || p.booking, 'SG-')}) trị giá ${currency.format(p.amount || 0)} ở trạng thái cần rà soát.`,
            time: p.paidAt ? dateTime.format(new Date(p.paidAt)) : 'Chờ đối soát',
            ctaText: 'Mở bảng đối soát →',
            onAction: () => {
                sessionStorage.setItem('sg_admin_bookings_tab', 'payments');
                sessionStorage.setItem('sg_admin_payment_filter', 'requires_review');
                location.hash = '#bookings';
            }
        });
    }

    const now = Date.now();
    for (const vc of vouchers.filter(x => x.active)) {
        const end = vc.expiresAt ? new Date(vc.expiresAt).getTime() : Infinity;
        const used = Number(vc.usedCount || 0);
        const limit = vc.usageLimit ? Number(vc.usageLimit) : null;
        const nearExpire = end > now && (end - now) <= 48 * 3600 * 1000;
        const nearFull = limit && (used / limit) >= 0.85 && used < limit;

        if (nearExpire || nearFull) {
            notifications.push({
                id: `voucher-warn-${vc.id}`,
                category: 'voucher',
                icon: 'fa-ticket',
                tone: 'green',
                title: nearFull ? 'Voucher sắp đạt giới hạn lượt dùng' : 'Voucher sắp hết hạn hiệu lực',
                desc: `Mã ${vc.code} (${vc.venue ? `Sân: ${vc.venue}` : 'Toàn hệ thống'}) đã dùng ${used}${limit ? '/' + limit : ''} lượt.`,
                time: vc.expiresAt ? `Hết hạn: ${dateTime.format(new Date(vc.expiresAt))}` : 'Đang hoạt động',
                ctaText: 'Quản lý Voucher →',
                onAction: () => {
                    location.hash = '#vouchers';
                }
            });
        }
    }

    return notifications;
}

async function refreshAdminBellDot(bellDot) {
    if (!bellDot) return;
    try {
        const notifications = await fetchAdminNotifications();
        const readSet = getReadNotifIds();
        const unreadCount = notifications.filter(n => !readSet.has(n.id)).length;
        bellDot.hidden = unreadCount === 0;
    } catch { }
}

/* =====================================================
   XUẤT FILE CSV CHUẨN TIẾNG VIỆT (BOM UTF-8 CHO EXCEL)
===================================================== */
function exportToCsv(filename, headers, rows) {
    const escapeCell = val => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csvLines = [
        headers.map(escapeCell).join(','),
        ...rows.map(row => row.map(escapeCell).join(','))
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

function exportToExcel(filename, headers, rows) {
    const escapeXml = value => String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
    const cell = value => {
        const isNumber = typeof value === 'number' && Number.isFinite(value);
        return `<Cell><Data ss:Type="${isNumber ? 'Number' : 'String'}">${escapeXml(value)}</Data></Cell>`;
    };
    const row = values => `<Row>${values.map(cell).join('')}</Row>`;
    const xml = `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
    xmlns:o="urn:schemas-microsoft-com:office:office"
    xmlns:x="urn:schemas-microsoft-com:office:excel"
    xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
    <Worksheet ss:Name="SportGo"><Table>${row(headers)}${rows.map(row).join('')}</Table></Worksheet>
</Workbook>`;
    const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

function exportData(format, baseFilename, headers, rows) {
    if (format === 'excel') {
        exportToExcel(`${baseFilename}.xls`, headers, rows);
    } else {
        exportToCsv(`${baseFilename}.csv`, headers, rows);
    }
}

function createExportMenu(onExport) {
    const wrapper = node('div', null, { class: 'sg-export-menu' });
    const button = action('Xuất', 'button');
    button.className = 'sg-button-secondary';
    button.setAttribute('aria-haspopup', 'menu');
    button.setAttribute('aria-expanded', 'false');
    const menu = node('div', null, { class: 'sg-export-menu-list', role: 'menu', hidden: '' });

    for (const [label, format] of [['Xuất file CSV', 'csv'], ['Xuất file Excel', 'excel']]) {
        const option = action(label, 'button');
        option.className = 'sg-export-menu-item';
        option.setAttribute('role', 'menuitem');
        option.addEventListener('click', () => {
            menu.hidden = true;
            button.setAttribute('aria-expanded', 'false');
            onExport(format);
        });
        menu.append(option);
    }

    button.addEventListener('click', event => {
        event.stopPropagation();
        menu.hidden = !menu.hidden;
        button.setAttribute('aria-expanded', String(!menu.hidden));
    });
    document.addEventListener('click', event => {
        if (!wrapper.contains(event.target)) {
            menu.hidden = true;
            button.setAttribute('aria-expanded', 'false');
        }
    });
    wrapper.append(button, menu);
    return wrapper;
}

async function logoutAdmin() {
    if (!window.confirm('Bạn có chắc chắn muốn đăng xuất không?')) return;
    try { await write('auth/logout', 'POST'); } catch { }
    api.save(null);
    location.replace('../profile.html?view=login');
}

function extractDistrict(address = '') {
    const match = String(address).match(/(Quận\s*\d+|Quận\s*[^,]+|Huyện\s*[^,]+|TP\.\s*Thủ Đức|Thủ Đức)/i);
    return match ? match[0].trim() : 'Khu vực khác';
}

function renderPager(container, page, itemCount, onPageChange) {
    if (page <= 1 && itemCount < 30) return;
    const bar = node('div', null, { class: 'sg-live-form' });
    if (page > 1) {
        const prev = action('← Trang trước', 'button');
        prev.className = 'sg-button-secondary';
        prev.addEventListener('click', () => onPageChange(page - 1));
        bar.append(prev);
    }
    bar.append(node('span', `Trang ${page}`, { style: 'font-size:13px;font-weight:700;padding:0 6px;' }));
    if (itemCount >= 30) {
        const next = action('Trang sau →', 'button');
        next.className = 'sg-button-secondary';
        next.addEventListener('click', () => onPageChange(page + 1));
        bar.append(next);
    }
    container.append(bar);
}

function openQuickModal(title, renderBodyFn) {
    const dialog = node('dialog', null, { class: 'sg-booking-dialog' });
    const head = node('div', null, { class: 'sg-booking-dialog-header' });
    const closeBtn = action('Đóng', 'button');
    closeBtn.className = 'sg-button-secondary';
    closeBtn.addEventListener('click', () => dialog.close());
    head.append(node('h2', title), closeBtn);
    const body = node('div', null, { class: 'sg-booking-dialog-body' });
    dialog.append(head, body);
    document.body.append(dialog);
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    dialog.showModal();
    renderBodyFn(body, () => dialog.close());
}

/* =====================================================
   DỰNG KHUNG SIDEBAR XANH & TOPBAR TRẮNG
===================================================== */
function buildHostLikeShell(user) {
    const shell = node('div', null, { class: 'sg-admin-shell' });

    const backdrop = node('div', null, { class: 'sg-mobile-backdrop' });
    backdrop.addEventListener('click', () => shell.classList.remove('is-mobile-open'));

    const sidebar = node('aside', null, { class: 'sg-admin-sidebar' });
    const sideHeader = node('div', null, { class: 'sg-sidebar-header' });
    const brand = node('a', null, { href: '#dashboard', class: 'sg-sidebar-brand', title: 'Về trang Tổng quan Admin' });
    brand.append(node('img', null, { src: '../images/logo-light.png', alt: 'SportGo' }));
    brand.addEventListener('click', () => {
        shell.classList.remove('is-mobile-open');
    });

    const toggleBtn = node('button', null, { type: 'button', class: 'sg-sidebar-toggle', 'aria-label': 'Đóng/Mở menu' });
    toggleBtn.append(node('i', null, { class: 'fa-solid fa-bars' }));
    toggleBtn.addEventListener('click', () => {
        if (window.innerWidth <= 900) {
            shell.classList.toggle('is-mobile-open');
        } else {
            shell.classList.toggle('is-collapsed');
        }
    });
    sideHeader.append(brand, toggleBtn);

    const nav = node('nav', null, { class: 'sg-sidebar-nav', 'aria-label': 'Điều hướng quản trị' });
    for (const group of NAV_GROUPS) {
        nav.append(node('span', group.title, { class: 'sg-nav-group-title' }));
        for (const item of group.items) {
            const link = node('a', null, {
                href: '#' + item.id,
                class: 'sg-nav-item',
                'data-tab': item.id,
                'data-label': item.label
            });
            link.append(node('i', null, { class: 'fa-solid ' + item.icon }), node('span', item.label));
            link.addEventListener('click', () => {
                shell.classList.remove('is-mobile-open');
            });
            nav.append(link);
        }
    }

    const support = node('div', null, {
        class: 'sg-sidebar-support',
        role: 'button',
        tabindex: '0',
        title: 'Xem thông tin hỗ trợ SportGo',
        style: 'cursor:pointer;'
    });
    const supIcon = node('div', null, { class: 'sg-support-icon' });
    supIcon.append(node('i', null, { class: 'fa-solid fa-headset' }));
    const supText = node('div');
    supText.append(node('strong', 'Cần hỗ trợ?'), node('span', 'Liên hệ SportGo'));
    support.append(supIcon, supText);

    const openSupportModal = () => {
        shell.classList.remove('is-mobile-open');
        openQuickModal('Hỗ trợ & Vận hành SportGo', body => {
            const grid = node('dl', null, { class: 'sg-booking-detail-grid' });
            for (const [k, v] of [
                ['Kênh hỗ trợ kỹ thuật', 'support@sportgo.vn'],
                ['Hotline vận hành', '1900 xxxx (08:00 – 22:00)'],
                ['Môi trường hệ thống', 'SportGo Admin Portal (MVP)'],
                ['Lưu ý kiểm duyệt', 'Kiểm tra kỹ địa chỉ, khung giờ và lý do từ chối trước khi gửi']
            ]) {
                grid.append(node('dt', k), node('dd', v));
            }

            const quickActions = node('div', null, { class: 'sg-live-form', style: 'margin-top:16px;' });
            const toNotifBtn = action('Xem trung tâm cảnh báo', 'button');
            toNotifBtn.addEventListener('click', () => {
                document.querySelector('.sg-booking-dialog')?.close();
                location.hash = '#notifications';
            });

            const toSettingsBtn = action('Cài đặt tài khoản', 'button');
            toSettingsBtn.className = 'sg-button-secondary';
            toSettingsBtn.addEventListener('click', () => {
                document.querySelector('.sg-booking-dialog')?.close();
                location.hash = '#settings';
            });

            quickActions.append(toNotifBtn, toSettingsBtn);
            body.append(grid, quickActions);
        });
    };

    support.addEventListener('click', openSupportModal);
    support.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') openSupportModal();
    });
    sidebar.append(sideHeader, nav, support);

    const workspace = node('div', null, { class: 'sg-admin-workspace' });
    const topbar = node('header', null, { class: 'sg-admin-topbar' });

    const leftTop = node('div', null, { style: 'display:flex;align-items:center;gap:8px;' });
    const mobileMenuBtn = node('button', null, {
        type: 'button',
        class: 'sg-mobile-menu-btn',
        'aria-label': 'Mở menu điều hướng'
    });
    mobileMenuBtn.append(node('i', null, { class: 'fa-solid fa-bars' }));
    mobileMenuBtn.addEventListener('click', e => {
        e.stopPropagation();
        shell.classList.toggle('is-mobile-open');
    });

    const crumb = node('div', null, { class: 'sg-topbar-breadcrumb' });
    const currentTabLabel = node('strong', 'Tổng quan');
    crumb.append(node('span', 'Admin'), node('i', null, { class: 'fa-solid fa-chevron-right' }), currentTabLabel);
    leftTop.append(mobileMenuBtn, crumb);

    const topRight = node('div', null, { class: 'sg-topbar-right' });
    const bell = node('a', null, { href: '#notifications', class: 'sg-topbar-bell', title: 'Trung tâm cảnh báo Admin' });
    const bellDot = node('span', null, { class: 'sg-bell-dot', hidden: '' });
    bell.append(node('i', null, { class: 'fa-regular fa-bell' }), bellDot);

    const userMenu = node('div', null, { class: 'sg-topbar-user' });
    const trigger = node('div', null, {
        class: 'sg-topbar-user-trigger',
        tabindex: '0',
        role: 'button',
        'aria-haspopup': 'true'
    });

    const displayName = user.fullName || user.FullName || 'SportGo Administrator';
    const initials = displayName.trim().slice(0, 2).toUpperCase();
    const avatar = node('span', initials, { class: 'sg-user-avatar' });
    const userMeta = node('span', null, { class: 'sg-user-meta' });
    userMeta.append(node('strong', displayName), node('small', 'Quản trị viên'));
    trigger.append(avatar, userMeta, node('i', null, { class: 'fa-solid fa-chevron-down sg-chevron-icon' }));

    const dropdown = node('div', null, { class: 'sg-user-dropdown' });
    const profileLink = node('a', null, { href: '#settings' });
    profileLink.append(node('i', null, { class: 'fa-regular fa-id-card' }), node('span', 'Thông tin cá nhân'));

    const changePassLink = node('a', null, { href: '#settings' });
    changePassLink.append(node('i', null, { class: 'fa-solid fa-key' }), node('span', 'Đổi mật khẩu'));
    changePassLink.addEventListener('click', () => {
        sessionStorage.setItem('sg_admin_focus_password', '1');
    });

    const homeLink = node('a', null, { href: '../index.html' });
    homeLink.append(node('i', null, { class: 'fa-solid fa-house' }), node('span', 'Về trang chủ SportGo'));

    const logoutBtn = node('button', null, { type: 'button', class: 'is-logout' });
    logoutBtn.append(node('i', null, { class: 'fa-solid fa-right-from-bracket' }), node('span', 'Đăng xuất'));
    logoutBtn.addEventListener('click', logoutAdmin);

    dropdown.append(
        profileLink,
        changePassLink,
        homeLink,
        node('div', null, { class: 'sg-dropdown-divider' }),
        logoutBtn
    );

    userMenu.append(trigger, dropdown);
    topRight.append(bell, userMenu);
    topbar.append(leftTop, topRight);

    const main = document.querySelector('main') || node('main');
    main.className = 'sg-admin-main';
    workspace.append(topbar, main);
    shell.append(backdrop, sidebar, workspace);

    document.querySelector('body > header')?.remove();
    document.body.prepend(shell);
    document.addEventListener('click', e => {
        if (window.innerWidth > 900) return;
        if (!shell.classList.contains('is-mobile-open')) return;
        if (!sidebar.contains(e.target) && !mobileMenuBtn.contains(e.target)) {
            shell.classList.remove('is-mobile-open');
        }
    });
    return { nav, main, currentTabLabel, bellDot };
}

/* =====================================================
   TAB THÔNG BÁO
===================================================== */
async function renderNotifications(container, bellDot) {
    const CATEGORY_LABEL = { venue: 'Duyệt sân', payment: 'Đối soát tiền', voucher: 'Khuyến mãi' };

    const header = node('div', null, { class: 'sg-host-style-header' });
    const titleBox = node('div');
    const subtitle = node('p', 'Các việc cần quản trị viên xử lý: duyệt địa điểm, đối soát giao dịch, theo dõi voucher.');
    titleBox.append(
        node('p', 'TRUNG TÂM CẢNH BÁO QUẢN TRỊ', { class: 'sg-eyebrow' }),
        node('h1', 'Thông báo quản trị'),
        subtitle
    );

    const markAllBtn = node('button', null, { type: 'button', class: 'sg-button-secondary sg-notif-markall' });
    markAllBtn.append(node('i', null, { class: 'fa-solid fa-check-double', 'aria-hidden': 'true' }), document.createTextNode(' Đánh dấu tất cả đã đọc'));
    header.append(titleBox, markAllBtn);
    container.append(header);

    const workspace = node('section', null, { class: 'sg-notif-panel' });
    workspace.append(message('Đang đồng bộ cảnh báo quản trị từ hệ thống SportGo...'));
    container.append(workspace);

    const notifications = await fetchAdminNotifications();
    if (bellDot) bellDot.hidden = notifications.every(n => getReadNotifIds().has(n.id));

    let activeFilter = 'all';
    let unreadOnly = false;

    const toolbar = node('div', null, { class: 'sg-notif-toolbar' });
    const filterBar = node('div', null, { class: 'sg-notif-tabs', role: 'tablist', 'aria-label': 'Lọc thông báo' });
    const unreadToggle = node('button', null, { type: 'button', class: 'sg-notif-toggle', 'aria-pressed': 'false' });
    toolbar.append(filterBar, unreadToggle);

    const listWrap = node('div', null, { class: 'sg-notif-list', 'aria-live': 'polite' });
    workspace.replaceChildren(toolbar, listWrap);

    function drawTabs() {
        const read = getReadNotifIds();
        const defs = [['all', 'Tất cả'], ['venue', CATEGORY_LABEL.venue], ['payment', CATEGORY_LABEL.payment], ['voucher', CATEGORY_LABEL.voucher]];
        filterBar.replaceChildren();
        for (const [key, label] of defs) {
            const items = key === 'all' ? notifications : notifications.filter(n => n.category === key);
            const unread = items.filter(n => !read.has(n.id)).length;
            const tab = node('button', null, {
                type: 'button', role: 'tab', class: 'sg-notif-tab' + (key === activeFilter ? ' is-active' : ''),
                'aria-selected': String(key === activeFilter)
            });
            tab.append(document.createTextNode(label), node('span', String(items.length), { class: 'sg-notif-count' }));
            if (unread) tab.append(node('span', null, { class: 'sg-notif-dot', title: `${unread} chưa đọc` }));
            tab.addEventListener('click', () => { activeFilter = key; drawAll(); });
            filterBar.append(tab);
        }
        const totalUnread = notifications.filter(n => !read.has(n.id)).length;
        unreadToggle.replaceChildren(document.createTextNode(`Chỉ chưa đọc (${totalUnread})`));
        unreadToggle.classList.toggle('is-on', unreadOnly);
        unreadToggle.setAttribute('aria-pressed', String(unreadOnly));
        markAllBtn.disabled = totalUnread === 0;
    }

    function emptyState() {
        const box = node('div', null, { class: 'sg-notif-empty' });
        const ic = node('div', null, { class: 'sg-notif-empty-icon' });
        ic.append(node('i', null, { class: 'fa-solid fa-bell-slash', 'aria-hidden': 'true' }));
        box.append(ic,
            node('strong', unreadOnly ? 'Bạn đã đọc hết thông báo' : 'Chưa có cảnh báo nào'),
            node('p', unreadOnly ? 'Không còn thông báo chưa đọc trong mục này.' : 'Khi có hồ sơ cần duyệt hoặc giao dịch cần đối soát, chúng sẽ hiện ở đây.'));
        return box;
    }

    function drawList() {
        const read = getReadNotifIds();
        let filtered = activeFilter === 'all' ? notifications : notifications.filter(n => n.category === activeFilter);
        if (unreadOnly) filtered = filtered.filter(n => !read.has(n.id));

        listWrap.replaceChildren();
        if (!filtered.length) { listWrap.append(emptyState()); return; }

        for (const item of filtered) {
            const isUnread = !read.has(item.id);
            const card = node('article', null, {
                class: `sg-notif-card tone-${item.tone}${isUnread ? ' is-unread' : ''}`,
                role: 'button', tabindex: '0'
            });

            const iconBox = node('div', null, { class: `sg-notif-icon tone-${item.tone}` });
            iconBox.append(node('i', null, { class: `fa-solid ${item.icon}`, 'aria-hidden': 'true' }));

            const body = node('div', null, { class: 'sg-notif-body' });
            const titleRow = node('div', null, { class: 'sg-notif-title-row' });
            titleRow.append(node('strong', item.title));
            if (isUnread) titleRow.append(node('span', 'Mới', { class: 'sg-notif-badge' }));
            const meta = node('div', null, { class: 'sg-notif-meta' });
            meta.append(
                node('span', CATEGORY_LABEL[item.category] || 'Hệ thống', { class: `sg-notif-tag tone-${item.tone}` }),
                node('time', item.time)
            );
            body.append(titleRow, node('p', item.desc), meta);

            const cta = node('span', item.ctaText.replace(/\s*→\s*$/, ''), { class: 'sg-notif-cta' });
            cta.append(node('i', null, { class: 'fa-solid fa-arrow-right', 'aria-hidden': 'true' }));

            card.append(iconBox, body, cta);
            const open = () => { markNotifRead([item.id]); drawTabs(); if (bellDot) bellDot.hidden = notifications.every(n => getReadNotifIds().has(n.id)); item.onAction(); };
            card.addEventListener('click', open);
            card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
            listWrap.append(card);
        }
    }

    function drawAll() { drawTabs(); drawList(); }

    unreadToggle.addEventListener('click', () => { unreadOnly = !unreadOnly; drawAll(); });
    markAllBtn.addEventListener('click', () => {
        markNotifRead(notifications.map(n => n.id));
        if (bellDot) bellDot.hidden = true;
        drawAll();
    });

    drawAll();
}

/* =====================================================
   TAB 1: TỔNG QUAN
===================================================== */
async function renderDashboard(container, user, bellDot) {
    const header = node('div', null, { class: 'sg-host-style-header' });
    const titleBox = node('div');
    titleBox.append(
        node('p', 'QUẢN TRỊ HỆ THỐNG', { class: 'sg-eyebrow' }),
        node('h1', 'Tổng quan hoạt động')
    );

    const btnGroup = node('div', null, { style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;' });
    const exportRevenue = createExportMenu(format => {
        exportData(format, `SportGo_DoanhThu_${new Date().toISOString().slice(0, 10)}`,
            ['Tháng', 'Số giao dịch thành công', 'Tổng doanh thu (VNĐ)', 'Trung bình mỗi đơn (VNĐ)'],
            revenueRows.map(r => [r.month, r.transactions || 0, r.revenue || 0,
                r.transactions ? Math.round((r.revenue || 0) / r.transactions) : 0]));
        logAdminAction(`Xuất báo cáo ${format === 'excel' ? 'Excel' : 'CSV'}`, 'Doanh thu 6 tháng');
    });
    const printBtn = action('In báo cáo', 'button');
    printBtn.className = 'sg-button-secondary';
    printBtn.addEventListener('click', () => window.print());
    const quickBtn = action('+ Duyệt địa điểm mới', 'button');
    quickBtn.addEventListener('click', () => { location.hash = '#venues'; });
    btnGroup.append(exportRevenue, printBtn, quickBtn);

    header.append(titleBox, btnGroup);
    container.append(header);

    const loading = message('Đang tổng hợp số liệu toàn hệ thống...');
    container.append(loading);

    const bellRefresh = refreshAdminBellDot(bellDot);
    const [totals, revenueRows, allVenues, allCourts] = await Promise.all([
        api.request('admin/dashboard', secured),
        api.request('admin/revenue', secured),
        fetchAllPages('admin/venues?pendingOnly=false'),
        fetchAllPages('admin/records/courts')
    ]);
    loading.remove();

    const submittedVenues = allVenues.filter(v => v.status !== 'draft');
    const pendingList = submittedVenues.filter(v => v.status === 'pending');
    const approvedCount = submittedVenues.filter(v => v.status === 'approved').length;

    await bellRefresh;

    const kpiGrid = node('div', null, { class: 'sg-host-kpi-grid' });
    const cards = [
        {
            icon: 'fa-building',
            color: 'green',
            tag: 'TỔNG ĐỊA ĐIỂM',
            value: submittedVenues.length,
            sub: `${approvedCount} đã duyệt · ${pendingList.length} chờ duyệt`,
            cta: 'Xem danh sách địa điểm →',
            onClick: () => { location.hash = '#venues'; }
        },
        {
            icon: 'fa-circle-check',
            color: 'lime',
            tag: 'TỔNG SỐ SÂN',
            value: allCourts.length || (totals.courts ?? 0),
            sub: 'Sân thể thao con toàn hệ thống',
            cta: 'Xem phân bổ sân con →',
            onClick: () => {
                sessionStorage.setItem('sg_admin_venues_mode', 'courts');
                location.hash = '#venues';
            }
        },
        {
            icon: 'fa-calendar-check',
            color: 'blue',
            tag: 'TỔNG LƯỢT ĐẶT',
            value: totals.bookings ?? 0,
            sub: 'Đơn đặt sân phát sinh toàn sàn',
            cta: 'Mở danh sách đơn đặt →',
            onClick: () => { location.hash = '#bookings'; }
        },
        {
            icon: 'fa-coins',
            color: 'amber',
            tag: 'DOANH THU',
            value: currency.format(totals.successfulPayments ?? 0),
            sub: 'Tổng giao dịch thanh toán thành công',
            cta: 'Xem đối chiếu doanh thu →',
            onClick: () => openQuickModal('Chi tiết doanh thu 6 tháng gần nhất', body => {
                if (!revenueRows.length) {
                    body.append(node('p', 'Chưa có dữ liệu doanh thu.', { class: 'sg-state' }));
                    return;
                }
                const scroll = node('div', null, { class: 'sg-table-scroll' });
                const table = node('table', null, { class: 'sg-table' });
                const head = table.createTHead().insertRow();
                for (const h of ['Tháng', 'Số giao dịch', 'Doanh thu', 'Trung bình / đơn']) {
                    head.append(node('th', h, { scope: 'col' }));
                }
                const tbody = table.createTBody();
                for (const r of revenueRows) {
                    const avg = r.transactions ? Math.round((r.revenue || 0) / r.transactions) : 0;
                    const tr = tbody.insertRow();
                    tr.append(
                        node('td', r.month),
                        node('td', `${r.transactions || 0} đơn`),
                        node('td', currency.format(r.revenue || 0)),
                        node('td', currency.format(avg))
                    );
                }
                scroll.append(table);
                body.append(scroll);
            })
        }
    ];

    for (const c of cards) {
        const card = node('article', null, { class: 'sg-host-kpi-card is-clickable', tabindex: '0', role: 'button' });
        const top = node('div', null, { class: 'sg-host-kpi-top' });
        const iconWrap = node('span', null, { class: 'sg-kpi-icon ' + c.color });
        iconWrap.append(node('i', null, { class: 'fa-solid ' + c.icon }));
        top.append(iconWrap, node('span', c.tag, { class: 'sg-kpi-tag' }));
        const footer = node('div', null, { class: 'sg-kpi-footer' });
        footer.append(node('span', c.cta), node('i', null, { class: 'fa-solid fa-arrow-up-right-from-square' }));
        card.append(top, node('strong', String(c.value)), node('small', c.sub), footer);
        card.addEventListener('click', c.onClick);
        card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') c.onClick(); });
        kpiGrid.append(card);
    }
    container.append(kpiGrid);

    const split = node('div', null, { class: 'sg-dashboard-split' });
    const revCard = node('section', null, { class: 'sg-card' });
    revCard.append(node('h2', 'Biểu đồ doanh thu 6 tháng'));

    if (!revenueRows.length) {
        revCard.append(node('p', 'Chưa có dữ liệu giao dịch thành công.', { class: 'sg-state' }));
    } else {
        const cols = node('div', null, { class: 'sg-revenue-columns' });
        const maxRev = Math.max(1, ...revenueRows.map(r => r.revenue || 0));
        for (const r of revenueRows) {
            const col = node('div', null, { class: 'sg-revenue-column is-clickable', title: `Bấm xem chi tiết tháng ${r.month}` });
            const pct = Math.max(5, Math.round(((r.revenue || 0) / maxRev) * 100));
            const track = node('div', null, { class: 'sg-revenue-track' });
            track.append(node('div', null, { class: 'sg-revenue-bar', style: `height:${pct}%` }));
            col.append(
                node('span', currency.format(r.revenue || 0), { class: 'sg-revenue-amount' }),
                track,
                node('strong', r.month),
                node('small', (r.transactions || 0) + ' đơn')
            );
            col.addEventListener('click', () => openQuickModal(`Chi tiết doanh thu tháng ${r.month}`, body => {
                const avg = r.transactions ? Math.round((r.revenue || 0) / r.transactions) : 0;
                const grid = node('dl', null, { class: 'sg-booking-detail-grid' });
                for (const [k, v] of [
                    ['Kỳ thống kê', r.month],
                    ['Tổng giao dịch thành công', `${r.transactions || 0} giao dịch`],
                    ['Tổng doanh thu ghi nhận', currency.format(r.revenue || 0)],
                    ['Giá trị trung bình / đơn', currency.format(avg)]
                ]) {
                    grid.append(node('dt', k), node('dd', v));
                }
                const goBookings = action('Xem toàn bộ lịch sử thanh toán →', 'button');
                goBookings.style.marginTop = '16px';
                goBookings.addEventListener('click', () => {
                    document.querySelector('.sg-booking-dialog')?.close();
                    location.hash = '#bookings';
                });
                body.append(grid, goBookings);
            }));
            cols.append(col);
        }
        revCard.append(cols);
    }

    const sportCard = node('section', null, { class: 'sg-card' });
    sportCard.append(node('h2', 'Phân bổ sân theo môn thể thao'));

    if (!allCourts.length) {
        sportCard.append(node('p', 'Chưa có dữ liệu sân con.', { class: 'sg-state' }));
    } else {
        const countsBySport = {};
        for (const c of allCourts) {
            const sp = c.sport || 'Khác';
            countsBySport[sp] = (countsBySport[sp] || 0) + 1;
        }
        const sortedSports = Object.entries(countsBySport).sort((a, b) => b[1] - a[1]);
        const shareList = node('div', null, { class: 'sg-sport-share-list' });
        for (const [sportName, count] of sortedSports) {
            const pct = Math.round((count / allCourts.length) * 100);
            const row = node('div', null, { class: 'sg-sport-share-row', title: `Lọc các sân môn ${sportName}` });
            const lbl = node('div', null, { class: 'sg-sport-share-label' });
            lbl.append(node('strong', sportName), node('span', `${count} sân (${pct}%)`));
            const track = node('div', null, { class: 'sg-sport-share-track' });
            track.append(node('span', null, { class: 'sg-sport-share-bar', style: `width:${pct}%` }));
            row.append(lbl, track);
            row.addEventListener('click', () => {
                sessionStorage.setItem('sg_admin_filter_sport', sportName);
                location.hash = '#venues';
            });
            shareList.append(row);
        }
        sportCard.append(shareList);
    }
    split.append(revCard, sportCard);
    container.append(split);

    const bottomSplit = node('div', null, { class: 'sg-dashboard-split', style: 'margin-top:18px;' });
    const pendingCard = node('section', null, { class: 'sg-card' });
    pendingCard.append(node('h2', `Địa điểm đang chờ phê duyệt (${pendingList.length})`));

    if (!pendingList.length) {
        pendingCard.append(node('p', 'Tất cả địa điểm trên hệ thống đã được kiểm duyệt.', { class: 'sg-state' }));
    } else {
        const list = node('div', null, { class: 'sg-attention-list' });
        for (const v of pendingList.slice(0, 6)) {
            const item = node('div', null, { class: 'sg-attention-item' });
            const info = node('div');
            info.append(
                node('strong', v.name),
                node('span', `${v.address || 'Chưa cập nhật địa chỉ'} · Slug: ${v.slug || '—'}`)
            );
            const btn = action('Xem & Duyệt', 'button');
            btn.addEventListener('click', () => openQuickModal(`Kiểm duyệt địa điểm: ${v.name}`, (body, close) => {
                const grid = node('dl', null, { class: 'sg-booking-detail-grid' });
                for (const [k, val] of [
                    ['Tên cơ sở', v.name],
                    ['Mã đường dẫn', v.slug || '—'],
                    ['Địa chỉ', v.address || '—'],
                    ['Trạng thái hiện tại', labelStatus(v.status)]
                ]) {
                    grid.append(node('dt', k), node('dd', val));
                }
                const form = node('form', null, { class: 'sg-live-form', style: 'margin-top:16px;' });
                const notice = message('');
                field(form, 'Ghi chú / Lý do từ chối (nếu từ chối)', 'reason', { maxlength: 500, placeholder: 'Nhập lý do để chủ sân chỉnh sửa...' });
                const okBtn = action('Phê duyệt lên sàn');
                okBtn.value = 'approve';
                const noBtn = action('Từ chối');
                noBtn.value = 'reject';
                noBtn.className = 'sg-button-danger';
                form.append(okBtn, noBtn);
                wire(form, notice, async (values, submitter) => {
                    const approve = submitter?.value === 'approve';
                    await write(`admin/venues/${v.id}/review`, 'POST', { approve, reason: values.get('reason') });
                    logAdminAction(approve ? 'Phê duyệt địa điểm' : 'Từ chối địa điểm', v.name);
                    close();
                    container.replaceChildren();
                    await renderDashboard(container, user, bellDot);
                });
                body.append(grid, form, notice);
            }));
            item.append(info, btn);
            list.append(item);
        }
        pendingCard.append(list);
    }

    const auditCard = node('section', null, { class: 'sg-card' });
    auditCard.append(node('h2', 'Nhật ký thao tác quản trị gần đây'));
    const logs = getAdminLogs();
    if (!logs.length) {
        auditCard.append(node('p', 'Chưa ghi nhận thao tác quản trị nào trong phiên làm việc này.', { class: 'sg-state' }));
    } else {
        const list = node('div', null, { class: 'sg-audit-list' });
        for (const item of logs.slice(0, 8)) {
            const row = node('div', null, { class: 'sg-audit-item' });
            const left = node('span');
            left.append(node('strong', item.action + ': '), document.createTextNode(item.target));
            row.append(left, node('time', item.time));
            list.append(row);
        }
        auditCard.append(list);
    }

    bottomSplit.append(pendingCard, auditCard);
    container.append(bottomSplit);
}

/* =====================================================
   TAB 2: QUẢN LÝ NGƯỜI DÙNG
===================================================== */
async function renderUsers(container) {
    const header = node('div', null, { class: 'sg-host-style-header' });
    const titleBox = node('div');
    titleBox.append(
        node('p', 'HỆ THỐNG TÀI KHOẢN', { class: 'sg-eyebrow' }),
        node('h1', 'Quản lý người dùng (User & Host)')
    );
    header.append(titleBox);
    container.append(header);

    const notice = message('');
    notice.className = 'sg-portal-notice';
    container.append(notice);

    const filterBox = node('div', null, {
        style: 'display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;background:#fff;border:1px solid #e2e8e4;border-radius:12px;padding:12px 14px;margin-bottom:14px;'
    });
    const searchInput = field(filterBox, 'Tìm tên người dùng', 'q', { type: 'search', placeholder: 'Nhập tên hiển thị...' });
    const roleSelect = field(filterBox, 'Vai trò', 'role', {}, 'select');
    for (const [val, text] of [['all', 'Tất cả vai trò'], ['customer', 'Khách hàng (User)'], ['host', 'Chủ sân (Host)']]) {
        roleSelect.append(node('option', text, { value: val }));
    }
    const statusSelect = field(filterBox, 'Trạng thái', 'active', {}, 'select');
    for (const [val, text] of [['all', 'Tất cả'], ['true', 'Đang hoạt động'], ['false', 'Đã bị khóa']]) {
        statusSelect.append(node('option', text, { value: val }));
    }
    for (const el of [searchInput, roleSelect, statusSelect]) {
        el.parentElement.style.flex = '1 1 200px';
        el.parentElement.style.margin = '0';
        el.style.width = '100%';
        el.style.height = '36px';
    }
    container.append(filterBox);

    const wrap = node('div');
    container.append(wrap);

    let page = 1;
    let data = [];

    function renderTable() {
        const roleVal = roleSelect.value;
        const activeVal = statusSelect.value;

        const eligible = data.filter(u => {
            if (roleVal !== 'all' && u.role !== roleVal) return false;
            if (activeVal !== 'all' && String(Boolean(u.active)) !== activeVal) return false;
            return true;
        });
        const filtered = searchRows(eligible, searchInput, u => ({ name: u.name }));

        wrap.replaceChildren();
        if (!filtered.length) {
            wrap.append(node('p', 'Không tìm thấy tài khoản phù hợp.', { class: 'sg-state' }));
            return;
        }

        const scroll = node('div', null, { class: 'sg-table-scroll' });
        const table = node('table', null, { class: 'sg-table' });
        const head = table.createTHead().insertRow();
        for (const h of ['Tên tài khoản', 'Vai trò', 'Trạng thái', 'Thao tác']) {
            head.append(node('th', h, { scope: 'col' }));
        }
        const tbody = table.createTBody();

        for (const u of filtered) {
            const tr = tbody.insertRow();
            tr.append(
                node('td', u.name || '—'),
                node('td', labelStatus(u.role)),
                node('td', null)
            );
            tr.lastChild.append(node('span', u.active ? 'Đang hoạt động' : 'Đã khóa', {
                class: 'sg-venue-status ' + (u.active ? 'approved' : 'rejected')
            }));

            const tdAct = tr.insertCell();
            if (['customer', 'host'].includes(u.role)) {
                const btn = action(u.active ? 'Khóa tài khoản' : 'Mở khóa', 'button');
                if (u.active) btn.classList.add('sg-button-danger');
                btn.addEventListener('click', async () => {
                    if (!await confirmAction(`Xác nhận ${u.active ? 'khóa' : 'mở khóa'} tài khoản "${u.name}"?`)) return;
                    await write(`admin/users/${u.id}/active`, 'PUT', { active: !u.active });
                    logAdminAction(u.active ? 'Khóa tài khoản' : 'Mở khóa tài khoản', `${u.name} (${labelStatus(u.role)})`);
                    notice.textContent = 'Đã cập nhật trạng thái tài khoản.';
                    await load(page);
                });
                tdAct.append(btn);
            } else {
                tdAct.textContent = 'Quản trị viên';
            }
        }
        scroll.append(table);
        wrap.append(scroll);
        renderPager(wrap, page, data.length, load);
    }

    async function load(p = 1) {
        page = p;
        wrap.replaceChildren(message('Đang tải danh sách tài khoản...'));
        data = await api.request(`admin/records/users?page=${p}`, secured);
        renderTable();
    }

    searchInput.addEventListener('input', renderTable);
    roleSelect.addEventListener('change', renderTable);
    statusSelect.addEventListener('change', renderTable);

    await load(1);
}

/* =====================================================
   TAB 3: QUẢN LÝ SÂN
===================================================== */
async function renderVenues(container) {
    const header = node('div', null, { class: 'sg-host-style-header' });
    const titleBox = node('div');
    titleBox.append(
        node('p', 'QUẢN LÝ & KIỂM DUYỆT CƠ SỞ', { class: 'sg-eyebrow' }),
        node('h1', 'Quản lý sân toàn hệ thống')
    );
    header.append(titleBox);
    container.append(header);

    const notice = message('');
    notice.className = 'sg-portal-notice';
    container.append(notice);

    const modeBar = node('div', null, { class: 'sg-venue-modebar', role: 'group', 'aria-label': 'Chọn nội dung quản lý' });
    const btnVenues = action('', 'button');
    const btnCourts = action('', 'button');
    const btnReviews = action('', 'button');
    const modeItems = [
        [btnVenues, 'fa-building', 'Địa điểm', 'Quản lý & kiểm duyệt'],
        [btnCourts, 'fa-table-cells-large', 'Sân con', 'Danh sách sân'],
        [btnReviews, 'fa-star', 'Đánh giá', 'Kiểm duyệt nội dung']
    ];
    for (const [button, icon, label, description] of modeItems) {
        const iconBox = node('span', null, { class: 'sg-venue-mode-icon' });
        iconBox.append(node('i', null, { class: `fa-solid ${icon}`, 'aria-hidden': 'true' }));
        const copy = node('span', null, { class: 'sg-venue-mode-copy' });
        copy.append(node('strong', label), node('small', description));
        button.className = 'sg-venue-mode-btn';
        button.setAttribute('aria-pressed', 'false');
        button.replaceChildren(iconBox, copy, node('span', '0', { class: 'sg-venue-mode-count' }));
    }
    modeBar.append(btnVenues, btnCourts, btnReviews);
    container.append(modeBar);

    const workspace = node('div');
    container.append(workspace);
    workspace.replaceChildren(message('Đang đồng bộ dữ liệu địa điểm, sân con và đánh giá...'));

    const [venuesAll, courtsRaw, reviewsRaw] = await Promise.all([
        fetchAllPages('admin/venues?pendingOnly=false'),
        fetchAllPages('admin/records/courts'),
        fetchAllPages('admin/records/reviews')
    ]);

    const venuesRaw = venuesAll.filter(v => v.status !== 'draft');
    [venuesRaw.length, courtsRaw.length, reviewsRaw.length].forEach((count, index) => {
        modeItems[index][0].querySelector('.sg-venue-mode-count').textContent = String(count);
    });

    function activateMode(activeButton) {
        for (const [button] of modeItems) {
            const active = button === activeButton;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        }
    }

    const enrichedVenues = venuesRaw.map(v => {
        const subCourts = courtsRaw.filter(c => String(c.venue || '').trim().toLowerCase() === String(v.name || '').trim().toLowerCase());
        const sports = [...new Set(subCourts.map(c => c.sport).filter(Boolean))];
        const venueReviews = reviewsRaw.filter(r => String(r.venue || '').trim().toLowerCase() === String(v.name || '').trim().toLowerCase());
        const avgRating = venueReviews.length
            ? Number((venueReviews.reduce((s, r) => s + Number(r.rating || 0), 0) / venueReviews.length).toFixed(1))
            : 0;

        return {
            ...v,
            district: extractDistrict(v.address),
            subCourts,
            sports,
            avgRating,
            reviewCount: venueReviews.length
        };
    });

    function openVenueProfileModal(v) {
        openQuickModal(`Hồ sơ địa điểm: ${v.name}`, async (body, close) => {
            body.append(message('Đang tải thông tin chi tiết cơ sở...'));
            let detail = null;
            if (v.slug) {
                try { detail = await api.request('venues/' + encodeURIComponent(v.slug)); } catch { }
            }

            const infoGrid = node('dl', null, { class: 'sg-booking-detail-grid' });
            for (const [k, val] of [
                ['Tên cơ sở', detail?.name || v.name],
                ['Khu vực / Địa chỉ', `${v.district} · ${detail?.address || v.address || '—'}`],
                ['Môn thể thao', v.sports.join(', ') || 'Chưa phân loại'],
                ['Số sân con', `${v.subCourts.length} sân`],
                ['Giờ hoạt động', detail?.openTime && detail?.closeTime ? `${detail.openTime} – ${detail.closeTime}` : 'Theo cấu hình sân con'],
                ['Đánh giá', v.reviewCount > 0 ? `★ ${v.avgRating}/5 (${v.reviewCount} lượt)` : 'Chưa có đánh giá'],
                ['Trạng thái kiểm duyệt', labelStatus(v.status)],
                ['Mô tả cơ sở', detail?.description || 'Chủ sân chưa cập nhật mô tả chi tiết.']
            ]) {
                infoGrid.append(node('dt', k), node('dd', val));
            }
            body.replaceChildren(infoGrid);

            const images = detail?.images || (detail?.coverImage ? [detail.coverImage] : []);
            if (images.length) {
                const gallery = node('div', null, { class: 'sg-venue-gallery' });
                for (const src of images.slice(0, 6)) {
                    gallery.append(node('img', null, { src, alt: v.name, loading: 'lazy' }));
                }
                body.append(gallery);
            }

            if (v.subCourts.length) {
                const subTitle = node('h3', `Danh sách sân con trực thuộc (${v.subCourts.length})`, { style: 'margin:14px 0 8px;font-size:14px;' });
                const scroll = node('div', null, { class: 'sg-table-scroll' });
                const tbl = node('table', null, { class: 'sg-table' });
                const hRow = tbl.createTHead().insertRow();
                for (const h of ['Tên sân', 'Môn thể thao', 'Trạng thái']) hRow.append(node('th', h, { scope: 'col' }));
                const tb = tbl.createTBody();
                for (const sc of v.subCourts) {
                    const r = tb.insertRow();
                    r.append(node('td', sc.name), node('td', sc.sport || '—'), node('td', sc.active ? 'Đang mở' : 'Tạm ngưng'));
                }
                scroll.append(tbl);
                body.append(subTitle, scroll);
            }

            const form = node('form', null, { class: 'sg-live-form', style: 'margin-top:16px;' });
            const modalNotice = message('');
            field(form, 'Ghi chú / Lý do từ chối', 'reason', { maxlength: 500, placeholder: 'Nhập lý do nếu từ chối...' });
            const okBtn = action('Phê duyệt địa điểm');
            okBtn.value = 'approve';
            const noBtn = action('Từ chối');
            noBtn.value = 'reject';
            noBtn.className = 'sg-button-danger';
            if (v.status === 'pending') {
                form.append(okBtn);
            }
            form.append(noBtn);

            wire(form, modalNotice, async (values, submitter) => {
                const approve = submitter?.value === 'approve';
                await write(`admin/venues/${v.id}/review`, 'POST', { approve, reason: values.get('reason') });
                logAdminAction(approve ? 'Phê duyệt địa điểm' : 'Từ chối địa điểm', v.name);
                close();
                container.replaceChildren();
                await renderVenues(container);
            });
            body.append(form, modalNotice);
        });
    }

    async function showVenuesView() {
        activateMode(btnVenues);

        const allDistricts = [...new Set(enrichedVenues.map(v => v.district))].sort((a, b) => a.localeCompare(b, 'vi'));
        const allSports = [...new Set(enrichedVenues.flatMap(v => v.sports))].sort((a, b) => a.localeCompare(b, 'vi'));

        const statusBar = node('div', null, { class: 'sg-venue-statusbar' });
        const chipsBar = node('div', null, { class: 'sg-venue-chips' });
        statusBar.append(node('span', 'Trạng thái địa điểm', { class: 'sg-venue-status-label' }), chipsBar);
        const statusCounts = {
            all: enrichedVenues.length,
            pending: enrichedVenues.filter(v => v.status === 'pending').length,
            approved: enrichedVenues.filter(v => v.status === 'approved').length,
            rejected: enrichedVenues.filter(v => v.status === 'rejected').length
        };

        let activeStatus = 'all';
        const chipDefs = [
            ['all', `Tất cả (${statusCounts.all})`],
            ['pending', `Chờ duyệt (${statusCounts.pending})`],
            ['approved', `Đang hoạt động (${statusCounts.approved})`],
            ['rejected', `Từ chối (${statusCounts.rejected})`]
        ];

        for (const [stKey, stText] of chipDefs) {
            const chip = node('button', stText, { type: 'button', class: 'sg-chip' + (stKey === activeStatus ? ' active' : '') });
            chip.addEventListener('click', () => {
                activeStatus = stKey;
                chipsBar.querySelectorAll('.sg-chip').forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                drawTable();
            });
            chipsBar.append(chip);
        }

        const toolbar = node('div', null, {
            style: 'display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;background:#fff;border:1px solid #e2e8e4;border-radius:12px;padding:12px 14px;margin-bottom:10px;'
        });
        const searchInput = field(toolbar, 'Tìm kiếm', 'q', { type: 'search', placeholder: 'Tên sân, địa chỉ...' });
        const districtSelect = field(toolbar, 'Khu vực', 'district', {}, 'select');
        districtSelect.append(node('option', 'Tất cả khu vực', { value: 'all' }));
        for (const d of allDistricts) districtSelect.append(node('option', d, { value: d }));

        const sportSelect = field(toolbar, 'Môn thể thao', 'sport', {}, 'select');
        sportSelect.append(node('option', 'Tất cả môn', { value: 'all' }));
        for (const s of allSports) sportSelect.append(node('option', s, { value: s }));

        const ratingSelect = field(toolbar, 'Đánh giá', 'rating', {}, 'select');
        for (const [val, txt] of [
            ['all', 'Tất cả đánh giá'],
            ['5', '5 sao'],
            ['4-5', '4 - 5 sao'],
            ['under-4', 'Dưới 4 sao']
        ]) {
            ratingSelect.append(node('option', txt, { value: val }));
        }

        const sortSelect = field(toolbar, 'Sắp xếp', 'sort', {}, 'select');
        for (const [val, txt] of [
            ['pending_first', 'Ưu tiên chờ duyệt'],
            ['rating_desc', 'Đánh giá cao nhất'],
            ['courts_desc', 'Nhiều sân con nhất'],
            ['name_asc', 'Tên A → Z']
        ]) {
            sortSelect.append(node('option', txt, { value: val }));
        }

        for (const el of [searchInput, districtSelect, sportSelect, ratingSelect, sortSelect]) {
            el.parentElement.style.flex = '1 1 155px';
            el.parentElement.style.margin = '0';
            el.style.width = '100%';
            el.style.height = '36px';
        }

        const resetWrap = node('div', null, { style: 'margin:0;' });
        const resetBtn = action('Đặt lại', 'button');
        resetBtn.className = 'sg-button-secondary';
        resetBtn.style.height = '36px';
        resetWrap.append(resetBtn);
        toolbar.append(resetWrap);

        const presetSport = sessionStorage.getItem('sg_admin_filter_sport');
        if (presetSport && allSports.includes(presetSport)) {
            sportSelect.value = presetSport;
            sessionStorage.removeItem('sg_admin_filter_sport');
        }

        const summaryLine = node('p', '', { style: 'margin:0 0 10px;font-size:13px;color:#6E7E75;font-weight:600;' });
        const tableWrap = node('div');
        workspace.replaceChildren(statusBar, toolbar, summaryLine, tableWrap);

        function drawTable() {
            const distVal = districtSelect.value;
            const sportVal = sportSelect.value;
            const ratingVal = ratingSelect.value;
            const sortVal = sortSelect.value;

            const eligible = enrichedVenues.filter(v => {
                if (activeStatus !== 'all' && v.status !== activeStatus) return false;
                if (distVal !== 'all' && v.district !== distVal) return false;
                if (sportVal !== 'all' && !v.sports.includes(sportVal)) return false;
                if (ratingVal === '5' && v.avgRating < 5) return false;
                if (ratingVal === '4-5' && (v.avgRating < 4 || v.avgRating > 5 || v.reviewCount === 0)) return false;
                if (ratingVal === 'under-4' && (v.reviewCount === 0 || v.avgRating >= 4)) return false;
                return true;
            });
            const list = searchRows(eligible, searchInput);

            list.sort((a, b) => {
                if (sortVal === 'rating_desc') return b.avgRating - a.avgRating;
                if (sortVal === 'courts_desc') return b.subCourts.length - a.subCourts.length;
                if (sortVal === 'name_asc') return String(a.name).localeCompare(String(b.name), 'vi');
                const rank = { pending: 0, rejected: 1, approved: 2 };
                return (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
            });

            summaryLine.textContent = `Hiển thị ${list.length} / ${enrichedVenues.length} địa điểm phù hợp`;
            tableWrap.replaceChildren();

            if (!list.length) {
                tableWrap.append(node('p', 'Không có địa điểm nào khớp với điều kiện lọc hiện tại.', { class: 'sg-state' }));
                return;
            }

            const scroll = node('div', null, { class: 'sg-table-scroll' });
            const table = node('table', null, { class: 'sg-table' });
            const head = table.createTHead().insertRow();
            for (const h of ['Địa điểm & Khu vực', 'Môn thể thao & Số sân', 'Đánh giá', 'Trạng thái', 'Kiểm duyệt & Chi tiết']) {
                head.append(node('th', h, { scope: 'col' }));
            }
            const tbody = table.createTBody();

            for (const v of list) {
                const tr = tbody.insertRow();
                const tdInfo = tr.insertCell();
                tdInfo.append(
                    node('strong', v.name),
                    node('span', `${v.district} · ${v.address || 'Chưa cập nhật địa chỉ'}`, { class: 'sg-venue-code' })
                );
                if (v.rejectionReason) {
                    tdInfo.append(node('span', 'Lý do từ chối: ' + v.rejectionReason, { class: 'sg-venue-rejection' }));
                }

                const tdSport = tr.insertCell();
                tdSport.append(
                    node('strong', v.sports.length ? v.sports.join(', ') : 'Chưa phân loại môn'),
                    node('span', `${v.subCourts.length} sân con trực thuộc`, { class: 'sg-venue-code' })
                );

                const tdRate = tr.insertCell();
                if (v.reviewCount > 0) {
                    tdRate.append(node('span', `★ ${v.avgRating} (${v.reviewCount})`, { class: 'sg-rating-pill' }));
                } else {
                    tdRate.append(node('span', 'Chưa có đánh giá', { class: 'sg-venue-code' }));
                }

                const tdSt = tr.insertCell();
                tdSt.append(node('span', labelStatus(v.status), { class: 'sg-venue-status ' + v.status }));

                const tdAct = tr.insertCell();
                const form = node('form', null, { class: 'sg-venue-review' });
                field(form, 'Lý do từ chối', 'reason', { maxlength: 500, placeholder: 'Nhập nếu từ chối...' });
                const okBtn = action('Duyệt');
                okBtn.value = 'approve';
                const noBtn = action('Từ chối');
                noBtn.value = 'reject';
                noBtn.className = 'sg-button-danger';
                const detailBtn = action('Hồ sơ', 'button');
                detailBtn.className = 'sg-button-secondary';
                detailBtn.addEventListener('click', () => openVenueProfileModal(v));
                if (v.status === 'pending') {
                    form.append(okBtn);
                }
                form.append(noBtn, detailBtn);
                tdAct.append(form);

                wire(form, notice, async (values, submitter) => {
                    const approve = submitter?.value === 'approve';
                    if (!await confirmAction(`Xác nhận ${approve ? 'DUYỆT' : 'TỪ CHỐI'} địa điểm "${v.name}"?`)) {
                        notice.textContent = '';
                        return;
                    }
                    await write(`admin/venues/${v.id}/review`, 'POST', { approve, reason: values.get('reason') });
                    logAdminAction(approve ? 'Phê duyệt địa điểm' : 'Từ chối địa điểm', v.name);
                    notice.textContent = `Đã ${approve ? 'duyệt' : 'từ chối'} địa điểm "${v.name}".`;
                    container.replaceChildren();
                    await renderVenues(container);
                });
            }
            scroll.append(table);
            tableWrap.append(scroll);
        }

        resetBtn.addEventListener('click', () => {
            searchInput.value = '';
            districtSelect.value = 'all';
            sportSelect.value = 'all';
            ratingSelect.value = 'all';
            sortSelect.value = 'pending_first';
            drawTable();
        });

        [searchInput, districtSelect, sportSelect, ratingSelect, sortSelect].forEach(el => {
            el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', drawTable);
        });

        drawTable();
    }

    function showCourtsView() {
        activateMode(btnCourts);
        if (!courtsRaw.length) {
            workspace.replaceChildren(node('p', 'Chưa có dữ liệu sân con.', { class: 'sg-state' }));
            return;
        }

        const filterBar = node('div', null, {
            style: 'display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;background:#fff;border:1px solid #e2e8e4;border-radius:12px;padding:12px 14px;margin-bottom:12px;'
        });
        const courtKw = field(filterBar, 'Tìm tên sân / địa điểm', 'q', { type: 'search', placeholder: 'Nhập tên sân con hoặc cụm sân...' });
        const courtSport = field(filterBar, 'Môn thể thao', 'sport', {}, 'select');
        courtSport.append(node('option', 'Tất cả môn', { value: 'all' }));
        for (const sp of [...new Set(courtsRaw.map(c => c.sport).filter(Boolean))]) {
            courtSport.append(node('option', sp, { value: sp }));
        }
        for (const el of [courtKw, courtSport]) {
            el.parentElement.style.flex = '1 1 220px';
            el.parentElement.style.margin = '0';
            el.style.width = '100%';
            el.style.height = '36px';
        }
        const countInfo = node('p', '', { style: 'margin:0 0 8px;font-size:13px;font-weight:700;color:#114628;' });
        filterBar.append(countInfo);

        const tableHolder = node('div');
        workspace.replaceChildren(filterBar, tableHolder);

        function drawCourts() {
            const spVal = courtSport.value;
            const eligible = courtsRaw.filter(c => {
                if (spVal !== 'all' && c.sport !== spVal) return false;
                return true;
            });
            const list = searchRows(eligible, courtKw, c => ({ name: [c.name, c.venue].join(' ') }));
            countInfo.textContent = `Tổng cộng: ${list.length} / ${courtsRaw.length} sân con`;

            const scroll = node('div', null, { class: 'sg-table-scroll' });
            const table = node('table', null, { class: 'sg-table' });
            const head = table.createTHead().insertRow();
            for (const h of ['Tên sân con', 'Thuộc địa điểm', 'Môn thể thao', 'Trạng thái']) {
                head.append(node('th', h, { scope: 'col' }));
            }
            const tbody = table.createTBody();
            for (const c of list) {
                const tr = tbody.insertRow();
                tr.append(
                    node('td', c.name || '—'),
                    node('td', c.venue || '—'),
                    node('td', c.sport || '—'),
                    node('td', c.active ? 'Đang hoạt động' : 'Tạm ngưng')
                );
            }
            scroll.append(table);
            tableHolder.replaceChildren(scroll);
        }

        courtKw.addEventListener('input', drawCourts);
        courtSport.addEventListener('change', drawCourts);
        drawCourts();
    }

    async function showReviewsView() {
        activateMode(btnReviews);
        if (!reviewsRaw.length) {
            workspace.replaceChildren(node('p', 'Chưa có đánh giá nào trên hệ thống.', { class: 'sg-state' }));
            return;
        }
        const scroll = node('div', null, { class: 'sg-table-scroll' });
        const table = node('table', null, { class: 'sg-table' });
        const head = table.createTHead().insertRow();
        for (const h of ['Địa điểm', 'Số sao', 'Nội dung bình luận', 'Hiển thị', 'Thao tác']) {
            head.append(node('th', h, { scope: 'col' }));
        }
        const tbody = table.createTBody();
        for (const r of reviewsRaw) {
            const tr = tbody.insertRow();
            tr.append(
                node('td', r.venue || '—'),
                node('td', `★ ${r.rating || 0}/5`),
                node('td', r.comment || '(Không có nội dung)'),
                node('td', r.visible ? 'Đang hiện' : 'Đã ẩn')
            );
            const btn = action(r.visible ? 'Ẩn đánh giá' : 'Hiện lại', 'button');
            if (r.visible) btn.className = 'sg-button-danger';
            btn.addEventListener('click', async () => {
                if (!await confirmAction(`Xác nhận ${r.visible ? 'ẩn' : 'hiện lại'} đánh giá này?`)) return;
                await write(`admin/reviews/${r.id}/visibility`, 'PUT', { visible: !r.visible });
                logAdminAction(r.visible ? 'Ẩn đánh giá' : 'Hiện lại đánh giá', r.venue || '—');
                notice.textContent = 'Đã cập nhật hiển thị đánh giá.';
                container.replaceChildren();
                await renderVenues(container);
            });
            tr.insertCell().append(btn);
        }
        scroll.append(table);
        workspace.replaceChildren(scroll);
    }

    btnVenues.addEventListener('click', showVenuesView);
    btnCourts.addEventListener('click', showCourtsView);
    btnReviews.addEventListener('click', showReviewsView);

    const initialMode = sessionStorage.getItem('sg_admin_venues_mode');
    if (initialMode === 'courts') {
        sessionStorage.removeItem('sg_admin_venues_mode');
        showCourtsView();
    } else {
        await showVenuesView();
        const targetVenueId = sessionStorage.getItem('sg_admin_open_venue_id');
        if (targetVenueId) {
            sessionStorage.removeItem('sg_admin_open_venue_id');
            const targetVenue = enrichedVenues.find(v => String(v.id) === targetVenueId);
            if (targetVenue) openVenueProfileModal(targetVenue);
        }
    }
}

/* =====================================================
   TAB 4: QUẢN LÝ LỊCH ĐẶT SÂN & THANH TOÁN
===================================================== */
async function renderBookings(container) {
    const header = node('div', null, { class: 'sg-host-style-header' });
    const titleBox = node('div');
    titleBox.append(
        node('p', 'GIÁM SÁT GIAO DỊCH & ĐỐI SOÁT', { class: 'sg-eyebrow' }),
        node('h1', 'Quản lý lịch đặt sân & Thanh toán')
    );
    let currentExporter = null;
    const exportBtn = createExportMenu(format => {
        if (currentExporter) currentExporter(format);
    });
    header.append(titleBox, exportBtn);
    container.append(header);

    const modeBar = node('div', null, { style: 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;' });
    const btnBookings = action('Đơn đặt sân', 'button');
    const btnPayments = action('Lịch sử thanh toán & Đối soát', 'button');
    btnBookings.className = 'sg-button-secondary active';
    btnPayments.className = 'sg-button-secondary';
    modeBar.append(btnBookings, btnPayments);
    container.append(modeBar);

    const workspace = node('div');
    container.append(workspace);

    const bookingCodeMap = new Map();
    const preloadBookings = await fetchAllPages('admin/records/bookings');
    for (const b of preloadBookings) {
        if (b.id && b.code) bookingCodeMap.set(String(b.id), b.code);
    }

    // Preload thêm payments để ghép thời điểm thanh toán & mã giao dịch vào chi tiết đơn
    const preloadPayments = await fetchAllPages('admin/records/payments');

    async function openDetail(row) {
        const shortOrder = formatShortCode(row.code || row.id, 'SG-');
        const fullCode = row.code || row.id || '';
        const orderCode = shortOrder;

        openQuickModal(`Chi tiết đơn đặt sân ${shortOrder}`, async (body, close) => {
            body.append(message('Đang tải chi tiết đơn đặt sân...'));

            // Thử lấy chi tiết đầy đủ từ API (nếu Backend hỗ trợ admin hoặc endpoint chi tiết)
            let detail = null;
            if (row.id) {
                detail = await api.request(`admin/bookings/${row.id}`, secured)
                    .catch(() => api.request(`bookings/${row.id}`, secured))
                    .catch(() => null);
            }

            const merged = { ...row, ...(detail || {}) };
            // Tìm giao dịch thanh toán khớp với đơn này để lấy thêm ngày giờ & mã GD
            const matchedPay = preloadPayments.find(p =>
                String(p.booking || p.bookingId || '') === String(row.id) ||
                String(p.booking || '') === String(fullCode)
            );

            const customerText = merged.customer?.fullName || merged.customerName || merged.customer || merged.userName || merged.userEmail || 'Chưa có thông tin từ API';
            const timeText = formatRowDateTime(merged) !== '—'
                ? formatRowDateTime(merged)
                : (matchedPay ? formatRowDateTime(matchedPay) : 'Chưa có từ API');

            const grid = node('dl', null, { class: 'sg-booking-detail-grid' });
            for (const [k, v] of [
                ['Mã đặt sân', shortOrder],
                ['Mã hệ thống', fullCode || '—'],
                ['Địa điểm', merged.venue?.name || merged.venueName || merged.venue || '—'],
                ['Sân con', merged.court?.name || merged.courtName || merged.court || 'Theo cấu hình đơn'],
                ['Khách hàng', customerText],
                ['Trạng thái đơn', labelStatus(merged.status)],
                ['Tổng tiền thanh toán', currency.format(merged.amount || merged.totalAmount || 0)],
                ['Giao dịch thanh toán', matchedPay ? `${formatShortCode(matchedPay.reference, 'GD-')} (${labelStatus(matchedPay.status)})` : 'Chưa ghi nhận giao dịch'],
                ['Thời điểm ghi nhận', timeText]
            ]) {
                grid.append(node('dt', k), node('dd', v || '—'));
            }

            const refund = Array.isArray(merged.refunds) && merged.refunds.length
                ? merged.refunds[0]
                : (merged.refundId ? { id: merged.refundId, status: merged.refundStatus, reason: merged.refundReason, amount: merged.amount } : null);
            const refundPending = (merged.status === 'cancelled_refund_pending' || merged.status === 'cancelled') &&
                (merged.paymentStatus || matchedPay?.status) === 'success' && refund?.status === 'pending';
            let cancelBox = null;
            const cancelRequest = merged.cancellationRequest;
            if (cancelRequest) {
                cancelBox = node('section', null, { style: 'margin-top:16px;padding:12px;border:1px solid #cbded5;border-radius:10px;background:#f5faf7;' });
                cancelBox.append(node('strong', `Yêu cầu hủy: ${CANCEL_REQUEST_MAP[cancelRequest.status] || cancelRequest.status}`));
                cancelBox.append(node('p', `Lý do khách nêu: ${cancelRequest.reason || '—'}`, { style: 'margin:6px 0;' }));
                if (cancelRequest.rejectionReason) cancelBox.append(node('p', `Lý do từ chối: ${cancelRequest.rejectionReason}`, { style: 'margin:6px 0;' }));
                if (cancelRequest.status === 'pending' && merged.status === 'confirmed') {
                    const decisionForm = node('form', null, { class: 'sg-live-form', style: 'margin-top:10px;' });
                    const rejectionField = field(decisionForm, 'Lý do từ chối', 'reason', { maxlength: 500 });
                    const approveBtn = action('Chấp nhận hủy & hoàn tiền qua VNPay');
                    approveBtn.className = 'sg-button-danger';
                    const rejectBtn = action('Từ chối yêu cầu hủy', 'button');
                    rejectBtn.type = 'button';
                    rejectBtn.className = 'sg-button-secondary';
                    const decisionNotice = message('');
                    decisionForm.append(approveBtn, rejectBtn, decisionNotice);
                    rejectBtn.addEventListener('click', async () => {
                        const reason = rejectionField.value.trim();
                        if (!reason) { decisionNotice.textContent = 'Vui lòng nhập lý do từ chối.'; rejectionField.focus(); return; }
                        if (!await confirmAction(`Từ chối yêu cầu hủy đơn ${shortOrder}?`)) return;
                        rejectBtn.disabled = true;
                        try {
                            await write(`admin/cancellation-requests/${cancelRequest.id}/reject`, 'POST', { reason });
                            decisionNotice.textContent = 'Đã từ chối yêu cầu hủy.';
                            setTimeout(async () => { close(); await showBookings(1); }, 500);
                        } catch (err) { decisionNotice.textContent = err.message || 'Không thể từ chối yêu cầu.'; rejectBtn.disabled = false; }
                    });
                    decisionForm.addEventListener('submit', async event => {
                        event.preventDefault();
                        if (!await confirmAction(`Chấp nhận hủy đơn ${shortOrder} và hoàn tiền qua VNPay?`)) return;
                        approveBtn.disabled = true;
                        try {
                            const approved = await write(`admin/cancellation-requests/${cancelRequest.id}/approve`, 'POST');
                            const refundId = approved?.refundId || approved?.refund?.id;
                            if (!refundId) throw new Error('Đơn đã hủy nhưng API không trả về mã hoàn tiền. Mở lại đơn để kiểm tra.');
                            try {
                                await write(`admin/bookings/${row.id}/refunds/${refundId}/process`, 'POST', { note: '' });
                            } catch (err) {
                                decisionNotice.textContent = 'Đã hủy đơn nhưng chưa hoàn tiền được. Mở lại đơn và bấm Xác nhận hoàn tiền để thử lại.';
                                approveBtn.disabled = false;
                                return;
                            }
                            close();
                            await showBookings(1);
                        } catch (err) { decisionNotice.textContent = err.message || 'Không thể chấp nhận yêu cầu hủy.'; approveBtn.disabled = false; }
                    });
                    cancelBox.append(decisionForm);
                }
            }
            const refundBox = node('div', null, { style: 'margin-top:16px;padding:12px;border:1px solid #f0d7a1;border-radius:10px;background:#fffaf0;' });
            refundBox.append(node('strong', refund ? `Yêu cầu hoàn tiền: ${labelRefundStatus(refund.status)}` : 'Không có yêu cầu hoàn tiền'));
            if (refund?.reason) refundBox.append(node('p', `Lý do: ${refund.reason}`, { style: 'margin:6px 0 0;' }));
            if (refundPending) {
                const refundForm = node('form', null, { class: 'sg-live-form', style: 'margin-top:10px;' });
                field(refundForm, 'Ghi chú xử lý (không bắt buộc)', 'note', { maxlength: 300, placeholder: 'Ví dụ: Đã đối soát và hoàn đủ số tiền...' });
                const refundBtn = action('Xác nhận hoàn tiền qua VNPay');
                refundBtn.className = 'sg-button-danger';
                const rejectBtn = action('Từ chối hoàn tiền', 'button');
                rejectBtn.type = 'button';
                rejectBtn.className = 'sg-button-secondary';
                refundForm.append(refundBtn, rejectBtn);
                const refundNotice = message('');
                rejectBtn.addEventListener('click', async () => {
                    if (!await confirmAction(`Từ chối yêu cầu hoàn tiền cho đơn ${shortOrder}?`)) return;
                    rejectBtn.disabled = true;
                    try {
                        await write(`admin/bookings/${row.id}/refunds/${refund.id}/reject`, 'POST', { note: new FormData(refundForm).get('note') });
                        refundNotice.textContent = 'Đã từ chối yêu cầu hoàn tiền.';
                        logAdminAction('Từ chối hoàn tiền', shortOrder);
                        setTimeout(async () => { close(); await showBookings(1); }, 500);
                    } catch (err) {
                        refundNotice.textContent = err.message || 'Không thể từ chối yêu cầu hoàn tiền.';
                        rejectBtn.disabled = false;
                    }
                });
                refundForm.addEventListener('submit', async event => {
                    event.preventDefault();
                    if (!await confirmAction(`Xác nhận hoàn ${currency.format(refund.amount || merged.amount || 0)} cho đơn ${orderCode}?`)) return;
                    refundBtn.disabled = true;
                    try {
                        const note = new FormData(refundForm).get('note');
                        const result = await write(`admin/bookings/${row.id}/refunds/${refund.id}/process`, 'POST', { note });
                        refundNotice.textContent = result?.status === 'processing'
                            ? 'VNPay đang xử lý. Đơn chưa được đánh dấu đã hoàn tiền.'
                            : 'Đã hoàn tiền thành công; hệ thống đã cập nhật trạng thái đơn và giao dịch.';
                        logAdminAction('Xác nhận hoàn tiền', orderCode);
                        setTimeout(async () => { close(); await showBookings(1); }, 500);
                    } catch (err) {
                        refundNotice.textContent = err.message || 'Không thể thực hiện hoàn tiền.';
                        refundBtn.disabled = false;
                    }
                });
                refundBox.append(refundForm, refundNotice);
            }

            // Các nút liên kết sang tab Thanh toán / Quản lý sân
            const linkBar = node('div', null, { style: 'display:flex;flex-wrap:wrap;gap:8px;margin-top:16px;' });

            const toPayBtn = action('Xem lịch sử thanh toán →', 'button');
            toPayBtn.addEventListener('click', () => {
                close();
                showPayments(1);
            });

            const toVenueBtn = action('Tới quản lý địa điểm →', 'button');
            toVenueBtn.className = 'sg-button-secondary';
            toVenueBtn.addEventListener('click', () => {
                close();
                location.hash = '#venues';
            });

            linkBar.append(toPayBtn, toVenueBtn);
            body.replaceChildren(...[grid, cancelBox, refundBox, linkBar].filter(Boolean));
        });
    }

    async function showBookings(page = 1) {
        btnBookings.classList.add('active');
        btnPayments.classList.remove('active');
        workspace.replaceChildren(message('Đang tải đơn đặt sân...'));
        const rows = await api.request(`admin/records/bookings?page=${page}`, secured);
        for (const r of rows) {
            if (r.id && r.code) bookingCodeMap.set(String(r.id), r.code);
        }

        const filterBox = node('div', null, {
            style: 'display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;background:#fff;border:1px solid #e2e8e4;border-radius:12px;padding:12px 14px;margin-bottom:12px;'
        });
        const searchInput = field(filterBox, 'Tìm mã đơn / địa điểm', 'q', { type: 'search', placeholder: 'Nhập mã SG-... hoặc tên sân' });
        const statusSelect = field(filterBox, 'Trạng thái đơn', 'status', {}, 'select');
        for (const [val, txt] of [
            ['all', 'Tất cả trạng thái'],
            ['pending_payment', 'Chờ thanh toán'],
            ['confirmed', 'Đã xác nhận'],
            ['completed', 'Hoàn thành'],
            ['cancelled', 'Đã hủy'],
            ['cancel_request', 'Yêu cầu hủy đã ghi nhận'],
            ['refund_pending', 'Đã hủy · Chờ hoàn tiền'],
            ['expired', 'Hết hạn']
        ]) {
            statusSelect.append(node('option', txt, { value: val }));
        }
        for (const el of [searchInput, statusSelect]) {
            el.parentElement.style.flex = '1 1 220px';
            el.parentElement.style.margin = '0';
            el.style.width = '100%';
            el.style.height = '36px';
        }

        const tableBox = node('div');
        workspace.replaceChildren(filterBox, tableBox);

        function draw() {
            const st = statusSelect.value;
            const eligible = rows.filter(r => {
                if (st === 'refund_pending' && !(['cancelled', 'cancelled_refund_pending'].includes(r.status) && r.refundStatus === 'pending')) return false;
                if (st === 'cancel_request' && !(r.cancelRequestId && r.status === 'cancelled_refund_pending' && r.refundStatus === 'pending')) return false;
                if (st !== 'all' && st !== 'refund_pending' && st !== 'cancel_request' && r.status !== st) return false;
                return true;
            });
            const filtered = searchRows(eligible, searchInput, r => ({
                name: r.venue, codes: [r.code, formatShortCode(r.code || r.id, 'SG-')]
            }));

            currentExporter = format => {
                exportData(
                    format,
                    `SportGo_DonDatSan_Trang${page}`,
                    ['Mã đơn', 'Mã hệ thống', 'Địa điểm', 'Trạng thái', 'Số tiền (VNĐ)'],
                    filtered.map(r => [formatShortCode(r.code || r.id, 'SG-'), r.code || '', r.venue || '', r.refundStatus ? labelRefundStatus(r.refundStatus) : labelStatus(r.status), r.amount || 0])
                );
                logAdminAction(`Xuất ${format === 'excel' ? 'Excel' : 'CSV'} đơn đặt sân`, `${filtered.length} dòng`);
            };

            tableBox.replaceChildren();
            if (!filtered.length) {
                tableBox.append(node('p', 'Không có đơn đặt sân phù hợp.', { class: 'sg-state' }));
                return;
            }
            const scroll = node('div', null, { class: 'sg-table-scroll' });
            const table = node('table', null, { class: 'sg-table' });
            const head = table.createTHead().insertRow();
            for (const h of ['Mã đơn', 'Địa điểm', 'Trạng thái', 'Số tiền', 'Chi tiết']) {
                head.append(node('th', h, { scope: 'col' }));
            }
            const tbody = table.createTBody();
            for (const r of filtered) {
                const tr = tbody.insertRow();
                const fullCode = r.code || r.id || '—';
                const tdCode = node('td', formatShortCode(fullCode, 'SG-'), { title: `Mã hệ thống: ${fullCode}`, style: 'font-weight:700;white-space:nowrap;' });

                tr.append(
                    tdCode,
                    node('td', r.venue || '—'),
                    node('td', null),
                    node('td', currency.format(r.amount || 0))
                );
                const refundPending = (r.status === 'cancelled_refund_pending' || r.status === 'cancelled') && r.refundStatus === 'pending';
                const bookingStatus = refundPending ? 'Đã hủy · Chờ hoàn tiền'
                    : r.cancelRequestId ? 'Khách yêu cầu hủy · Chờ Admin xử lý' : labelStatus(r.status);
                tr.children[2].append(node('span', bookingStatus, {
                    class: 'sg-venue-status ' + (r.status === 'confirmed' || r.status === 'completed' ? 'approved' : (r.status === 'cancelled' || r.status === 'expired') ? 'rejected' : 'pending')
                }));
                const btn = action('Xem đơn', 'button');
                if (refundPending) btn.textContent = 'Xem & hoàn tiền';
                else if (r.cancelRequestId) btn.textContent = 'Xem & duyệt hủy';
                btn.addEventListener('click', () => openDetail(r));
                tr.insertCell().append(btn);
            }
            scroll.append(table);
            tableBox.append(scroll);
            renderPager(tableBox, page, rows.length, showBookings);
        }

        searchInput.addEventListener('input', draw);
        statusSelect.addEventListener('change', draw);
        draw();
    }

    async function showPayments(page = 1) {
        btnPayments.classList.add('active');
        btnBookings.classList.remove('active');
        workspace.replaceChildren(message('Đang tải lịch sử thanh toán...'));
        const rows = await api.request(`admin/records/payments?page=${page}`, secured);

        const filterBox = node('div', null, {
            style: 'display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;background:#fff;border:1px solid #e2e8e4;border-radius:12px;padding:12px 14px;margin-bottom:12px;'
        });
        const searchInput = field(filterBox, 'Tìm mã giao dịch / mã đơn', 'q', { type: 'search', placeholder: 'Nhập mã GD-... hoặc SG-...' });
        const statusSelect = field(filterBox, 'Trạng thái đối soát', 'status', {}, 'select');
        for (const [val, txt] of [
            ['all', 'Tất cả giao dịch'],
            ['requires_review', 'Cần đối soát ngay'],
            ['refunded', 'Đã hoàn tiền'],
            ['success', 'Thành công'],
            ['failed', 'Thất bại']
        ]) {
            statusSelect.append(node('option', txt, { value: val }));
        }
        for (const el of [searchInput, statusSelect]) {
            el.parentElement.style.flex = '1 1 220px';
            el.parentElement.style.margin = '0';
            el.style.width = '100%';
            el.style.height = '36px';
        }

        const presetPayFilter = sessionStorage.getItem('sg_admin_payment_filter');
        if (presetPayFilter) {
            sessionStorage.removeItem('sg_admin_payment_filter');
            statusSelect.value = presetPayFilter;
        }

        const tableBox = node('div');
        workspace.replaceChildren(filterBox, tableBox);

        function resolveMappedOrder(r) {
            const rawBooking = r.booking || r.bookingId || '';
            const mapped = r.bookingCode || bookingCodeMap.get(String(rawBooking)) || rawBooking;
            return {
                full: mapped || '—',
                display: formatShortCode(mapped, 'SG-')
            };
        }

        function draw() {
            const kw = searchInput.value.trim().toLowerCase();
            const st = statusSelect.value;
            const filtered = rows.filter(r => {
                const order = resolveMappedOrder(r);
                const shortRef = formatShortCode(r.reference, 'GD-');
                if (kw && !`${r.reference} ${shortRef} ${order.full} ${formatShortCode(order.full, 'SG-')}`.toLowerCase().includes(kw)) return false;
                if (st !== 'all' && r.status !== st) return false;
                return true;
            });

            currentExporter = format => {
                exportData(
                    format,
                    `SportGo_GiaoDich_Trang${page}`,
                    ['Mã giao dịch', 'Mã giao dịch gốc', 'Mã đơn', 'Cổng thanh toán', 'Trạng thái', 'Số tiền (VNĐ)'],
                    filtered.map(r => {
                        const order = resolveMappedOrder(r);
                        return [formatShortCode(r.reference, 'GD-'), r.reference || '', order.display, r.provider || 'VNPay', labelStatus(r.status), r.amount || 0];
                    })
                );
                logAdminAction(`Xuất ${format === 'excel' ? 'Excel' : 'CSV'} thanh toán`, `${filtered.length} giao dịch`);
            };

            tableBox.replaceChildren();
            if (!filtered.length) {
                tableBox.append(node('p', 'Không có giao dịch thanh toán phù hợp.', { class: 'sg-state' }));
                return;
            }
            const scroll = node('div', null, { class: 'sg-table-scroll' });
            const table = node('table', null, { class: 'sg-table' });
            const head = table.createTHead().insertRow();
            for (const h of ['Mã giao dịch', 'Mã đơn', 'Cổng thanh toán', 'Trạng thái', 'Số tiền']) {
                head.append(node('th', h, { scope: 'col' }));
            }
            const tbody = table.createTBody();
            for (const r of filtered) {
                const order = resolveMappedOrder(r);
                const fullRef = r.reference || '—';
                const shortRef = formatShortCode(fullRef, 'GD-');

                const tr = tbody.insertRow();
                tr.append(
                    node('td', shortRef, { title: `Mã giao dịch gốc: ${fullRef}`, style: 'font-weight:700;' }),
                    node('td', order.display, { style: 'font-weight:600;' }),
                    node('td', r.provider || 'VNPay'),
                    node('td', null),
                    node('td', currency.format(r.amount || 0))
                );
                tr.children[3].append(node('span', labelStatus(r.status), {
                    class: 'sg-venue-status ' + (r.status === 'success' ? 'approved' : r.status === 'failed' ? 'rejected' : 'pending')
                }));
            }
            scroll.append(table);
            tableBox.append(scroll);
            renderPager(tableBox, page, rows.length, showPayments);
        }

        searchInput.addEventListener('input', draw);
        statusSelect.addEventListener('change', draw);
        draw();
    }

    btnBookings.addEventListener('click', () => showBookings(1));
    btnPayments.addEventListener('click', () => showPayments(1));

    const targetTab = sessionStorage.getItem('sg_admin_bookings_tab');
    if (targetTab === 'payments') {
        sessionStorage.removeItem('sg_admin_bookings_tab');
        await showPayments(1);
    } else {
        await showBookings(1);
    }
}

/* =====================================================
   TAB 5: QUẢN LÝ VOUCHER (FORM ẨN MẶC ĐỊNH, BẤM NÚT MỚI XỔ RA)
===================================================== */
function computeVoucherRuntimeState(v) {
    if (!v.active) return { label: 'Đã tạm tắt', cls: 'rejected' };
    const now = Date.now();
    const start = v.startsAt ? new Date(v.startsAt).getTime() : 0;
    const end = v.expiresAt ? new Date(v.expiresAt).getTime() : Infinity;
    const used = Number(v.usedCount || 0);
    const limit = v.usageLimit ? Number(v.usageLimit) : Infinity;

    if (end < now || used >= limit) return { label: 'Hết hạn / Hết lượt', cls: 'rejected' };
    if (start > now) return { label: 'Sắp diễn ra', cls: 'pending' };
    return { label: 'Đang áp dụng', cls: 'approved' };
}

async function renderVouchers(container) {
    const header = node('div', null, { class: 'sg-host-style-header' });
    const titleBox = node('div');
    titleBox.append(
        node('p', 'KHUYẾN MÃI & ĐIỀU PHỐI MÃ', { class: 'sg-eyebrow' }),
        node('h1', 'Quản lý Voucher')
    );

    const createVoucherBtn = action('+ Tạo Voucher', 'button');
    header.append(titleBox, createVoucherBtn);
    container.append(header);

    const notice = message('');
    notice.className = 'sg-portal-notice';
    container.append(notice);

    // Khối form ẩn mặc định, bấm nút "+ Tạo Voucher" mới mở ra
    const formCard = node('section', null, {
        class: 'sg-voucher-form-overlay',
        'aria-hidden': 'true'
    });
    const formPanel = node('div', null, {
        class: 'sg-voucher-form-panel',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'sg-voucher-form-title'
    });
    const formTop = node('div', null, {
        class: 'sg-voucher-form-header'
    });
    formTop.append(node('h2', 'Tạo Voucher toàn hệ thống (Admin)', { id: 'sg-voucher-form-title' }));
    const closeFormBtn = action('Đóng', 'button');
    closeFormBtn.className = 'sg-button-secondary';
    formTop.append(closeFormBtn);
    formPanel.append(formTop);

    const form = node('form', null, {
        class: 'sg-voucher-form'
    });
    const fCode = field(form, 'Mã voucher', 'code', { required: '', maxlength: 40, placeholder: 'VD: SPORTGO50' });
    const fName = field(form, 'Tên chương trình', 'name', { required: '', maxlength: 120, placeholder: 'Ưu đãi đặt sân toàn quốc' });
    const type = field(form, 'Loại giảm', 'discountType', {}, 'select');
    type.append(node('option', 'Số tiền cố định (VNĐ)', { value: 'fixed_amount' }), node('option', 'Phần trăm (%)', { value: 'percentage' }));
    const fVal = field(form, 'Mức giảm', 'discountValue', { type: 'number', min: 1, required: '', placeholder: 'VD: 30000' });
    const updateDiscountPlaceholder = () => {
        fVal.placeholder = type.value === 'percentage' ? 'VD: 10' : 'VD: 30000';
    };
    type.addEventListener('change', updateDiscountPlaceholder);
    updateDiscountPlaceholder();
    const fMin = field(form, 'Đơn tối thiểu', 'minOrderAmount', { type: 'number', min: 0 });
    fMin.value = '0';
    const fMax = field(form, 'Giảm tối đa (nếu %)', 'maxDiscount', { type: 'number', min: 1, placeholder: 'Tùy chọn' });
    const fLimit = field(form, 'Tổng lượt dùng', 'usageLimit', { type: 'number', min: 1, placeholder: 'Không giới hạn' });
    const fPer = field(form, 'Lượt / khách', 'perUserLimit', { type: 'number', min: 1 });
    fPer.value = '1';
    const fStart = field(form, 'Bắt đầu (Giờ VN)', 'startsAt', { type: 'datetime-local', required: '' });
    const fEnd = field(form, 'Hết hạn (Giờ VN)', 'expiresAt', { type: 'datetime-local', required: '' });

    for (const el of [fCode, fName, type, fVal, fMin, fMax, fLimit, fPer, fStart, fEnd]) {
        el.parentElement.style.flex = '1 1 210px';
        el.parentElement.style.margin = '0';
        el.style.width = '100%';
        el.style.height = '36px';
    }

    const submitWrap = node('div', null, { class: 'sg-voucher-form-actions' });
    submitWrap.append(action('+ Lưu Voucher toàn sàn'));
    form.append(submitWrap);
    formPanel.append(form);
    formCard.append(formPanel);
    container.append(formCard);

    let isFormOpen = false;
    const setFormOpen = open => {
        isFormOpen = open;
        formCard.classList.toggle('is-open', open);
        formCard.setAttribute('aria-hidden', String(!open));
        document.body.classList.toggle('sg-voucher-modal-open', open);
        if (open) window.setTimeout(() => fCode.focus(), 0);
    };
    createVoucherBtn.addEventListener('click', () => setFormOpen(true));
    closeFormBtn.addEventListener('click', () => setFormOpen(false));
    formCard.addEventListener('click', event => {
        if (event.target === formCard) setFormOpen(false);
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && isFormOpen) setFormOpen(false);
    });

    const listCard = node('section', null, { class: 'sg-portal-section' });
    container.append(listCard);

    async function loadVouchers(page = 1) {
        listCard.replaceChildren(message('Đang tải danh sách voucher...'));
        const items = await api.request(`admin/vouchers?page=${page}`, secured);
        listCard.replaceChildren(node('h2', 'Danh sách Voucher toàn hệ thống'));

        if (!items.length) {
            listCard.append(node('p', 'Chưa có voucher nào.', { class: 'sg-state' }));
            return;
        }

        const scroll = node('div', null, { class: 'sg-table-scroll' });
        const table = node('table', null, { class: 'sg-table' });
        const head = table.createTHead().insertRow();
        for (const h of ['Mã & Chương trình', 'Nguồn / Phạm vi', 'Mức giảm', 'Tiến độ dùng', 'Trạng thái thực tế', 'Thao tác']) {
            head.append(node('th', h, { scope: 'col' }));
        }
        const tbody = table.createTBody();

        for (const v of items) {
            const tr = tbody.insertRow();
            const discount = v.discountType === 'percentage' ? `${v.discountValue}%` : currency.format(v.discountValue);
            const isPlatform = !v.venue;
            const state = computeVoucherRuntimeState(v);

            const tdCode = tr.insertCell();
            tdCode.append(node('strong', v.code), node('span', v.name, { class: 'sg-venue-code' }));

            const tdScope = tr.insertCell();
            tdScope.append(node('span', isPlatform ? 'Toàn hệ thống (Admin)' : `Riêng sân: ${v.venue}`, {
                class: 'sg-scope-badge ' + (isPlatform ? 'admin' : 'host')
            }));

            tr.insertCell().textContent = discount;

            const tdProg = tr.insertCell();
            const used = Number(v.usedCount || 0);
            const limit = v.usageLimit ? Number(v.usageLimit) : null;
            const prog = node('div', null, { class: 'sg-voucher-progress' });
            prog.append(node('small', limit ? `${used} / ${limit} lượt` : `${used} lượt (Không giới hạn)`));
            if (limit) {
                const bar = node('div', null, { class: 'sg-voucher-bar' });
                bar.append(node('span', null, { style: `width:${Math.min(100, Math.round((used / limit) * 100))}%` }));
                prog.append(bar);
            }
            tdProg.append(prog);

            const tdState = tr.insertCell();
            tdState.append(node('span', state.label, { class: 'sg-venue-status ' + state.cls }));

            const btn = action(v.active ? 'Tắt mã' : 'Bật mã', 'button');
            if (v.active) btn.className = 'sg-button-danger';
            btn.addEventListener('click', async () => {
                if (!await confirmAction(`Xác nhận ${v.active ? 'tắt' : 'bật'} voucher ${v.code}?`)) return;
                await write(`admin/vouchers/${v.id}/active`, 'PUT', { active: !v.active });
                logAdminAction(v.active ? 'Tắt voucher' : 'Bật voucher', v.code);
                notice.textContent = 'Đã cập nhật trạng thái voucher.';
                await loadVouchers(page);
            });

            const detailBtn = action('Chi tiết', 'button');
            detailBtn.className = 'sg-button-secondary';
            detailBtn.addEventListener('click', () => openQuickModal(`Chi tiết voucher ${v.code}`, body => {
                const usage = v.usageLimit
                    ? `${used} / ${Number(v.usageLimit)} lượt`
                    : `${used} lượt (không giới hạn)`;
                const rows = [
                    ['Mã voucher', v.code],
                    ['Tên chương trình', v.name || '—'],
                    ['Phạm vi', isPlatform ? 'Toàn hệ thống (Admin)' : `Riêng sân: ${v.venue}`],
                    ['Trạng thái bật/tắt', v.active ? 'Đang bật' : 'Đã tắt'],
                    ['Trạng thái hiện tại', state.label],
                    ['Loại giảm giá', v.discountType === 'percentage' ? 'Phần trăm' : 'Số tiền cố định'],
                    ['Mức giảm', discount],
                    ['Đơn hàng tối thiểu', currency.format(v.minOrderAmount || 0)],
                    ['Mức giảm tối đa', v.maxDiscount ? currency.format(v.maxDiscount) : 'Không giới hạn'],
                    ['Bắt đầu', v.startsAt ? dateTime.format(new Date(v.startsAt)) : '—'],
                    ['Hết hạn', v.expiresAt ? dateTime.format(new Date(v.expiresAt)) : '—'],
                    ['Lượt sử dụng', usage],
                    ['Giới hạn mỗi khách', `${Number(v.perUserLimit || 1)} lượt`]
                ];
                const detailGrid = node('dl', null, { class: 'sg-booking-detail-grid' });
                for (const [label, value] of rows) {
                    detailGrid.append(node('dt', label), node('dd', value));
                }
                body.append(detailGrid);
            }));

            const actions = node('div', null, { class: 'sg-voucher-row-actions' });
            actions.append(detailBtn, btn);
            tr.insertCell().append(actions);
        }
        scroll.append(table);
        listCard.append(scroll);
        renderPager(listCard, page, items.length, loadVouchers);
    }

    wire(form, notice, async values => {
        const discountType = values.get('discountType');
        const discountValue = Number(values.get('discountValue'));
        const startsAt = values.get('startsAt');
        const expiresAt = values.get('expiresAt');

        if (discountType === 'percentage' && discountValue > 100) {
            throw new Error('Mức giảm theo phần trăm không được vượt quá 100%.');
        }
        if (new Date(expiresAt) <= new Date(startsAt)) {
            throw new Error('Thời gian hết hạn phải sau thời gian bắt đầu.');
        }

        const code = values.get('code').trim().toUpperCase();
        await write('admin/vouchers', 'POST', {
            venueId: null,
            code,
            name: values.get('name').trim(),
            discountType,
            discountValue,
            minOrderAmount: Number(values.get('minOrderAmount') || 0),
            maxDiscount: values.get('maxDiscount') ? Number(values.get('maxDiscount')) : null,
            usageLimit: values.get('usageLimit') ? Number(values.get('usageLimit')) : null,
            perUserLimit: Number(values.get('perUserLimit') || 1),
            startsAt: startsAt + ':00+07:00',
            expiresAt: expiresAt + ':00+07:00'
        });

        logAdminAction('Tạo voucher toàn hệ thống', code);
        notice.textContent = 'Đã tạo voucher toàn hệ thống.';
        form.reset();
        setFormOpen(false);
        await loadVouchers(1);
    });

    await loadVouchers(1);
}

/* =====================================================
   TAB 6: THÔNG TIN CÁ NHÂN & ĐỔI MẬT KHẨU
===================================================== */
async function renderSettings(container, user) {
    const header = node('div', null, { class: 'sg-host-style-header' });
    const titleBox = node('div');
    titleBox.append(
        node('p', 'TÀI KHOẢN QUẢN TRỊ', { class: 'sg-eyebrow' }),
        node('h1', 'Thông tin cá nhân')
    );
    header.append(titleBox);
    container.append(header);

    const notice = message('');
    notice.className = 'sg-portal-notice';
    container.append(notice);

    const resolvedEmail = user.email || user.Email || api.session()?.user?.email || 'admin@sportgo.vn';
    const resolvedName = user.fullName || user.FullName || 'SportGo Administrator';
    const resolvedPhone = user.phone || user.Phone || '';

    const grid = node('div', null, { class: 'sg-settings-grid' });

    const cardProfile = node('section', null, { class: 'sg-settings-card' });
    cardProfile.append(node('h3', 'Thông tin hồ sơ'));
    const formProfile = node('form', null, { class: 'sg-settings-form' });
    field(formProfile, 'Email đăng nhập', 'email', { value: resolvedEmail, readonly: '' });
    field(formProfile, 'Họ và tên', 'fullName', { required: '', maxlength: 120, value: resolvedName });
    field(formProfile, 'Số điện thoại', 'phone', {
        type: 'tel',
        maxlength: 30,
        value: resolvedPhone,
        placeholder: 'Nhập số điện thoại...'
    });
    formProfile.append(action('Lưu thay đổi'));
    cardProfile.append(formProfile);

    wire(formProfile, notice, async values => {
        await write('auth/profile', 'PUT', {
            fullName: values.get('fullName').trim(),
            phone: values.get('phone').trim() || null
        });
        logAdminAction('Cập nhật hồ sơ Admin', values.get('fullName').trim());
        notice.textContent = 'Đã cập nhật thông tin cá nhân.';
    });

    const cardPass = node('section', null, { class: 'sg-settings-card', id: 'admin-password-card' });
    cardPass.append(node('h3', 'Đổi mật khẩu'));
    const formPass = node('form', null, { class: 'sg-settings-form' });

    const currentPassInput = createPasswordField(formPass, 'Mật khẩu hiện tại', 'currentPassword', 'Nhập mật khẩu đang dùng...');
    createPasswordField(formPass, 'Mật khẩu mới (tối thiểu 8 ký tự)', 'password', 'Nhập mật khẩu mới...');
    createPasswordField(formPass, 'Nhập lại mật khẩu mới', 'confirm', 'Xác nhận mật khẩu mới...');
    formPass.append(action('Cập nhật mật khẩu'));
    cardPass.append(formPass);

    wire(formPass, notice, async values => {
        const currentPassword = values.get('currentPassword');
        const newPassword = values.get('password');
        const confirmPassword = values.get('confirm');

        if (!currentPassword) throw new Error('Vui lòng nhập mật khẩu hiện tại.');
        if (newPassword === currentPassword) throw new Error('Mật khẩu mới không được trùng với mật khẩu hiện tại.');
        if (newPassword !== confirmPassword) throw new Error('Mật khẩu nhập lại chưa khớp.');

        await write('auth/password', 'PUT', {
            currentPassword,
            password: newPassword
        });
        logAdminAction('Đổi mật khẩu quản trị', resolvedEmail);
        formPass.reset();
        notice.textContent = 'Đã đổi mật khẩu thành công.';
    });

    const cardSession = node('section', null, { class: 'sg-settings-card sg-settings-session' });
    cardSession.append(node('h3', 'Phiên đăng nhập hiện tại'));
    const outBtn = action('Đăng xuất khỏi hệ thống', 'button');
    outBtn.classList.add('sg-button-danger');
    outBtn.addEventListener('click', logoutAdmin);
    cardSession.append(
        node('p', `Đang đăng nhập với tài khoản: ${resolvedEmail} · Vai trò: Quản trị viên`, { class: 'sg-state' }),
        outBtn
    );

    grid.append(cardProfile, cardPass, cardSession);
    container.append(grid);

    if (sessionStorage.getItem('sg_admin_focus_password') === '1') {
        sessionStorage.removeItem('sg_admin_focus_password');
        cardPass.scrollIntoView({ behavior: 'smooth', block: 'center' });
        currentPassInput.focus();
    }
}

/* =====================================================
   KHỞI TẠO & CHẶN QUYỀN TRUY CẬP
===================================================== */
async function initAdmin() {
    if (!api.session()) {
        location.replace('../profile.html?view=login&return=' + encodeURIComponent('admin/index.html'));
        return;
    }

    let user;
    try {
        user = await api.request('auth/me', secured);
    } catch {
        api.save(null);
        location.replace('../profile.html?view=login');
        return;
    }

    if (user.role !== 'admin') {
        main.innerHTML = `<section class="sg-card"><h1>Không có quyền truy cập</h1><p class="sg-state">Tài khoản ${user.email || ''} không có quyền quản trị hệ thống.</p><a class="court-card-button" href="../index.html">Về trang chủ</a></section>`;
        return;
    }

    const { nav, main: workspaceMain, currentTabLabel, bellDot } = buildHostLikeShell(user);

    async function route() {
        const rawHash = location.hash.replace('#', '');
        if (rawHash === 'notifications') {
            nav.querySelectorAll('.sg-nav-item').forEach(a => a.classList.remove('active'));
            currentTabLabel.textContent = 'Thông báo quản trị';
            workspaceMain.replaceChildren();
            try {
                await renderNotifications(workspaceMain, bellDot);
            } catch (err) {
                workspaceMain.append(node('p', 'Lỗi tải thông báo: ' + err.message, { class: 'sg-state', role: 'alert' }));
            }
            return;
        }

        const currentTab = ALL_TABS.find(t => t.id === rawHash) || ALL_TABS[0];
        nav.querySelectorAll('.sg-nav-item').forEach(a => {
            a.classList.toggle('active', a.dataset.tab === currentTab.id);
        });
        currentTabLabel.textContent = currentTab.label;
        workspaceMain.replaceChildren();
        if (currentTab.id !== 'dashboard') refreshAdminBellDot(bellDot);

        try {
            if (currentTab.id === 'dashboard') await renderDashboard(workspaceMain, user, bellDot);
            else if (currentTab.id === 'users') await renderUsers(workspaceMain);
            else if (currentTab.id === 'venues') await renderVenues(workspaceMain);
            else if (currentTab.id === 'bookings') await renderBookings(workspaceMain);
            else if (currentTab.id === 'vouchers') await renderVouchers(workspaceMain);
            else if (currentTab.id === 'settings') await renderSettings(workspaceMain, user);
        } catch (err) {
            workspaceMain.append(node('p', 'Lỗi tải dữ liệu: ' + err.message, { class: 'sg-state', role: 'alert' }));
        }
    }

    window.addEventListener('hashchange', route);
    await route();
}

initAdmin();
