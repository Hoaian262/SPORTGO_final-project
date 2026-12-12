import { confirmAction } from './ui-components.js';
import { api, currency, secured, write, node, field, action, message, wire } from './live-pages.js';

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
    expired: 'Hết hạn',
    success: 'Thành công',
    failed: 'Thất bại',
    requires_review: 'Cần đối soát',
    refunded: 'Đã hoàn tiền',
    customer: 'Khách hàng',
    host: 'Chủ sân',
    admin: 'Quản trị viên'
};

const labelStatus = val => STATUS_MAP[val] || val || '—';

async function logoutAdmin() {
    try { await write('auth/logout', 'POST'); } catch {}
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
   DỰNG KHUNG SIDEBAR XANH & TOPBAR TRẮNG GIỐNG HOST
===================================================== */
function buildHostLikeShell(user) {
    const shell = node('div', null, { class: 'sg-admin-shell' });

    // 1. Sidebar xanh đậm bên trái
    const sidebar = node('aside', null, { class: 'sg-admin-sidebar' });
    const sideHeader = node('div', null, { class: 'sg-sidebar-header' });
    const brand = node('a', null, { href: '../index.html', class: 'sg-sidebar-brand' });
    brand.append(node('img', null, { src: '../images/logo-light.png', alt: 'SportGo' }));
    const toggleBtn = node('button', null, { type: 'button', class: 'sg-sidebar-toggle', 'aria-label': 'Thu gọn menu' });
    toggleBtn.append(node('i', null, { class: 'fa-solid fa-bars' }));
    toggleBtn.addEventListener('click', () => shell.classList.toggle('is-collapsed'));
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
            nav.append(link);
        }
    }

    const support = node('div', null, { class: 'sg-sidebar-support' });
    const supIcon = node('div', null, { class: 'sg-support-icon' });
    supIcon.append(node('i', null, { class: 'fa-solid fa-headset' }));
    const supText = node('div');
    supText.append(node('strong', 'Cần hỗ trợ?'), node('span', 'Liên hệ SportGo'));
    support.append(supIcon, supText);

    sidebar.append(sideHeader, nav, support);

    // 2. Vùng làm việc bên phải (Topbar trắng + Main)
    const workspace = node('div', null, { class: 'sg-admin-workspace' });
    const topbar = node('header', null, { class: 'sg-admin-topbar' });

    const crumb = node('div', null, { class: 'sg-topbar-breadcrumb' });
    const currentTabLabel = node('strong', 'Tổng quan');
    crumb.append(node('span', 'Admin'), node('i', null, { class: 'fa-solid fa-chevron-right' }), currentTabLabel);

    const topRight = node('div', null, { class: 'sg-topbar-right' });
    const bell = node('a', null, { href: '#venues', class: 'sg-topbar-bell', title: 'Địa điểm chờ duyệt' });
    const bellDot = node('span', null, { class: 'sg-bell-dot', hidden: '' });
    bell.append(node('i', null, { class: 'fa-regular fa-bell' }), bellDot);

    const userMenu = node('details', null, { class: 'sg-topbar-user' });
    const summary = node('summary');
    const initials = (user.fullName || user.email || 'AD').trim().slice(0, 2).toUpperCase();
    const avatar = node('span', initials, { class: 'sg-user-avatar' });
    const userMeta = node('span', null, { class: 'sg-user-meta' });
    userMeta.append(node('strong', user.fullName || 'Admin SportGo'), node('small', 'Quản trị viên'));
    summary.append(avatar, userMeta, node('i', null, { class: 'fa-solid fa-chevron-down', style: 'font-size:11px;color:#6E7E75;' }));

    const dropdown = node('div', null, { class: 'sg-user-dropdown' });
    const logoutBtn = node('button', 'Đăng xuất', { type: 'button' });
    logoutBtn.addEventListener('click', logoutAdmin);
    dropdown.append(
        node('a', 'Thông tin cá nhân', { href: '#settings' }),
        node('a', 'Về trang chủ SportGo', { href: '../index.html' }),
        logoutBtn
    );
    userMenu.append(summary, dropdown);

    topRight.append(bell, userMenu);
    topbar.append(crumb, topRight);

    const main = document.querySelector('main') || node('main');
    main.className = 'sg-admin-main';

    workspace.append(topbar, main);
    shell.append(sidebar, workspace);

    document.querySelector('body > header')?.remove();
    document.body.prepend(shell);

    return { nav, main, currentTabLabel, bellDot };
}

