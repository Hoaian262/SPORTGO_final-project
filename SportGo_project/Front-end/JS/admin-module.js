import { confirmAction } from './ui-components.js';
import { api, currency, dateTime, secured, write, node, field, action, message, link, wire, run } from './live-pages.js';

const TABS = [
    { id: 'dashboard', label: 'Dashboard', icon: 'fa-chart-line' },
    { id: 'users', label: 'Quản lý người dùng', icon: 'fa-users' },
    { id: 'venues', label: 'Kiểm duyệt địa điểm & sân', icon: 'fa-map-location-dot' },
    { id: 'bookings', label: 'Quản lý đặt sân', icon: 'fa-calendar-check' },
    { id: 'vouchers', label: 'Quản lý Voucher', icon: 'fa-ticket' },
    { id: 'reviews', label: 'Kiểm duyệt đánh giá', icon: 'fa-star-half-stroke' },
    { id: 'settings', label: 'Cài đặt tài khoản', icon: 'fa-gear' }
];

const STATUS_LABELS = {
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

const formatStatus = val => STATUS_LABELS[val] || val || '—';

async function logoutAdmin() {
    try { await write('auth/logout', 'POST'); } catch {}
    api.save(null);
    location.replace('../profile.html?view=login');
}

function buildShell(user) {
    const topbar = node('header', null, { class: 'sg-portal-topbar' });
    const brand = node('a', null, { href: '../index.html', class: 'sg-portal-brand' });
    brand.append(node('img', null, { src: '../images/logo-light.png', alt: 'SportGo' }));

    const badge = node('span', 'ADMIN', { class: 'sg-badge' });
    const account = node('details', null, { class: 'sg-portal-account' });
    account.append(
        node('summary', user.fullName || user.email || 'Quản trị viên'),
        node('a', 'Về trang chủ SportGo', { href: '../index.html' }),
        node('a', 'Cài đặt tài khoản', { href: '#settings' })
    );
    const logoutBtn = node('button', 'Đăng xuất', { type: 'button', class: 'sg-account-logout' });
    logoutBtn.addEventListener('click', logoutAdmin);
    account.append(logoutBtn);

    topbar.append(brand, badge, account);
    document.querySelector('body > header')?.replaceWith(topbar);

    const main = document.getElementById('portal-main');
    const frame = node('div', null, { class: 'sg-portal-frame' });
    const sidebar = node('details', null, { class: 'sg-portal-sidebar', open: '' });
    sidebar.append(node('summary', 'Menu quản trị'));
    const nav = node('nav', null, { class: 'sg-portal-nav', 'aria-label': 'Menu quản trị' });

    for (const tab of TABS) {
        const item = node('a', null, { href: '#' + tab.id, 'data-tab': tab.id });
        item.append(node('i', null, { class: 'fa-solid ' + tab.icon, style: 'margin-right:9px;width:15px;' }), document.createTextNode(tab.label));
        nav.append(item);
    }
    sidebar.append(nav);

    const content = node('section', null, { class: 'sg-portal-content detail-section' });
    main.replaceChildren(content);
    main.before(frame);
    frame.append(sidebar, main);

    return { nav, content };
}

/* =====================================================
   TAB 1: DASHBOARD TỔNG QUAN & DOANH THU
===================================================== */
async function renderDashboard(container, user) {
    const today = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'full', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
    const intro = node('div', null, { class: 'sg-dashboard-intro' });
    const introText = node('div');
    introText.append(
        node('p', 'HỆ THỐNG QUẢN TRỊ SPORTGO', { class: 'sg-eyebrow' }),
        node('h2', 'Xin chào, ' + (user.fullName || 'Quản trị viên')),
        node('p', 'Theo dõi toàn bộ hoạt động đặt sân, kiểm duyệt đối tác và doanh thu hệ thống.')
    );
    intro.append(introText, node('span', today, { class: 'sg-dashboard-date' }));
    container.append(intro);

    const status = message('Đang tải dữ liệu tổng quan...');
    container.append(status);

    const [totals, revenueRows, pendingVenues] = await Promise.all([
        api.request('admin/dashboard', secured),
        api.request('admin/revenue', secured),
        api.request('admin/venues?page=1', secured)
    ]);
    status.remove();

    const kpis = node('dl', null, { class: 'sg-kpis' });
    const kpiData = [
        ['Tổng địa điểm', totals.venues ?? 0],
        ['Tổng sân thể thao', totals.courts ?? 0],
        ['Tổng đơn đặt sân', totals.bookings ?? 0],
        ['Doanh thu thành công', currency.format(totals.successfulPayments ?? 0)]
    ];
    for (const [label, val] of kpiData) {
        const card = node('div', null, { class: 'sg-card sg-admin-kpi' });
        card.append(node('dt', label), node('dd', String(val)));
        kpis.append(card);
    }
    container.append(kpis);

    // Biểu đồ cột doanh thu 6 tháng
    const revSection = node('section', null, { class: 'sg-card sg-overview-revenue' });
    revSection.append(node('h2', 'Doanh thu giao dịch thành công (6 tháng gần nhất)'));
    if (!revenueRows.length) {
        revSection.append(node('p', 'Chưa có dữ liệu doanh thu.', { class: 'sg-state' }));
    } else {
        const cols = node('div', null, { class: 'sg-revenue-columns' });
        const maxRev = Math.max(1, ...revenueRows.map(r => r.revenue || 0));
        for (const item of revenueRows) {
            const col = node('div', null, { class: 'sg-revenue-column' });
            const pct = Math.max(3, Math.round(((item.revenue || 0) / maxRev) * 100));
            const track = node('div', null, { class: 'sg-revenue-track' });
            track.append(node('div', null, { class: 'sg-revenue-bar', style: `height:${pct}%` }));
            col.append(
                node('span', currency.format(item.revenue || 0), { class: 'sg-revenue-amount' }),
                track,
                node('strong', item.month),
                node('small', (item.transactions || 0) + ' giao dịch')
            );
            cols.append(col);
        }
        revSection.append(cols);
    }
    container.append(revSection);

    // Khối việc cần xử lý ngay (Địa điểm chờ duyệt)
    const attention = node('section', null, { class: 'sg-card sg-overview-attention' });
    attention.append(node('h2', 'Yêu cầu kiểm duyệt đang chờ xử lý'));
    const pendingOnly = pendingVenues.filter(v => v.status === 'pending');
    if (!pendingOnly.length) {
        attention.append(node('p', 'Hiện không có địa điểm mới nào chờ phê duyệt.', { class: 'sg-state' }));
    } else {
        const list = node('div', null, { class: 'sg-attention-list' });
        for (const v of pendingOnly.slice(0, 5)) {
            const item = node('div', null, { class: 'sg-attention-item' });
            const info = node('div');
            info.append(node('strong', v.name), node('span', v.address), node('small', 'Mã đường dẫn: ' + (v.slug || '—')));
            const goBtn = action('Đi tới duyệt', 'button');
            goBtn.addEventListener('click', () => { location.hash = '#venues'; });
            item.append(info, goBtn);
            list.append(item);
        }
        attention.append(list);
    }
    container.append(attention);
}

/* =====================================================
   TAB 2: QUẢN LÝ NGƯỜI DÙNG (USER + HOST)
===================================================== */
async function renderUsers(container) {
    container.append(node('h1', 'Quản lý người dùng & Chủ sân'));
    const notice = message('');
    notice.className = 'sg-portal-notice';
    container.append(notice);

    const filterBox = node('div', null, { class: 'sg-venue-filters' });
    const searchInput = field(filterBox, 'Tìm kiếm', 'q', { type: 'search', placeholder: 'Nhập tên tài khoản...' });
    const roleSelect = field(filterBox, 'Vai trò', 'role', {}, 'select');
    for (const [val, text] of [['all', 'Tất cả vai trò'], ['customer', 'Khách hàng (User)'], ['host', 'Chủ sân (Host)']]) {
        roleSelect.append(node('option', text, { value: val }));
    }
    const statusSelect = field(filterBox, 'Trạng thái', 'active', {}, 'select');
    for (const [val, text] of [['all', 'Tất cả trạng thái'], ['true', 'Đang hoạt động'], ['false', 'Đã vô hiệu hóa']]) {
        statusSelect.append(node('option', text, { value: val }));
    }
    const reloadBtn = action('Tải lại', 'button');
    filterBox.append(reloadBtn);
    container.append(filterBox);

    const tableWrap = node('div');
    container.append(tableWrap);

    let currentPage = 1;
    let rawUsers = [];

    function drawTable() {
        const kw = searchInput.value.trim().toLowerCase();
        const roleFilter = roleSelect.value;
        const activeFilter = statusSelect.value;

        const filtered = rawUsers.filter(u => {
            if (kw && !String(u.name || '').toLowerCase().includes(kw)) return false;
            if (roleFilter !== 'all' && u.role !== roleFilter) return false;
            if (activeFilter !== 'all' && String(Boolean(u.active)) !== activeFilter) return false;
            return true;
        });

        tableWrap.replaceChildren();
        if (!filtered.length) {
            tableWrap.append(node('p', 'Không tìm thấy tài khoản phù hợp.', { class: 'sg-state' }));
            return;
        }

        const scroll = node('div', null, { class: 'sg-table-scroll' });
        const table = node('table', null, { class: 'sg-table' });
        const head = table.createTHead().insertRow();
        for (const h of ['Tên hiển thị', 'Vai trò', 'Trạng thái', 'Thao tác']) {
            head.append(node('th', h, { scope: 'col' }));
        }
        const tbody = table.createTBody();

        for (const u of filtered) {
            const tr = tbody.insertRow();
            tr.append(
                node('td', u.name || '—'),
                node('td', formatStatus(u.role)),
                node('td', null)
            );
            tr.lastChild.append(node('span', u.active ? 'Hoạt động' : 'Bị khóa', {
                class: 'sg-venue-status ' + (u.active ? 'approved' : 'rejected')
            }));

            const actionCell = tr.insertCell();
            if (['customer', 'host'].includes(u.role)) {
                const btn = action(u.active ? 'Khóa tài khoản' : 'Mở khóa', 'button');
                if (u.active) btn.classList.add('sg-button-danger');
                btn.addEventListener('click', async () => {
                    if (!await confirmAction(`Xác nhận ${u.active ? 'khóa' : 'mở khóa'} tài khoản "${u.name}"?`)) return;
                    btn.disabled = true;
                    try {
                        await write(`admin/users/${u.id}/active`, 'PUT', { active: !u.active });
                        notice.textContent = 'Đã cập nhật trạng thái tài khoản.';
                        await loadPage(currentPage);
                    } catch (err) {
                        notice.textContent = err.message;
                        btn.disabled = false;
                    }
                });
                actionCell.append(btn);
            } else {
                actionCell.textContent = 'Quản trị viên';
            }
        }
        scroll.append(table);
        tableWrap.append(scroll);

        const pag = node('div', null, { class: 'sg-venue-pagination' });
        if (currentPage > 1) {
            const prev = action('Trang trước', 'button');
            prev.addEventListener('click', () => loadPage(currentPage - 1));
            pag.append(prev);
        }
        if (rawUsers.length >= 30) {
            const next = action('Trang sau', 'button');
            next.addEventListener('click', () => loadPage(currentPage + 1));
            pag.append(next);
        }
        tableWrap.append(pag);
    }

    async function loadPage(page = 1) {
        currentPage = page;
        tableWrap.replaceChildren(message('Đang tải danh sách tài khoản...'));
        rawUsers = await api.request(`admin/records/users?page=${page}`, secured);
        drawTable();
    }

    searchInput.addEventListener('input', drawTable);
    roleSelect.addEventListener('change', drawTable);
    statusSelect.addEventListener('change', drawTable);
    reloadBtn.addEventListener('click', () => loadPage(currentPage));
    await loadPage(1);
}

/* =====================================================
   TAB 3: KIỂM DUYỆT ĐỊA ĐIỂM & DANH MỤC SÂN
===================================================== */
async function renderVenues(container) {
    container.append(node('h1', 'Kiểm duyệt địa điểm & Danh mục sân'));
    const notice = message('');
    notice.className = 'sg-portal-notice';
    container.append(notice);

    const modeBar = node('div', null, { class: 'sg-live-actions', style: 'margin-bottom:16px;' });
    const btnVenues = action('Danh sách địa điểm & Kiểm duyệt', 'button');
    const btnCourts = action('Danh sách sân con (Chỉ đọc)', 'button');
    const btnSports = action('Danh mục môn thể thao', 'button');
    modeBar.append(btnVenues, btnCourts, btnSports);
    container.append(modeBar);

    const workspace = node('div');
    container.append(workspace);

    async function showVenuesMode(page = 1) {
        workspace.replaceChildren(message('Đang tải danh sách địa điểm...'));
        const venues = await api.request(`admin/venues?pendingOnly=false&page=${page}`, secured);

        const wrap = node('div', null, { class: 'sg-venue-management' });
        const filterBox = node('div', null, { class: 'sg-venue-filters' });
        const searchInput = field(filterBox, 'Tìm địa điểm / địa chỉ', 'q', { type: 'search', placeholder: 'Tên sân hoặc quận...' });
        const statusSelect = field(filterBox, 'Trạng thái duyệt', 'status', {}, 'select');
        for (const [val, text] of [['all', 'Tất cả'], ['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Từ chối'], ['draft', 'Bản nháp']]) {
            statusSelect.append(node('option', text, { value: val }));
        }
        wrap.append(filterBox);

        const gridBox = node('div', null, { class: 'sg-venue-grid' });
        wrap.append(gridBox);
        workspace.replaceChildren(wrap);

        function drawVenues() {
            const kw = searchInput.value.trim().toLowerCase();
            const st = statusSelect.value;
            const list = venues.filter(v => {
                if (kw && !`${v.name} ${v.address}`.toLowerCase().includes(kw)) return false;
                if (st !== 'all' && v.status !== st) return false;
                return true;
            });

            gridBox.replaceChildren();
            if (!list.length) {
                gridBox.append(node('p', 'Không có địa điểm phù hợp.', { class: 'sg-state' }));
                return;
            }

            const scroll = node('div', null, { class: 'sg-table-scroll' });
            const table = node('table', null, { class: 'sg-table sg-venue-table' });
            const head = table.createTHead().insertRow();
            for (const h of ['Tên địa điểm', 'Địa chỉ', 'Trạng thái', 'Kiểm duyệt / Phản hồi']) {
                head.append(node('th', h, { scope: 'col' }));
            }
            const tbody = table.createTBody();

            for (const v of list) {
                const tr = tbody.insertRow();
                const nameCell = tr.insertCell();
                nameCell.append(node('strong', v.name), node('span', v.slug || '', { class: 'sg-venue-code' }));
                if (v.rejectionReason) {
                    nameCell.append(node('span', 'Lý do từ chối: ' + v.rejectionReason, { class: 'sg-venue-rejection' }));
                }

                tr.insertCell().textContent = v.address || '—';

                const stCell = tr.insertCell();
                stCell.append(node('span', formatStatus(v.status), { class: 'sg-venue-status ' + v.status }));

                const revCell = tr.insertCell();
                const form = node('form', null, { class: 'sg-venue-review sg-venue-table-review' });
                const reasonInput = field(form, 'Ghi chú / Lý do từ chối', 'reason', { maxlength: 500, placeholder: 'Bắt buộc nếu từ chối...' });
                const approveBtn = action('Duyệt');
                approveBtn.value = 'approve';
                const rejectBtn = action('Từ chối');
                rejectBtn.value = 'reject';
                rejectBtn.classList.add('sg-button-danger');
                form.append(approveBtn, rejectBtn);
                revCell.append(form);

                wire(form, notice, async (values, submitter) => {
                    const isApprove = submitter?.value === 'approve';
                    if (!await confirmAction(`Xác nhận ${isApprove ? 'DUYỆT' : 'TỪ CHỐI'} địa điểm "${v.name}"?`)) {
                        notice.textContent = '';
                        return;
                    }
                    await write(`admin/venues/${v.id}/review`, 'POST', {
                        approve: isApprove,
                        reason: values.get('reason')
                    });
                    notice.textContent = `Đã ${isApprove ? 'phê duyệt' : 'từ chối'} địa điểm "${v.name}".`;
                    await showVenuesMode(page);
                });
            }
            scroll.append(table);
            gridBox.append(scroll);
        }

        searchInput.addEventListener('input', drawVenues);
        statusSelect.addEventListener('change', drawVenues);
        drawVenues();
    }

    async function showReadonlyRecords(kind, title, cols) {
        workspace.replaceChildren(message(`Đang tải ${title.toLowerCase()}...`));
        const rows = await api.request(`admin/records/${kind}?page=1`, secured);
        workspace.replaceChildren();
        if (!rows.length) {
            workspace.append(node('p', 'Chưa có dữ liệu.', { class: 'sg-state' }));
            return;
        }
        const scroll = node('div', null, { class: 'sg-table-scroll' });
        const table = node('table', null, { class: 'sg-table' });
        table.createCaption().textContent = title;
        const head = table.createTHead().insertRow();
        for (const [, label] of cols) head.append(node('th', label, { scope: 'col' }));
        const tbody = table.createTBody();
        for (const r of rows) {
            const tr = tbody.insertRow();
            for (const [key] of cols) {
                const val = r[key];
                tr.insertCell().textContent = typeof val === 'boolean' ? (val ? 'Hoạt động' : 'Tạm ngưng') : (val ?? '—');
            }
        }
        scroll.append(table);
        workspace.append(scroll);
    }

    btnVenues.addEventListener('click', () => showVenuesMode(1));
    btnCourts.addEventListener('click', () => showReadonlyRecords('courts', 'Danh sách sân con toàn hệ thống', [
        ['name', 'Tên sân'], ['venue', 'Thuộc địa điểm'], ['sport', 'Môn thể thao'], ['active', 'Trạng thái']
    ]));
    btnSports.addEventListener('click', () => showReadonlyRecords('sports', 'Danh mục môn thể thao', [
        ['name', 'Tên môn'], ['slug', 'Đường dẫn (Slug)']
    ]));

    await showVenuesMode(1);
}

/* =====================================================
   TAB 4: QUẢN LÝ ĐẶT SÂN & THANH TOÁN
===================================================== */
async function renderBookings(container) {
    container.append(node('h1', 'Giám sát đặt sân & Giao dịch thanh toán'));
    const modeBar = node('div', null, { class: 'sg-live-actions', style: 'margin-bottom:16px;' });
    const btnBookings = action('Đơn đặt sân (Bookings)', 'button');
    const btnPayments = action('Lịch sử thanh toán (Payments)', 'button');
    modeBar.append(btnBookings, btnPayments);
    container.append(modeBar);

    const workspace = node('div');
    container.append(workspace);

    function openBookingDetail(bookingId) {
        const dialog = node('dialog', null, { class: 'sg-booking-dialog' });
        const header = node('div', null, { class: 'sg-booking-dialog-header' });
        const closeBtn = action('Đóng', 'button');
        closeBtn.addEventListener('click', () => dialog.close());
        header.append(node('h2', 'Chi tiết đơn đặt sân'), closeBtn);

        const body = node('div', null, { class: 'sg-booking-dialog-body' });
        body.append(message('Đang tải chi tiết đơn...'));
        dialog.append(header, body);
        document.body.append(dialog);
        dialog.addEventListener('close', () => dialog.remove(), { once: true });
        dialog.showModal();

        api.request('bookings/' + encodeURIComponent(bookingId), secured).then(b => {
            const grid = node('dl', null, { class: 'sg-booking-detail-grid' });
            for (const [k, v] of [
                ['Mã đơn', b.bookingCode], ['Địa điểm', b.venueName],
                ['Trạng thái đơn', formatStatus(b.status)], ['Thanh toán', formatStatus(b.paymentStatus)],
                ['Tổng tiền', currency.format(b.totalAmount || 0)], ['Khung giờ đặt', (b.slots || []).map(s => `${s.courtName} (${dateTime.format(new Date(s.startAt))})`).join('; ') || '—']
            ]) {
                grid.append(node('dt', k), node('dd', v || '—'));
            }
            body.replaceChildren(grid);
        }).catch(err => {
            body.replaceChildren(node('p', err.message, { class: 'sg-state' }));
        });
    }

    async function loadBookings(page = 1) {
        workspace.replaceChildren(message('Đang tải danh sách đơn đặt sân...'));
        const rows = await api.request(`admin/records/bookings?page=${page}`, secured);
        const scroll = node('div', null, { class: 'sg-table-scroll' });
        const table = node('table', null, { class: 'sg-table' });
        const head = table.createTHead().insertRow();
        for (const h of ['Mã tham chiếu', 'Địa điểm', 'Trạng thái', 'Số tiền', 'Chi tiết']) {
            head.append(node('th', h, { scope: 'col' }));
        }
        const tbody = table.createTBody();
        for (const r of rows) {
            const tr = tbody.insertRow();
            tr.append(
                node('td', r.code || '—'),
                node('td', r.venue || '—'),
                node('td', null),
                node('td', currency.format(r.amount || 0))
            );
            tr.children[2].append(node('span', formatStatus(r.status), { class: 'sg-venue-status ' + (r.status === 'confirmed' || r.status === 'completed' ? 'approved' : 'pending') }));
            const detailBtn = action('Xem đơn', 'button');
            detailBtn.addEventListener('click', () => openBookingDetail(r.id));
            tr.insertCell().append(detailBtn);
        }
        scroll.append(table);
        workspace.replaceChildren(rows.length ? scroll : node('p', 'Chưa có đơn đặt sân.', { class: 'sg-state' }));
    }

    async function loadPayments(page = 1) {
        workspace.replaceChildren(message('Đang tải lịch sử thanh toán...'));
        const rows = await api.request(`admin/records/payments?page=${page}`, secured);
        const scroll = node('div', null, { class: 'sg-table-scroll' });
        const table = node('table', null, { class: 'sg-table' });
        const head = table.createTHead().insertRow();
        for (const h of ['Mã giao dịch', 'Mã đơn', 'Cổng thanh toán', 'Trạng thái', 'Số tiền']) {
            head.append(node('th', h, { scope: 'col' }));
        }
        const tbody = table.createTBody();
        for (const r of rows) {
            const tr = tbody.insertRow();
            tr.append(
                node('td', r.reference || '—'),
                node('td', r.booking || '—'),
                node('td', r.provider || 'VNPay'),
                node('td', formatStatus(r.status)),
                node('td', currency.format(r.amount || 0))
            );
        }
        scroll.append(table);
        workspace.replaceChildren(rows.length ? scroll : node('p', 'Chưa có giao dịch thanh toán.', { class: 'sg-state' }));
    }

    btnBookings.addEventListener('click', () => loadBookings(1));
    btnPayments.addEventListener('click', () => loadPayments(1));
    await loadBookings(1);
}

/* =====================================================
   TAB 5: QUẢN LÝ VOUCHER TOÀN HỆ THỐNG
===================================================== */
async function renderVouchers(container) {
    container.append(node('h1', 'Quản lý Voucher khuyến mãi toàn hệ thống'));
    const notice = message('');
    notice.className = 'sg-portal-notice';
    container.append(notice);

    const card = node('section', null, { class: 'sg-card' });
    card.append(node('h2', 'Tạo mã Voucher toàn sàn (Áp dụng mọi sân)'));
    const form = node('form', null, { class: 'sg-live-form' });
    field(form, 'Mã voucher', 'code', { required: '', maxlength: 40, placeholder: 'VD: SPORTGO50' });
    field(form, 'Tên chương trình', 'name', { required: '', maxlength: 120, placeholder: 'Giảm 50k cuối tuần' });
    const type = field(form, 'Loại giảm', 'discountType', {}, 'select');
    type.append(node('option', 'Số tiền cố định (VNĐ)', { value: 'fixed_amount' }), node('option', 'Phần trăm (%)', { value: 'percentage' }));
    field(form, 'Mức giảm', 'discountValue', { type: 'number', min: 1, required: '' });
    field(form, 'Đơn tối thiểu', 'minOrderAmount', { type: 'number', min: 0 }).value = '0';
    field(form, 'Giảm tối đa (nếu %)', 'maxDiscount', { type: 'number', min: 1 });
    field(form, 'Tổng lượt dùng', 'usageLimit', { type: 'number', min: 1 });
    field(form, 'Lượt / khách', 'perUserLimit', { type: 'number', min: 1 }).value = '1';
    field(form, 'Bắt đầu (Giờ VN)', 'startsAt', { type: 'datetime-local', required: '' });
    field(form, 'Hết hạn (Giờ VN)', 'expiresAt', { type: 'datetime-local', required: '' });
    form.append(action('Tạo Voucher'));
    card.append(form);
    container.append(card);

    const listWrap = node('section', null, { class: 'sg-portal-section' });
    container.append(listWrap);

    async function loadVouchers(page = 1) {
        listWrap.replaceChildren(message('Đang tải danh sách voucher...'));
        const items = await api.request(`admin/vouchers?page=${page}`, secured);
        listWrap.replaceChildren(node('h2', 'Danh sách Voucher hiện có'));
        if (!items.length) {
            listWrap.append(node('p', 'Chưa có voucher nào.', { class: 'sg-state' }));
            return;
        }
        const scroll = node('div', null, { class: 'sg-table-scroll' });
        const table = node('table', null, { class: 'sg-table' });
        const head = table.createTHead().insertRow();
        for (const h of ['Mã', 'Tên chương trình', 'Phạm vi', 'Mức giảm', 'Trạng thái', 'Thao tác']) {
            head.append(node('th', h, { scope: 'col' }));
        }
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
                if (!await confirmAction(`Xác nhận ${v.active ? 'tắt' : 'bật'} mã ${v.code}?`)) return;
                await write(`admin/vouchers/${v.id}/active`, 'PUT', { active: !v.active });
                notice.textContent = 'Đã cập nhật trạng thái voucher.';
                await loadVouchers(page);
            });
            tr.insertCell().append(btn);
        }
        scroll.append(table);
        listWrap.append(scroll);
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
        notice.textContent = 'Đã tạo voucher toàn hệ thống thành công.';
        form.reset();
        await loadVouchers(1);
    });

    await loadVouchers(1);
}