/* =====================================================
   TAB 1: TỔNG QUAN TRỰC QUAN & TƯƠNG TÁC CHI TIẾT
===================================================== */
async function renderDashboard(container, user, bellDot) {
    const header = node('div', null, { class: 'sg-host-style-header' });
    const titleBox = node('div');
    titleBox.append(
        node('p', 'CHÀO MỪNG TRỞ LẠI!', { class: 'sg-eyebrow' }),
        node('h1', 'Tổng quan hoạt động'),
        node('p', 'Bấm vào từng thẻ số liệu, cột doanh thu hoặc yêu cầu bên dưới để xem chi tiết.')
    );
    const btnGroup = node('div', null, { class: 'sg-live-form', style: 'margin:0;' });
    const printBtn = action('In báo cáo', 'button');
    printBtn.className = 'sg-button-secondary';
    printBtn.addEventListener('click', () => window.print());
    const quickBtn = action('+ Duyệt địa điểm mới', 'button');
    quickBtn.addEventListener('click', () => { location.hash = '#venues'; });
    btnGroup.append(printBtn, quickBtn);
    header.append(titleBox, btnGroup);
    container.append(header);

    const loading = message('Đang tổng hợp số liệu toàn hệ thống...');
    container.append(loading);

    const [totals, revenueRows, venues, courts] = await Promise.all([
        api.request('admin/dashboard', secured),
        api.request('admin/revenue', secured),
        api.request('admin/venues?pendingOnly=false&page=1', secured),
        api.request('admin/records/courts?page=1', secured).catch(() => [])
    ]);
    loading.remove();

    const pendingList = venues.filter(v => v.status === 'pending');
    const approvedCount = venues.filter(v => v.status === 'approved').length;
    if (bellDot) bellDot.hidden = pendingList.length === 0;

    // 1. 4 THẺ KPI BẤM VÀO XEM CHI TIẾT
    const kpiGrid = node('div', null, { class: 'sg-host-kpi-grid' });
    const cards = [
        {
            icon: 'fa-building', color: 'green', tag: 'TỔNG ĐỊA ĐIỂM',
            value: totals.venues ?? venues.length,
            sub: `${approvedCount} đã duyệt · ${pendingList.length} chờ duyệt`,
            cta: 'Xem danh sách địa điểm →',
            onClick: () => { location.hash = '#venues'; }
        },
        {
            icon: 'fa-circle-check', color: 'lime', tag: 'TỔNG SỐ SÂN',
            value: totals.courts ?? courts.length,
            sub: 'Sân thể thao con đang khai thác',
            cta: 'Xem phân bổ sân con →',
            onClick: () => {
                sessionStorage.setItem('sg_admin_venues_mode', 'courts');
                location.hash = '#venues';
            }
        },
        {
            icon: 'fa-calendar-check', color: 'blue', tag: 'TỔNG LƯỢT ĐẶT',
            value: totals.bookings ?? 0,
            sub: 'Đơn đặt sân phát sinh toàn sàn',
            cta: 'Mở danh sách đơn đặt →',
            onClick: () => { location.hash = '#bookings'; }
        },
        {
            icon: 'fa-coins', color: 'amber', tag: 'DOANH THU',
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

    // 2. HÀNG GIỮA: BIỂU ĐỒ CỘT DOANH THU + PHÂN BỔ MÔN THỂ THAO
    const split = node('div', null, { class: 'sg-dashboard-split' });

    const revCard = node('section', null, { class: 'sg-card' });
    revCard.append(node('h2', 'Biểu đồ doanh thu 6 tháng (Bấm vào cột để xem chi tiết)'));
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
    if (!courts.length) {
        sportCard.append(node('p', 'Chưa có dữ liệu sân con.', { class: 'sg-state' }));
    } else {
        const countsBySport = {};
        for (const c of courts) {
            const sp = c.sport || 'Khác';
            countsBySport[sp] = (countsBySport[sp] || 0) + 1;
        }
        const sortedSports = Object.entries(countsBySport).sort((a, b) => b[1] - a[1]);
        const shareList = node('div', null, { class: 'sg-sport-share-list' });
        for (const [sportName, count] of sortedSports) {
            const pct = Math.round((count / courts.length) * 100);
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

    // 3. HÀNG DƯỚI: YÊU CẦU KIỂM DUYỆT ĐỊA ĐIỂM (BẤM XEM & DUYỆT NHANH)
    const pendingCard = node('section', null, { class: 'sg-portal-section' });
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
    container.append(pendingCard);
}

/* =====================================================
   TAB 2: QUẢN LÝ NGƯỜI DÙNG (USER + HOST)
===================================================== */
async function renderUsers(container) {
    const header = node('div', null, { class: 'sg-host-style-header' });
    const titleBox = node('div');
    titleBox.append(
        node('p', 'HỆ THỐNG TÀI KHOẢN', { class: 'sg-eyebrow' }),
        node('h1', 'Quản lý người dùng (User & Host)'),
        node('p', 'Tra cứu, phân loại vai trò và khóa/mở khóa tài khoản vi phạm.')
    );
    header.append(titleBox);
    container.append(header);

    const notice = message('');
    notice.className = 'sg-portal-notice';
    container.append(notice);

    const filterBox = node('div', null, { class: 'sg-venue-filters' });
    const searchInput = field(filterBox, 'Tìm tên người dùng', 'q', { type: 'search', placeholder: 'Nhập tên hiển thị...' });
    const roleSelect = field(filterBox, 'Vai trò', 'role', {}, 'select');
    for (const [val, text] of [['all', 'Tất cả vai trò'], ['customer', 'Khách hàng (User)'], ['host', 'Chủ sân (Host)']]) {
        roleSelect.append(node('option', text, { value: val }));
    }
    const statusSelect = field(filterBox, 'Trạng thái', 'active', {}, 'select');
    for (const [val, text] of [['all', 'Tất cả'], ['true', 'Đang hoạt động'], ['false', 'Đã bị khóa']]) {
        statusSelect.append(node('option', text, { value: val }));
    }
    container.append(filterBox);

    const wrap = node('div');
    container.append(wrap);

    let page = 1;
    let data = [];

    function renderTable() {
        const kw = searchInput.value.trim().toLowerCase();
        const roleVal = roleSelect.value;
        const activeVal = statusSelect.value;

        const filtered = data.filter(u => {
            if (kw && !String(u.name || '').toLowerCase().includes(kw)) return false;
            if (roleVal !== 'all' && u.role !== roleVal) return false;
            if (activeVal !== 'all' && String(Boolean(u.active)) !== activeVal) return false;
            return true;
        });

        wrap.replaceChildren();
        if (!filtered.length) {
            wrap.append(node('p', 'Không tìm thấy tài khoản phù hợp.', { class: 'sg-state' }));
            return;
        }

        const scroll = node('div', null, { class: 'sg-table-scroll' });
        const table = node('table', null, { class: 'sg-table' });
        const head = table.createTHead().insertRow();
        for (const h of ['Tên tài khoản', 'Vai trò', 'Trạng thái', 'Thao tác']) head.append(node('th', h, { scope: 'col' }));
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
   TAB 3: QUẢN LÝ SÂN THỰC TẾ (LỌC KHU VỰC, MÔN, ĐÁNH GIÁ)
===================================================== */
async function renderVenues(container) {
    const header = node('div', null, { class: 'sg-host-style-header' });
    const titleBox = node('div');
    titleBox.append(
        node('p', 'QUẢN LÝ & KIỂM DUYỆT CƠ SỞ', { class: 'sg-eyebrow' }),
        node('h1', 'Quản lý sân toàn hệ thống'),
        node('p', 'Phân loại và kiểm duyệt địa điểm theo khu vực, môn thể thao, mức đánh giá và trạng thái hoạt động.')
    );
    header.append(titleBox);
    container.append(header);

    const notice = message('');
    notice.className = 'sg-portal-notice';
    container.append(notice);

    const modeBar = node('div', null, { class: 'sg-live-form' });
    const btnVenues = action('Địa điểm & Kiểm duyệt', 'button');
    const btnCourts = action('Danh sách sân con', 'button');
    const btnReviews = action('Kiểm duyệt đánh giá', 'button');
    [btnVenues, btnCourts, btnReviews].forEach(b => { b.className = 'sg-button-secondary'; });
    modeBar.append(btnVenues, btnCourts, btnReviews);
    container.append(modeBar);

    const workspace = node('div');
    container.append(workspace);

    workspace.replaceChildren(message('Đang đồng bộ dữ liệu địa điểm, sân con và đánh giá...'));
    const [venuesRaw, courtsRaw, reviewsRaw] = await Promise.all([
        api.request('admin/venues?pendingOnly=false&page=1', secured),
        api.request('admin/records/courts?page=1', secured).catch(() => []),
        api.request('admin/records/reviews?page=1', secured).catch(() => [])
    ]);

    const enrichedVenues = venuesRaw.map(v => {
        const subCourts = courtsRaw.filter(c => String(c.venue || '').toLowerCase() === String(v.name || '').toLowerCase());
        const sports = [...new Set(subCourts.map(c => c.sport).filter(Boolean))];
        const venueReviews = reviewsRaw.filter(r => String(r.venue || '').toLowerCase() === String(v.name || '').toLowerCase());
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

    async function showVenuesView() {
        [btnVenues, btnCourts, btnReviews].forEach(b => b.classList.remove('active'));
        btnVenues.classList.add('active');

        const allDistricts = [...new Set(enrichedVenues.map(v => v.district))].sort((a, b) => a.localeCompare(b, 'vi'));
        const allSports = [...new Set(enrichedVenues.flatMap(v => v.sports))].sort((a, b) => a.localeCompare(b, 'vi'));

        const chipsBar = node('div', null, { class: 'sg-venue-chips' });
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

        const toolbar = node('div', null, { class: 'sg-venue-toolbar' });
        const searchInput = field(toolbar, 'Tìm tên / địa chỉ', 'q', { type: 'search', placeholder: 'Nhập tên sân, đường...' });

        const districtSelect = field(toolbar, 'Khu vực / Quận', 'district', {}, 'select');
        districtSelect.append(node('option', 'Tất cả khu vực', { value: 'all' }));
        for (const d of allDistricts) districtSelect.append(node('option', d, { value: d }));

        const sportSelect = field(toolbar, 'Môn thể thao', 'sport', {}, 'select');
        sportSelect.append(node('option', 'Tất cả môn', { value: 'all' }));
        for (const s of allSports) sportSelect.append(node('option', s, { value: s }));

        const ratingSelect = field(toolbar, 'Đánh giá sao', 'rating', {}, 'select');
        for (const [val, txt] of [
            ['all', 'Mọi đánh giá'],
            ['4.5', 'Từ 4.5 ★ trở lên'],
            ['4', 'Từ 4.0 ★ trở lên'],
            ['0', 'Chưa có đánh giá']
        ]) {
            ratingSelect.append(node('option', txt, { value: val }));
        }

        const sortSelect = field(toolbar, 'Sắp xếp theo', 'sort', {}, 'select');
        for (const [val, txt] of [
            ['pending_first', 'Ưu tiên chờ duyệt'],
            ['rating_desc', 'Đánh giá cao nhất'],
            ['courts_desc', 'Nhiều sân con nhất'],
            ['name_asc', 'Tên A → Z']
        ]) {
            sortSelect.append(node('option', txt, { value: val }));
        }

        const resetBtn = action('Đặt lại', 'button');
        resetBtn.className = 'sg-button-secondary';
        toolbar.append(resetBtn);

        const presetSport = sessionStorage.getItem('sg_admin_filter_sport');
        if (presetSport && allSports.includes(presetSport)) {
            sportSelect.value = presetSport;
            sessionStorage.removeItem('sg_admin_filter_sport');
        }

        const summaryLine = node('p', '', { style: 'margin:0 0 10px;font-size:13px;color:#6E7E75;font-weight:600;' });
        const tableWrap = node('div');
        workspace.replaceChildren(chipsBar, toolbar, summaryLine, tableWrap);

        function drawTable() {
            const kw = searchInput.value.trim().toLowerCase();
            const distVal = districtSelect.value;
            const sportVal = sportSelect.value;
            const ratingVal = ratingSelect.value;
            const sortVal = sortSelect.value;

            let list = enrichedVenues.filter(v => {
                if (activeStatus !== 'all' && v.status !== activeStatus) return false;
                if (kw && !`${v.name} ${v.address} ${v.district}`.toLowerCase().includes(kw)) return false;
                if (distVal !== 'all' && v.district !== distVal) return false;
                if (sportVal !== 'all' && !v.sports.includes(sportVal)) return false;
                if (ratingVal === '4.5' && v.avgRating < 4.5) return false;
                if (ratingVal === '4' && v.avgRating < 4.0) return false;
                if (ratingVal === '0' && v.reviewCount > 0) return false;
                return true;
            });

            list.sort((a, b) => {
                if (sortVal === 'rating_desc') return b.avgRating - a.avgRating;
                if (sortVal === 'courts_desc') return b.subCourts.length - a.subCourts.length;
                if (sortVal === 'name_asc') return String(a.name).localeCompare(String(b.name), 'vi');
                const rank = { pending: 0, rejected: 1, draft: 2, approved: 3 };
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

                const toggleSubBtn = action(`Sân con (${v.subCourts.length})`, 'button');
                toggleSubBtn.className = 'sg-button-secondary';

                form.append(okBtn, noBtn, toggleSubBtn);
                tdAct.append(form);

                toggleSubBtn.addEventListener('click', () => {
                    const nextRow = tr.nextElementSibling;
                    if (nextRow && nextRow.classList.contains('sg-subcourts-drawer')) {
                        nextRow.remove();
                        return;
                    }
                    const drawer = tbody.insertRow(tr.rowIndex);
                    drawer.className = 'sg-subcourts-drawer';
                    const cell = drawer.insertCell();
                    cell.colSpan = 5;
                    if (!v.subCourts.length) {
                        cell.textContent = 'Địa điểm này chưa tạo sân con nào.';
                    } else {
                        cell.innerHTML = `<strong>Danh sách sân con tại ${v.name}:</strong> ` +
                            v.subCourts.map(sc => `${sc.name} (${sc.sport || '—'} · ${sc.active ? 'Đang mở' : 'Tạm ngưng'})`).join(' | ');
                    }
                });

                wire(form, notice, async (values, submitter) => {
                    const approve = submitter?.value === 'approve';
                    if (!await confirmAction(`Xác nhận ${approve ? 'DUYỆT' : 'TỪ CHỐI'} địa điểm "${v.name}"?`)) {
                        notice.textContent = '';
                        return;
                    }
                    await write(`admin/venues/${v.id}/review`, 'POST', { approve, reason: values.get('reason') });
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
        [btnVenues, btnCourts, btnReviews].forEach(b => b.classList.remove('active'));
        btnCourts.classList.add('active');
        if (!courtsRaw.length) {
            workspace.replaceChildren(node('p', 'Chưa có dữ liệu sân con.', { class: 'sg-state' }));
            return;
        }
        const scroll = node('div', null, { class: 'sg-table-scroll' });
        const table = node('table', null, { class: 'sg-table' });
        const head = table.createTHead().insertRow();
        for (const h of ['Tên sân con', 'Thuộc địa điểm', 'Môn thể thao', 'Trạng thái']) head.append(node('th', h, { scope: 'col' }));
        const tbody = table.createTBody();
        for (const c of courtsRaw) {
            const tr = tbody.insertRow();
            tr.append(
                node('td', c.name || '—'),
                node('td', c.venue || '—'),
                node('td', c.sport || '—'),
                node('td', c.active ? 'Đang hoạt động' : 'Tạm ngưng')
            );
        }
        scroll.append(table);
        workspace.replaceChildren(scroll);
    }

    async function showReviewsView() {
        [btnVenues, btnCourts, btnReviews].forEach(b => b.classList.remove('active'));
        btnReviews.classList.add('active');
        if (!reviewsRaw.length) {
            workspace.replaceChildren(node('p', 'Chưa có đánh giá nào trên hệ thống.', { class: 'sg-state' }));
            return;
        }
        const scroll = node('div', null, { class: 'sg-table-scroll' });
        const table = node('table', null, { class: 'sg-table' });
        const head = table.createTHead().insertRow();
        for (const h of ['Địa điểm', 'Số sao', 'Nội dung bình luận', 'Hiển thị', 'Thao tác']) head.append(node('th', h, { scope: 'col' }));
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
    }
}

/* =====================================================
   TAB 4: QUẢN LÝ LỊCH ĐẶT SÂN & THANH TOÁN
===================================================== */
async function renderBookings(container) {
    const header = node('div', null, { class: 'sg-host-style-header' });
    const titleBox = node('div');
    titleBox.append(
        node('p', 'GIÁM SÁT GIAO DỊCH', { class: 'sg-eyebrow' }),
        node('h1', 'Quản lý lịch đặt sân & Thanh toán'),
        node('p', 'Theo dõi toàn bộ đơn đặt sân phát sinh và đối chiếu lịch sử thanh toán.')
    );
    header.append(titleBox);
    container.append(header);

    const modeBar = node('div', null, { class: 'sg-live-form' });
    const btnBookings = action('Đơn đặt sân (Bookings)', 'button');
    const btnPayments = action('Lịch sử thanh toán (Payments)', 'button');
    btnBookings.className = 'sg-button-secondary active';
    btnPayments.className = 'sg-button-secondary';
    modeBar.append(btnBookings, btnPayments);
    container.append(modeBar);

    const workspace = node('div');
    container.append(workspace);

    function openDetail(id) {
        openQuickModal('Chi tiết đơn đặt sân', body => {
            body.append(message('Đang tải chi tiết...'));
            api.request('bookings/' + encodeURIComponent(id), secured).then(b => {
                const grid = node('dl', null, { class: 'sg-booking-detail-grid' });
                for (const [k, v] of [
                    ['Mã đơn', b.bookingCode],
                    ['Địa điểm', b.venueName],
                    ['Trạng thái đơn', labelStatus(b.status)],
                    ['Trạng thái thanh toán', labelStatus(b.paymentStatus)],
                    ['Tổng tiền', currency.format(b.totalAmount || 0)],
                    ['Ghi chú', b.notes || 'Không có']
                ]) {
                    grid.append(node('dt', k), node('dd', v || '—'));
                }
                body.replaceChildren(grid);
            }).catch(err => body.replaceChildren(node('p', err.message, { class: 'sg-state' })));
        });
    }

    async function showBookings(page = 1) {
        btnBookings.classList.add('active');
        btnPayments.classList.remove('active');
        workspace.replaceChildren(message('Đang tải đơn đặt sân...'));
        const rows = await api.request(`admin/records/bookings?page=${page}`, secured);
        if (!rows.length) {
            workspace.replaceChildren(node('p', 'Chưa có đơn đặt sân nào.', { class: 'sg-state' }));
            return;
        }
        const scroll = node('div', null, { class: 'sg-table-scroll' });
        const table = node('table', null, { class: 'sg-table' });
        const head = table.createTHead().insertRow();
        for (const h of ['Mã đơn', 'Địa điểm', 'Trạng thái', 'Số tiền', 'Chi tiết']) head.append(node('th', h, { scope: 'col' }));
        const tbody = table.createTBody();
        for (const r of rows) {
            const tr = tbody.insertRow();
            tr.append(
                node('td', r.code || '—'),
                node('td', r.venue || '—'),
                node('td', null),
                node('td', currency.format(r.amount || 0))
            );
            tr.children[2].append(node('span', labelStatus(r.status), {
                class: 'sg-venue-status ' + (r.status === 'confirmed' || r.status === 'completed' ? 'approved' : 'pending')
            }));
            const btn = action('Xem đơn', 'button');
            btn.addEventListener('click', () => openDetail(r.id));
            tr.insertCell().append(btn);
        }
        scroll.append(table);
        workspace.replaceChildren(scroll);
        renderPager(workspace, page, rows.length, showBookings);
    }

    async function showPayments(page = 1) {
        btnPayments.classList.add('active');
        btnBookings.classList.remove('active');
        workspace.replaceChildren(message('Đang tải lịch sử thanh toán...'));
        const rows = await api.request(`admin/records/payments?page=${page}`, secured);
        if (!rows.length) {
            workspace.replaceChildren(node('p', 'Chưa có giao dịch thanh toán nào.', { class: 'sg-state' }));
            return;
        }
        const scroll = node('div', null, { class: 'sg-table-scroll' });
        const table = node('table', null, { class: 'sg-table' });
        const head = table.createTHead().insertRow();
        for (const h of ['Mã giao dịch', 'Mã đơn', 'Cổng thanh toán', 'Trạng thái', 'Số tiền']) head.append(node('th', h, { scope: 'col' }));
        const tbody = table.createTBody();
        for (const r of rows) {
            const tr = tbody.insertRow();
            tr.append(
                node('td', r.reference || '—'),
                node('td', r.booking || '—'),
                node('td', r.provider || 'VNPay'),
                node('td', labelStatus(r.status)),
                node('td', currency.format(r.amount || 0))
            );
        }
        scroll.append(table);
        workspace.replaceChildren(scroll);
        renderPager(workspace, page, rows.length, showPayments);
    }

    btnBookings.addEventListener('click', () => showBookings(1));
    btnPayments.addEventListener('click', () => showPayments(1));
    await showBookings(1);
}

/* =====================================================
   TAB 5: QUẢN LÝ VOUCHER TOÀN HỆ THỐNG
===================================================== */
async function renderVouchers(container) {
    const header = node('div', null, { class: 'sg-host-style-header' });
    const titleBox = node('div');
    titleBox.append(
        node('p', 'KHUYẾN MÃI TOÀN SÀN', { class: 'sg-eyebrow' }),
        node('h1', 'Quản lý Voucher'),
        node('p', 'Tạo và điều phối mã giảm giá áp dụng trên toàn bộ hệ thống SportGo.')
    );
    header.append(titleBox);
    container.append(header);

    const notice = message('');
    notice.className = 'sg-portal-notice';
    container.append(notice);

    const formCard = node('section', null, { class: 'sg-card' });
    formCard.append(node('h2', 'Tạo Voucher toàn hệ thống'));
    const form = node('form', null, { class: 'sg-live-form' });
    field(form, 'Mã voucher', 'code', { required: '', maxlength: 40, placeholder: 'VD: SPORTGO50' });
    field(form, 'Tên chương trình', 'name', { required: '', maxlength: 120, placeholder: 'Ưu đãi đặt sân' });
    const type = field(form, 'Loại giảm', 'discountType', {}, 'select');
    type.append(node('option', 'Số tiền cố định (VNĐ)', { value: 'fixed_amount' }), node('option', 'Phần trăm (%)', { value: 'percentage' }));
    field(form, 'Mức giảm', 'discountValue', { type: 'number', min: 1, required: '' });
    field(form, 'Đơn tối thiểu', 'minOrderAmount', { type: 'number', min: 0 }).value = '0';
    field(form, 'Giảm tối đa (nếu %)', 'maxDiscount', { type: 'number', min: 1 });
    field(form, 'Tổng lượt dùng', 'usageLimit', { type: 'number', min: 1 });
    field(form, 'Lượt / khách', 'perUserLimit', { type: 'number', min: 1 }).value = '1';
    field(form, 'Bắt đầu (Giờ VN)', 'startsAt', { type: 'datetime-local', required: '' });
    field(form, 'Hết hạn (Giờ VN)', 'expiresAt', { type: 'datetime-local', required: '' });
    form.append(action('+ Tạo Voucher'));
    formCard.append(form);
    container.append(formCard);

    const listCard = node('section', null, { class: 'sg-portal-section' });
    container.append(listCard);

    async function loadVouchers(page = 1) {
        listCard.replaceChildren(message('Đang tải danh sách voucher...'));
        const items = await api.request(`admin/vouchers?page=${page}`, secured);
        listCard.replaceChildren(node('h2', 'Danh sách Voucher hiện có'));
        if (!items.length) {
            listCard.append(node('p', 'Chưa có voucher nào.', { class: 'sg-state' }));
            return;
        }
        const scroll = node('div', null, { class: 'sg-table-scroll' });
        const table = node('table', null, { class: 'sg-table' });
        const head = table.createTHead().insertRow();
        for (const h of ['Mã', 'Tên chương trình', 'Phạm vi', 'Mức giảm', 'Trạng thái', 'Thao tác']) head.append(node('th', h, { scope: 'col' }));
        const tbody = table.createTBody();
        for (const v of items) {
            const tr = tbody.insertRow();
            const discount = v.discountType === 'percentage' ? `${v.discountValue}%` : currency.format(v.discountValue);
            tr.append(
                node('td', v.code),
                node('td', v.name),
                node('td', v.venue || 'Toàn hệ thống'),
                node('td', discount),
                node('td', v.active ? 'Đang bật' : 'Đã tắt')
            );
            const btn = action(v.active ? 'Tắt mã' : 'Bật mã', 'button');
            if (v.active) btn.classList.add('sg-button-danger');
            btn.addEventListener('click', async () => {
                if (!await confirmAction(`Xác nhận ${v.active ? 'tắt' : 'bật'} voucher ${v.code}?`)) return;
                await write(`admin/vouchers/${v.id}/active`, 'PUT', { active: !v.active });
                notice.textContent = 'Đã cập nhật trạng thái voucher.';
                await loadVouchers(page);
            });
            tr.insertCell().append(btn);
        }
        scroll.append(table);
        listCard.append(scroll);
        renderPager(listCard, page, items.length, loadVouchers);
    }

    wire(form, notice, async values => {
        await write('admin/vouchers', 'POST', {
            venueId: null,
            code: values.get('code').trim().toUpperCase(),
            name: values.get('name').trim(),
            discountType: values.get('discountType'),
            discountValue: Number(values.get('discountValue')),
            minOrderAmount: Number(values.get('minOrderAmount') || 0),
            maxDiscount: values.get('maxDiscount') ? Number(values.get('maxDiscount')) : null,
            usageLimit: values.get('usageLimit') ? Number(values.get('usageLimit')) : null,
            perUserLimit: Number(values.get('perUserLimit') || 1),
            startsAt: values.get('startsAt') + ':00+07:00',
            expiresAt: values.get('expiresAt') + ':00+07:00'
        });
        notice.textContent = 'Đã tạo voucher toàn hệ thống.';
        form.reset();
        await loadVouchers(1);
    });

    await loadVouchers(1);
}

/* =====================================================
   TAB 6: THÔNG TIN CÁ NHÂN & CÀI ĐẶT TÀI KHOẢN
===================================================== */
async function renderSettings(container, user) {
    const header = node('div', null, { class: 'sg-host-style-header' });
    const titleBox = node('div');
    titleBox.append(
        node('p', 'TÀI KHOẢN QUẢN TRỊ', { class: 'sg-eyebrow' }),
        node('h1', 'Thông tin cá nhân'),
        node('p', 'Cập nhật hồ sơ định danh và bảo mật mật khẩu đăng nhập hệ thống.')
    );
    header.append(titleBox);
    container.append(header);

    const notice = message('');
    notice.className = 'sg-portal-notice';
    container.append(notice);

    const grid = node('div', null, { class: 'sg-settings-grid' });

    const cardProfile = node('section', null, { class: 'sg-settings-card' });
    cardProfile.append(node('h3', 'Thông tin hồ sơ'));
    const formProfile = node('form', null, { class: 'sg-settings-form' });
    field(formProfile, 'Email đăng nhập', 'email', { value: user.email || '', readonly: '' });
    field(formProfile, 'Họ và tên', 'fullName', { required: '', maxlength: 120, value: user.fullName || '' });
    field(formProfile, 'Số điện thoại', 'phone', { type: 'tel', maxlength: 30, value: user.phone || '' });
    formProfile.append(action('Lưu thay đổi'));
    cardProfile.append(formProfile);
    wire(formProfile, notice, async values => {
        await write('auth/profile', 'PUT', {
            fullName: values.get('fullName').trim(),
            phone: values.get('phone').trim() || null
        });
        notice.textContent = 'Đã cập nhật thông tin cá nhân.';
    });

    const cardPass = node('section', null, { class: 'sg-settings-card' });
    cardPass.append(node('h3', 'Đổi mật khẩu'));
    const formPass = node('form', null, { class: 'sg-settings-form' });
    field(formPass, 'Mật khẩu mới (tối thiểu 8 ký tự)', 'password', { type: 'password', required: '', minlength: 8 });
    field(formPass, 'Nhập lại mật khẩu mới', 'confirm', { type: 'password', required: '', minlength: 8 });
    formPass.append(action('Cập nhật mật khẩu'));
    cardPass.append(formPass);
    wire(formPass, notice, async values => {
        if (values.get('password') !== values.get('confirm')) throw new Error('Mật khẩu nhập lại chưa khớp.');
        await write('auth/password', 'PUT', { password: values.get('password') });
        formPass.reset();
        notice.textContent = 'Đã đổi mật khẩu thành công.';
    });

    const cardSession = node('section', null, { class: 'sg-settings-card sg-settings-session' });
    cardSession.append(node('h3', 'Phiên đăng nhập hiện tại'));
    const outBtn = action('Đăng xuất khỏi hệ thống', 'button');
    outBtn.classList.add('sg-button-danger');
    outBtn.addEventListener('click', logoutAdmin);
    cardSession.append(node('p', `Đang đăng nhập với tài khoản: ${user.email} · Vai trò: Quản trị viên`, { class: 'sg-state' }), outBtn);

    grid.append(cardProfile, cardPass, cardSession);
    container.append(grid);
}

/* =====================================================
   KHỞI TẠO & CHẶN QUYỀN TRUY CẬP
===================================================== */
async function initAdmin() {
    const main = document.querySelector('main');
    if (!api.session()) {
        main.innerHTML = `<section class="sg-card"><h1>Quản trị SportGo</h1><p class="sg-state">Vui lòng đăng nhập bằng tài khoản Admin để truy cập.</p><a class="court-card-button" href="../profile.html?view=login">Đăng nhập ngay</a></section>`;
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
        main.innerHTML = `<section class="sg-card"><h1>Không có quyền truy cập</h1><p class="sg-state">Tài khoản ${user.email} không có quyền quản trị hệ thống.</p><a class="court-card-button" href="../index.html">Về trang chủ</a></section>`;
        return;
    }

    const { nav, main: workspaceMain, currentTabLabel, bellDot } = buildHostLikeShell(user);

    async function route() {
        const rawHash = location.hash.replace('#', '');
        const currentTab = ALL_TABS.find(t => t.id === rawHash) || ALL_TABS[0];

        nav.querySelectorAll('.sg-nav-item').forEach(a => {
            a.classList.toggle('active', a.dataset.tab === currentTab.id);
        });
        currentTabLabel.textContent = currentTab.label;

        workspaceMain.replaceChildren();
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