/* =====================================================
   TAB 6: KIỂM DUYỆT ĐÁNH GIÁ (BỔ SUNG)
===================================================== */
async function renderReviews(container) {
    container.append(node('h1', 'Kiểm duyệt đánh giá người dùng'));
    const notice = message('');
    notice.className = 'sg-portal-notice';
    container.append(notice);

    const listWrap = node('div');
    container.append(listWrap);

    async function loadReviews(page = 1) {
        listWrap.replaceChildren(message('Đang tải đánh giá...'));
        const rows = await api.request(`admin/records/reviews?page=${page}`, secured);
        if (!rows.length) {
            listWrap.replaceChildren(node('p', 'Chưa có đánh giá nào.', { class: 'sg-state' }));
            return;
        }
        const scroll = node('div', null, { class: 'sg-table-scroll' });
        const table = node('table', null, { class: 'sg-table' });
        const head = table.createTHead().insertRow();
        for (const h of ['Địa điểm', 'Số sao', 'Nội dung nhận xét', 'Hiển thị', 'Thao tác']) {
            head.append(node('th', h, { scope: 'col' }));
        }
        const tbody = table.createTBody();
        for (const r of rows) {
            const tr = tbody.insertRow();
            tr.append(
                node('td', r.venue || '—'),
                node('td', `${r.rating}/5 ★`),
                node('td', r.comment || '(Không có bình luận)'),
                node('td', r.visible ? 'Đang hiển thị' : 'Đã ẩn')
            );
            const btn = action(r.visible ? 'Ẩn đánh giá' : 'Hiện lại', 'button');
            if (r.visible) btn.classList.add('sg-button-danger');
            btn.addEventListener('click', async () => {
                if (!await confirmAction(`Xác nhận ${r.visible ? 'ẩn' : 'hiện lại'} đánh giá này?`)) return;
                await write(`admin/reviews/${r.id}/visibility`, 'PUT', { visible: !r.visible });
                notice.textContent = 'Đã cập nhật hiển thị đánh giá.';
                await loadReviews(page);
            });
            tr.insertCell().append(btn);
        }
        scroll.append(table);
        listWrap.replaceChildren(scroll);
    }

    await loadReviews(1);
}

/* =====================================================
   TAB 7: CÀI ĐẶT TÀI KHOẢN ADMIN
===================================================== */
async function renderSettings(container, user) {
    const wrap = node('div', null, { class: 'sg-account-settings' });
    const heading = node('div', null, { class: 'sg-settings-heading' });
    heading.append(
        node('p', 'TÀI KHOẢN QUẢN TRỊ', { class: 'sg-eyebrow' }),
        node('h2', 'Cài đặt tài khoản cá nhân'),
        node('p', 'Quản lý thông tin định danh và bảo mật mật khẩu đăng nhập hệ thống.')
    );
    wrap.append(heading);

    const notice = message('');
    notice.className = 'sg-portal-notice';
    wrap.append(notice);

    const grid = node('div', null, { class: 'sg-settings-grid' });

    // Card 1: Hồ sơ
    const profileCard = node('section', null, { class: 'sg-settings-card' });
    profileCard.append(node('h3', 'Thông tin hồ sơ'));
    const identity = node('div', null, { class: 'sg-settings-identity' });
    const avatar = node('div', (user.fullName || user.email || 'A').charAt(0).toUpperCase(), { class: 'sg-settings-avatar' });
    const idInfo = node('div');
    idInfo.append(node('strong', user.fullName || 'Quản trị viên'), node('span', user.email || ''));
    identity.append(avatar, idInfo);
    profileCard.append(identity);

    const profileForm = node('form', null, { class: 'sg-settings-form' });
    field(profileForm, 'Email đăng nhập', 'email', { value: user.email || '', readonly: '' });
    field(profileForm, 'Họ và tên', 'fullName', { required: '', maxlength: 120, value: user.fullName || '' });
    field(profileForm, 'Số điện thoại', 'phone', { type: 'tel', maxlength: 30, value: user.phone || '' });
    profileForm.append(action('Lưu thông tin'));
    profileCard.append(profileForm);

    wire(profileForm, notice, async values => {
        await write('auth/profile', 'PUT', {
            fullName: values.get('fullName').trim(),
            phone: values.get('phone').trim() || null
        });
        notice.textContent = 'Đã cập nhật thông tin tài khoản.';
    });

    // Card 2: Đổi mật khẩu
    const passCard = node('section', null, { class: 'sg-settings-card' });
    passCard.append(node('h3', 'Đổi mật khẩu đăng nhập'));
    const passForm = node('form', null, { class: 'sg-settings-form' });
    field(passForm, 'Mật khẩu mới (tối thiểu 8 ký tự)', 'password', { type: 'password', required: '', minlength: 8 });
    field(passForm, 'Nhập lại mật khẩu mới', 'confirm', { type: 'password', required: '', minlength: 8 });
    passForm.append(action('Cập nhật mật khẩu'));
    passCard.append(passForm, node('p', 'Khuyến nghị sử dụng mật khẩu mạnh kết hợp chữ hoa, chữ thường và chữ số.', { class: 'sg-settings-note' }));

    wire(passForm, notice, async values => {
        if (values.get('password') !== values.get('confirm')) {
            throw new Error('Mật khẩu nhập lại chưa khớp.');
        }
        await write('auth/password', 'PUT', { password: values.get('password') });
        passForm.reset();
        notice.textContent = 'Đã đổi mật khẩu thành công.';
    });

    // Card 3: Phiên đăng nhập
    const sessionCard = node('section', null, { class: 'sg-settings-card sg-settings-session' });
    sessionCard.append(node('h3', 'Phiên đăng nhập hiện tại'));
    const currentSess = node('div', null, { class: 'sg-current-session' });
    currentSess.append(
        node('i', null, { class: 'fa-solid fa-circle-check sg-session-indicator' }),
        node('div')
    );
    currentSess.lastChild.append(
        node('strong', `Đang đăng nhập với quyền Quản trị viên (${user.email})`),
        node('span', 'Trình duyệt hiện tại · Kết nối bảo mật qua Supabase Auth')
    );
    const logoutBtn = action('Đăng xuất khỏi hệ thống', 'button');
    logoutBtn.classList.add('sg-settings-logout');
    logoutBtn.addEventListener('click', logoutAdmin);
    sessionCard.append(currentSess, logoutBtn);

    grid.append(profileCard, passCard, sessionCard);
    wrap.append(grid);
    container.append(wrap);
}

/* =====================================================
   KHỞI TẠO & CHẶN QUYỀN TRUY CẬP (AUTH GUARD)
===================================================== */
async function initAdmin() {
    const main = document.getElementById('portal-main');
    if (!api.session()) {
        main.innerHTML = `<section class="sg-live-panel detail-section"><h1>Quản trị SportGo</h1><p class="sg-state">Vui lòng đăng nhập bằng tài khoản Admin để truy cập.</p><a class="court-card-button" href="../profile.html?view=login">Đăng nhập ngay</a></section>`;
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
        main.innerHTML = `<section class="sg-live-panel detail-section"><h1>Không có quyền truy cập</h1><p class="sg-state">Tài khoản <strong>${user.email}</strong> đang có vai trò <strong>${formatStatus(user.role)}</strong>, không được phép vào khu vực Quản trị.</p><a class="court-card-button" href="../index.html">Về trang chủ</a></section>`;
        return;
    }

    const { nav, content } = buildShell(user);

    async function route() {
        const rawHash = location.hash.replace('#', '');
        const activeId = TABS.some(t => t.id === rawHash) ? rawHash : 'dashboard';

        nav.querySelectorAll('a').forEach(a => {
            if (a.dataset.tab === activeId) a.setAttribute('aria-current', 'page');
            else a.removeAttribute('aria-current');
        });

        content.replaceChildren();
        try {
            if (activeId === 'dashboard') await renderDashboard(content, user);
            else if (activeId === 'users') await renderUsers(content);
            else if (activeId === 'venues') await renderVenues(content);
            else if (activeId === 'bookings') await renderBookings(content);
            else if (activeId === 'vouchers') await renderVouchers(content);
            else if (activeId === 'reviews') await renderReviews(content);
            else if (activeId === 'settings') await renderSettings(content, user);
        } catch (err) {
            content.append(node('p', 'Lỗi tải dữ liệu: ' + err.message, { class: 'sg-state', role: 'alert' }));
        }
    }

    window.addEventListener('hashchange', route);
    await route();
}

run(initAdmin);