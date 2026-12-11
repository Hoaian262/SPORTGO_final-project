import { confirmAction } from './ui-components.js';
import { api, currency, secured, write, node, field, action, message, wire } from './live-pages.js';
import { portalLayout, revenuePanel } from './portal-layout.js';
import { adminReportPanel } from './admin-reports.js';
import { adminAccountSettings } from './admin-account-settings.js';

export async function management(role, setup) {
    const host = role === 'host';
    const { panel, guest, setView } = portalLayout(role);
    if (guest) return;
    if (!host) {
        try {
            const user = await api.request('auth/me', secured);
            if (user?.role !== 'admin' || user?.isActive === false) {
                location.replace('../index.html');
                return;
            }
        } catch (error) {
            if (error.status === 401) {
                api.save(null);
                location.replace('../profile.html?return=admin/');
                return;
            }
            throw error;
        }
    }
    const totals = await api.request(role + '/dashboard', secured);
    const intro = node('section', null, { class: 'sg-dashboard-intro' });
    intro.dataset.portalView = 'overview';
    const introCopy = node('div');
    introCopy.append(
        node('p', host ? 'KHÔNG GIAN CHỦ SÂN' : 'TRUNG TÂM ĐIỀU HÀNH', { class: 'sg-eyebrow' }),
        node('h2', host ? 'Xin chào, Chủ sân' : 'Xin chào, Quản trị viên'),
        node('p', host
            ? 'Theo dõi hoạt động và quản lý các địa điểm thể thao của bạn.'
            : 'Theo dõi hoạt động và xử lý các công việc trên toàn hệ thống SportGo.')
    );
    const today = new Intl.DateTimeFormat('vi-VN', {
        dateStyle: 'full', timeZone: 'Asia/Ho_Chi_Minh'
    }).format(new Date());
    intro.append(introCopy, node('span', today, { class: 'sg-dashboard-date' }));
    panel.append(intro);
    const stats = node('dl', null, { class: 'sg-kpis', id: 'overview' });
    stats.dataset.portalView = 'overview';
    for (const [label, value] of [[host ? 'Địa điểm' : 'Sân thể thao', totals.venues], ['Sân con', totals.courts],
        ['Đơn đặt sân', totals.bookings], ['Thanh toán thành công', currency.format(totals.successfulPayments)]]) {
        const item = node('div', null, { class: 'sg-card' });
        item.append(node('dt', label), node('dd', value));
        stats.append(item);
    }
    panel.append(stats);
    const status = message('');
    status.className = 'sg-portal-notice';
    panel.append(status);
    let revenueChart, sportChart, attentionList, overviewDays, overviewMetric, overviewData;
    if (!host) {
        const chartSection = node('section', null, { class: 'sg-card sg-overview-revenue' });
        chartSection.dataset.portalView = 'overview';
        revenueChart = node('div', null, { class: 'sg-revenue-chart', 'aria-live': 'polite' });
        overviewMetric = node('select', null, { 'aria-label': 'Chỉ số biểu đồ xu hướng' });
        overviewMetric.append(node('option', 'Doanh thu', { value: 'revenue' }),
            node('option', 'Số đơn đặt sân', { value: 'bookings' }));
        overviewDays = node('select', null, { 'aria-label': 'Khoảng thời gian biểu đồ xu hướng' });
        for (const number of [7, 14, 30]) overviewDays.append(node('option', `${number} ngày gần nhất`, { value: number }));
        const chartControls = node('div', null, { class: 'sg-overview-chart-controls' });
        chartControls.append(overviewMetric, overviewDays);
        chartSection.append(node('h2', 'Xu hướng ngắn hạn'), chartControls, revenueChart);
        const sportSection = node('section', null, { class: 'sg-card sg-overview-sports' });
        sportSection.dataset.portalView = 'overview';
        sportChart = node('div', null, { class: 'sg-sport-share-list', 'aria-live': 'polite' });
        sportSection.append(node('h2', 'Tỷ lệ đơn theo môn thể thao'), sportChart);
        const attentionSection = node('section', null, { class: 'sg-card sg-overview-attention' });
        attentionSection.dataset.portalView = 'overview';
        attentionList = node('div', null, { class: 'sg-actionable-grid', 'aria-live': 'polite' });
        attentionSection.append(node('h2', 'Việc cần xử lý gấp'), attentionList);
        panel.append(chartSection, sportSection, attentionSection);
        overviewMetric.addEventListener('change', () => renderTrendChart(overviewData?.daily || []));
        overviewDays.addEventListener('change', () => loadAdminOverview().catch(showOverviewError));
    }
    const list = node('div');
    const venueHeading = node('h2', host ? 'Địa điểm của bạn' : 'Quản lý sân thể thao', { id: 'venues' });
    venueHeading.dataset.portalView = 'venues';
    list.dataset.portalView = 'venues';
    panel.append(venueHeading, list);
    let venueFilter;
    let venueSummary;
    let venueGrid;
    let venuePagination;
    if (!host) {
        list.classList.add('sg-venue-management');
        venueFilter = node('form', null, { class: 'sg-live-form sg-venue-filters' });
        const searchInput = field(venueFilter, 'Tìm theo tên, địa chỉ hoặc mã', 'search', {
            type: 'search', maxlength: 120, placeholder: 'Tên sân, địa chỉ hoặc mã địa điểm'
        });
        searchInput.autocomplete = 'off';
        field(venueFilter, 'Quận / khu vực', 'district', {
            type: 'search', maxlength: 120, placeholder: 'Nhập tên quận hoặc khu vực'
        });
        const statusFilter = field(venueFilter, 'Trạng thái duyệt', 'status', {}, 'select');
        for (const [value, label] of [
            ['', 'Tất cả trạng thái'], ['pending', 'Chờ Admin duyệt'], ['approved', 'Đang hoạt động'],
            ['rejected', 'Cần Host bổ sung'], ['draft', 'Bản nháp']
        ]) statusFilter.append(node('option', label, { value }));
        const sortFilter = field(venueFilter, 'Sắp xếp', 'sortBy', {}, 'select');
        for (const [value, label] of [
            ['review-first', 'Chờ duyệt trước'], ['newest', 'Mới tạo trước'], ['oldest', 'Cũ trước'],
            ['name', 'Tên A đến Z'], ['courts', 'Nhiều sân trước']
        ]) sortFilter.append(node('option', label, { value }));
        sortFilter.value = 'review-first';
        venueFilter.append(action('Áp dụng bộ lọc'));
        const resetFilters = action('Xóa lọc', 'button');
        resetFilters.addEventListener('click', () => {
            venueFilter.reset();
            load(1).catch(error => { status.textContent = error.message; });
        });
        venueFilter.append(resetFilters);
        venueSummary = node('p', '', { class: 'sg-venue-summary', 'aria-live': 'polite' });
        venueGrid = node('div', null, { class: 'sg-venue-grid' });
        venuePagination = node('div', null, { class: 'sg-venue-pagination' });
        list.append(venueFilter, venueSummary, venueGrid, venuePagination);
        wire(venueFilter, status, async () => {
            await load(1);
            status.textContent = '';
        });
    }
    const operations = node('div', null, { id: 'operations', class: 'sg-portal-section' });
    operations.dataset.portalView = 'operations';
    const voucherPanel = node('div', null, { id: 'vouchers', class: 'sg-portal-section' });
    if (host) voucherPanel.dataset.portalView = 'vouchers';
    const vouchers = action('Quản lý voucher', 'button');
    vouchers.id = 'manage-vouchers';
    if (host) vouchers.dataset.portalView = 'vouchers';
    else vouchers.hidden = true;
    if (!host) voucherPanel.hidden = true;
    panel.insertBefore(vouchers, list);
    panel.append(voucherPanel);
    let vouchersLoaded = false;
    vouchers.addEventListener('click', () => {
        if (vouchersLoaded) {
            voucherPanel.hidden = !voucherPanel.hidden;
            vouchers.textContent = voucherPanel.hidden ? 'Mở quản lý Voucher' : 'Thu gọn Voucher';
            return;
        }
        manageVouchers().then(() => {
            vouchersLoaded = true;
            vouchers.textContent = 'Thu gọn Voucher';
        }).catch(error => { status.textContent = error.message; });
    });
    async function manageVouchers() {
        const root = role + '/vouchers';
        const venues = await api.request(role + '/venues' + (host ? '' : '?pendingOnly=false'), secured);
        voucherPanel.replaceChildren(node('h2', 'Voucher'));
        const form = node('form', null, { class: 'sg-live-form' });
        const venue = field(form, 'Áp dụng tại', 'venueId', host ? { required: '' } : {}, 'select');
        venue.append(node('option', host ? 'Chọn địa điểm' : 'Toàn hệ thống', { value: '' }));
        for (const item of venues) venue.append(node('option', item.name, { value: item.id }));
        field(form, 'Mã', 'code', { required: '', maxlength: 40 });
        field(form, 'Tên', 'name', { required: '', maxlength: 120 });
        const type = field(form, 'Loại giảm', 'discountType', {}, 'select');
        type.append(node('option', 'Phần trăm', { value: 'percentage' }),
            node('option', 'Số tiền cố định', { value: 'fixed_amount' }));
        field(form, 'Mức giảm', 'discountValue', { type: 'number', min: 1, required: '' });
        field(form, 'Đơn tối thiểu', 'minOrderAmount', { type: 'number', min: 0 }).value = '0';
        field(form, 'Giảm tối đa', 'maxDiscount', { type: 'number', min: 1 });
        field(form, 'Lượt dùng tối đa', 'usageLimit', { type: 'number', min: 1 });
        field(form, 'Lượt dùng mỗi khách', 'perUserLimit', { type: 'number', min: 1 }).value = '1';
        field(form, 'Bắt đầu (giờ Việt Nam)', 'startsAt', { type: 'datetime-local', required: '' });
        field(form, 'Hết hạn (giờ Việt Nam)', 'expiresAt', { type: 'datetime-local', required: '' });
        form.append(action('Tạo voucher'));
        const entries = node('div');
        voucherPanel.append(form, entries);
        async function loadVouchers(number = 1) {
            const items = await api.request(root + '?page=' + number, secured);
            entries.replaceChildren();
            if (!items.length) entries.append(message('Không có voucher trên trang này.'));
            for (const item of items) {
                const entry = node('form', null, { class: 'sg-live-actions' });
                const discount = item.discountType === 'percentage'
                    ? item.discountValue + '%' : currency.format(item.discountValue);
                entry.append(node('p', [item.code, item.name, item.venue || 'Toàn hệ thống', discount].join(' · ')),
                    action(item.active ? 'Tắt voucher' : 'Bật voucher'));
                entries.append(entry);
                wire(entry, status, async () => {
                    if (!await confirmAction('Xác nhận thay đổi voucher?')) { status.textContent = ''; return; }
                    await write(root + '/' + item.id + '/active', 'PUT', { active: !item.active });
                    status.textContent = 'Đã cập nhật voucher.';
                    await loadVouchers(number);
                });
            }
            for (const [label, next] of [['Trang trước', number - 1], ['Trang sau', number + 1]]) {
                if (next < 1 || (next > number && items.length < 30)) continue;
                const button = action(label, 'button');
                button.addEventListener('click', () => loadVouchers(next)
                    .catch(error => { status.textContent = error.message; }));
                entries.append(button);
            }
        }
        wire(form, status, async values => {
            await write(root, 'POST', {
                venueId: values.get('venueId') || null, code: values.get('code'), name: values.get('name'),
                discountType: values.get('discountType'), discountValue: Number(values.get('discountValue')),
                minOrderAmount: Number(values.get('minOrderAmount')),
                maxDiscount: values.get('maxDiscount') ? Number(values.get('maxDiscount')) : null,
                usageLimit: values.get('usageLimit') ? Number(values.get('usageLimit')) : null,
                perUserLimit: Number(values.get('perUserLimit') || 1),
                startsAt: values.get('startsAt') + ':00+07:00', expiresAt: values.get('expiresAt') + ':00+07:00'
            });
            status.textContent = 'Đã tạo voucher.';
            form.reset();
            await loadVouchers();
        });
        await loadVouchers();
    }
    const hostActions = setup({ panel, operations, list, status, load, venueHeading });
    const revenue = host ? revenuePanel(role) : adminReportPanel();
    revenue.dataset.portalView = 'revenue';
    panel.append(revenue);
    if (!host) panel.append(adminAccountSettings());
    setView('overview');
    if (!host) loadAdminOverview().catch(showOverviewError);
    async function loadAdminOverview() {
        overviewData = await api.request('admin/overview?days=' + Number(overviewDays.value || 7), secured);
        const kpis = overviewData.kpis || {};
        stats.replaceChildren();
        const cards = [
            ['Doanh thu hôm nay', currency.format(kpis.todayRevenue || 0)],
            ['Doanh thu tháng này', currency.format(kpis.monthRevenue || 0)],
            ['Đơn đặt sân mới hôm nay', kpis.newBookings || 0],
            ['Sân đang hoạt động', kpis.activeCourts || 0],
            ['Tổng người dùng (User & Host)', kpis.totalUsers || 0],
            ['Yêu cầu hoàn tiền chờ xử lý', kpis.pendingRefunds || 0],
            ['Sân chờ duyệt', kpis.pendingVenues || 0],
            ['Đánh giá chờ kiểm duyệt', kpis.pendingReviews || 0]
        ];
        for (const [label, value] of cards) {
            const card = node('div', null, { class: 'sg-card sg-admin-kpi' });
            card.append(node('dt', label), node('dd', value));
            stats.append(card);
        }
        renderTrendChart(overviewData.daily || []);
        renderSportShares(overviewData.sports || []);
        renderActionableLists(overviewData);
    }

    function showOverviewError(error) {
        stats.replaceChildren(message('Không thể tải số liệu Tổng quan.'));
        revenueChart.replaceChildren(message('Không thể tải xu hướng: ' + error.message));
        sportChart.replaceChildren(message('Không thể tải tỷ lệ theo môn thể thao.'));
        attentionList.replaceChildren(message('Không thể tải danh sách việc cần xử lý.'));
    }

    function renderTrendChart(rows) {
        revenueChart.replaceChildren();
        if (!rows.length) {
            revenueChart.append(message('Chưa có dữ liệu trong khoảng thời gian này.'));
        } else {
            const isRevenue = overviewMetric.value === 'revenue';
            const values = rows.map(item => Number(item[isRevenue ? 'revenue' : 'bookings']) || 0);
            const maximum = Math.max(1, ...values);
            const compactCurrency = new Intl.NumberFormat('vi-VN', {
                notation: 'compact', maximumFractionDigits: 1
            });
            const columns = node('div', null, { class: 'sg-revenue-columns', role: 'list',
                'aria-label': (isRevenue ? 'Doanh thu' : 'Số đơn') + ' theo ngày' });
            columns.style.gridTemplateColumns = `repeat(${rows.length}, minmax(38px, 1fr))`;
            const shortDate = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
            rows.forEach((item, index) => {
                const raw = values[index];
                const day = new Date(item.date + 'T12:00:00+07:00');
                const column = node('div', null, { class: 'sg-revenue-column', role: 'listitem',
                    'aria-label': `${shortDate.format(day)}: ${isRevenue ? currency.format(raw) : raw + ' đơn'}` });
                const amount = node('span', isRevenue ? compactCurrency.format(raw) : String(raw), { class: 'sg-revenue-amount', 'aria-hidden': 'true' });
                const track = node('div', null, { class: 'sg-revenue-track', 'aria-hidden': 'true' });
                const bar = node('div', null, { class: 'sg-revenue-bar' });
                bar.style.height = (raw ? Math.max(2, raw / maximum * 100) : 0) + '%';
                track.append(bar);
                column.append(amount, track, node('strong', shortDate.format(day)));
                columns.append(column);
            });
            revenueChart.append(columns);
        }
    }

    function renderSportShares(rows) {
        sportChart.replaceChildren();
        if (!rows.length) {
            sportChart.append(message('Chưa có đơn đặt sân theo môn trong khoảng thời gian này.'));
            return;
        }
        for (const item of rows) {
            const row = node('div', null, { class: 'sg-sport-share-row' });
            const label = node('div', null, { class: 'sg-sport-share-label' });
            label.append(node('strong', item.name), node('span', `${item.bookings} đơn · ${Number(item.percentage || 0).toFixed(1)}%`));
            const track = node('div', null, { class: 'sg-sport-share-track', role: 'img',
                'aria-label': `${item.name}: ${item.bookings} đơn, ${Number(item.percentage || 0).toFixed(1)} phần trăm` });
            const bar = node('span', null, { class: 'sg-sport-share-bar' });
            bar.style.width = Math.min(100, Math.max(0, Number(item.percentage) || 0)) + '%';
            track.append(bar);
            row.append(label, track);
            sportChart.append(row);
        }
    }

    function renderActionableLists(data) {
        attentionList.replaceChildren();
        const group = (title, items, renderItem, emptyText) => {
            const section = node('section', null, { class: 'sg-actionable-group' });
            section.append(node('h3', title));
            if (!items?.length) section.append(message(emptyText));
            else for (const item of items) section.append(renderItem(item));
            attentionList.append(section);
        };
        const openBooking = (id, label) => {
            const button = action(label, 'button');
            button.addEventListener('click', () => {
                setView('operations');
                panel.dispatchEvent(new CustomEvent('portal-records', { detail: { kind: 'bookings', bookingId: id } }));
            });
            return button;
        };
        const bookingStatuses = {
            pending_payment: 'Chờ thanh toán', confirmed: 'Đã xác nhận', cancelled: 'Đã hủy',
            completed: 'Hoàn tất', expired: 'Hết hạn', refunded: 'Đã hoàn tiền'
        };
        group('Đơn đặt sân mới nhất', data.latestBookings, item => {
            const card = node('article', null, { class: 'sg-actionable-item' });
            card.append(node('strong', item.bookingCode || 'Đơn đặt sân'),
                node('span', [item.venue, item.customer].filter(Boolean).join(' · ')),
                node('small', `${bookingStatuses[item.status] || item.status} · ${currency.format(item.amount || 0)}`),
                openBooking(item.id, 'Xem chi tiết'));
            return card;
        }, 'Chưa có đơn đặt sân.');
        group('Đơn đặt sân đã hủy', data.cancelledBookings, item => {
            const card = node('article', null, { class: 'sg-actionable-item' });
            card.append(node('strong', item.bookingCode || 'Đơn đã hủy'),
                node('span', [item.venue, item.customer].filter(Boolean).join(' · ')),
                node('small', item.reason || 'Không có ghi chú lý do hủy.'),
                openBooking(item.id, 'Xem chi tiết'));
            return card;
        }, 'Không có đơn hủy gần đây.');
        group('Yêu cầu hoàn tiền đang chờ', data.refundRequests, item => {
            const card = node('article', null, { class: 'sg-actionable-item' });
            card.append(node('strong', item.bookingCode || 'Yêu cầu hoàn tiền'),
                node('span', [item.venue, item.customer].filter(Boolean).join(' · ')),
                node('small', `${currency.format(item.amount || 0)} · ${item.reason || item.status}`),
                openBooking(item.bookingId, 'Mở đơn xử lý'));
            return card;
        }, 'Không có yêu cầu hoàn tiền chờ xử lý.');
        group('Sân mới chờ kiểm duyệt', data.pendingVenues, item => {
            const card = node('article', null, { class: 'sg-actionable-item' });
            const open = action('Mở hồ sơ duyệt', 'button');
            open.addEventListener('click', () => panel.dispatchEvent(new CustomEvent('portal-open-venue-review', { detail: { id: item.id } })));
            card.append(node('strong', item.name), node('span', [item.hostName, item.address].filter(Boolean).join(' · ')), open);
            return card;
        }, 'Không có sân mới chờ duyệt.');
        group('Đánh giá cần kiểm duyệt', data.pendingReviews, item => {
            const card = node('article', null, { class: 'sg-actionable-item' });
            const open = action('Mở kiểm duyệt đánh giá', 'button');
            open.addEventListener('click', () => {
                setView('operations');
                panel.dispatchEvent(new CustomEvent('portal-records', { detail: { kind: 'reviews' } }));
            });
            card.append(node('strong', `${item.venue} · ${item.rating}/5`),
                node('span', [item.customer, item.comment].filter(Boolean).join(' · ')), open);
            return card;
        }, 'Không có đánh giá chờ kiểm duyệt.');
    }
    async function load(pageNumber = 1) {
        let venues, venueTableBody;
        if (host) {
            venues = await api.request(role + '/venues?page=' + pageNumber, secured);
            list.replaceChildren();
        } else {
            const values = new FormData(venueFilter);
            const params = new URLSearchParams({ pendingOnly: 'false', page: String(pageNumber) });
            for (const key of ['search', 'district', 'status', 'sortBy']) {
                const value = String(values.get(key) || '').trim();
                if (value) params.set(key, value);
            }
            venueSummary.textContent = 'Đang tải danh sách sân thể thao…';
            venueGrid.replaceChildren(message('Đang tải dữ liệu sân…'));
            venuePagination.replaceChildren();
            try {
                venues = await api.request('admin/venues?' + params, secured);
            } catch (error) {
                venueSummary.textContent = 'Không tải được danh sách sân thể thao.';
                venueGrid.replaceChildren(message(error.message || 'Vui lòng thử lại sau.'));
                return;
            }
            venues = Array.isArray(venues) ? venues : (Array.isArray(venues?.items) ? venues.items : []);
            const selectedStatus = values.get('status');
            const selectedStatusLabel = statusFilter.selectedOptions[0]?.textContent;
            venueSummary.textContent = `${venues.length} địa điểm phù hợp${selectedStatus ? ` · ${selectedStatusLabel}` : ''} · trang ${pageNumber}`;
            venueGrid.replaceChildren();
            venuePagination.replaceChildren();
            if (!venues.length) {
                venueGrid.append(message('Không tìm thấy sân thể thao phù hợp với bộ lọc.'));
            } else {
                const table = node('table', null, { class: 'sg-table sg-venue-table' });
                table.createCaption().textContent = 'Danh sách sân thể thao';
                const header = table.createTHead().insertRow();
                for (const label of ['Địa điểm', 'Chủ sân', 'Địa chỉ', 'Quận / khu vực', 'Tổng số sân', 'Sân hoạt động', 'Trạng thái', 'Thao tác']) {
                    header.append(node('th', label, { scope: 'col' }));
                }
                const viewport = node('div', null, {
                    class: 'sg-table-scroll', tabindex: '0', role: 'region',
                    'aria-label': 'Danh sách sân thể thao'
                });
                viewport.append(table);
                venueGrid.append(viewport);
                venueTableBody = table.createTBody();
            }
        }
        for (const venue of venues) {
            if (!host) {
                appendVenueRow(venueTableBody, venue, pageNumber);
                continue;
            }
            const card = node('article', null, { class: 'sg-live-booking' });
            const statuses = { draft: 'Bản nháp', pending: 'Chờ Admin duyệt', approved: 'Đã duyệt', rejected: 'Cần bổ sung theo góp ý Admin' };
            card.append(node('h3', venue.name), node('span', statuses[venue.status] || venue.status, { class: 'sg-badge' }),
                node('p', venue.address));
            if (venue.rejectionReason) card.append(node('p', 'Lý do cần bổ sung từ Admin: ' + venue.rejectionReason, { class: 'sg-state' }));
            if (host) {
                const details = node('details');
                details.append(node('summary', 'Chi tiết địa điểm'), node('p', 'Đường dẫn: ' + venue.slug),
                    node('p', 'Quận: ' + (venue.district || 'Chưa cập nhật')));
                if (['draft', 'rejected'].includes(venue.status)) {
                const editor = node('form', null, { class: 'sg-live-form sg-venue-application-edit' });
                field(editor, 'Tên địa điểm', 'name', { required: '', maxlength: 120 }).value = venue.name || '';
                field(editor, 'Địa chỉ', 'address', { required: '', maxlength: 300 }).value = venue.address || '';
                field(editor, 'Quận / khu vực', 'district', { maxlength: 120 }).value = venue.district || '';
                field(editor, 'Mô tả địa điểm', 'description', { maxlength: 2000 }, 'textarea').value = venue.description || '';
                field(editor, 'Ảnh đại diện (URL HTTPS)', 'coverImage', { maxlength: 500, type: 'url', placeholder: 'https://...' }).value = venue.coverImage || '';
                editor.append(action('Lưu thông tin bổ sung'));
                details.append(editor);
                wire(editor, status, async values => {
                    await write('host/venues/' + encodeURIComponent(venue.id), 'PUT', {
                        name: values.get('name'), address: values.get('address'),
                        district: values.get('district') || null, description: values.get('description') || null,
                        coverImage: values.get('coverImage') || null
                    });
                    status.textContent = 'Đã lưu thông tin. Hãy gửi xét duyệt lại khi hồ sơ đã đầy đủ.';
                    await load(pageNumber);
                });
                }
                const courts = action('Quản lý sân', 'button');
                courts.addEventListener('click', () => hostActions.manageCourts(venue)
                    .catch(error => { status.textContent = error.message; }));
                const services = action('Quản lý dịch vụ', 'button');
                services.addEventListener('click', () => hostActions.manageServices(venue)
                    .catch(error => { status.textContent = error.message; }));
                const tools = node('div', null, { class: 'sg-live-actions' });
                tools.append(courts, services);
                card.append(details, tools);
            }
            if (['draft', 'rejected'].includes(venue.status)) {
                const form = node('form', null, { class: 'sg-live-form' });
                form.append(action('Gửi xét duyệt'));
                card.append(form);
                wire(form, status, async (values, button) => {
                    if (!await confirmAction('Xác nhận cập nhật địa điểm này?')) { status.textContent = ''; return; }
                    await write(role + '/venues/' + venue.id + '/submit', 'POST');
                    status.textContent = 'Đã cập nhật địa điểm.';
                    await load(pageNumber);
                });
            }
            list.append(card);
        }
        for (const [label, next] of [['Trang trước', pageNumber - 1], ['Trang sau', pageNumber + 1]]) {
            if (next < 1 || (next > pageNumber && venues.length < 30)) continue;
            const button = action(label, 'button');
            button.addEventListener('click', () => load(next).catch(error => { status.textContent = error.message; }));
            (host ? list : venuePagination).append(button);
        }
    }

    function appendVenueRow(body, venue, pageNumber) {
        const statuses = {
            draft: ['Bản nháp', 'draft'], pending: ['Chờ duyệt', 'pending'],
            approved: ['Đang hoạt động', 'approved'], rejected: ['Cần Host bổ sung', 'rejected']
        };
        const [statusLabel, statusClass] = statuses[venue.status] || [venue.status, ''];
        const row = body.insertRow();
        const identity = node('td');
        identity.append(node('strong', venue.name), node('small', venue.slug || '—', { class: 'sg-venue-code' }));
        row.append(identity, node('td', venue.hostName || 'Chưa cập nhật'), node('td', venue.address || '—'), node('td', venue.district || 'Chưa cập nhật'),
            node('td', venue.courtCount ?? 0), node('td', venue.activeCourtCount ?? 0));
        const statusCell = node('td');
        statusCell.append(node('span', statusLabel, { class: 'sg-venue-status ' + statusClass }));
        if (venue.rejectionReason) {
            statusCell.append(node('small', 'Lý do: ' + venue.rejectionReason, { class: 'sg-venue-rejection' }));
        }
        row.append(statusCell);
        const actions = row.insertCell();
        const courtsButton = action('Xem hồ sơ đăng ký', 'button');
        courtsButton.setAttribute('aria-expanded', 'false');
        actions.append(courtsButton);
        let courtDetailsRow;
        courtsButton.addEventListener('click', async () => {
            if (courtDetailsRow) {
                const opening = courtDetailsRow.hidden;
                courtDetailsRow.hidden = !opening;
                courtsButton.setAttribute('aria-expanded', String(opening));
                return;
            }
            courtsButton.disabled = true;
            try {
                const details = await api.request('admin/venues/' + encodeURIComponent(venue.id) + '/review-details', secured);
                courtDetailsRow = node('tr', null, { class: 'sg-venue-courts-row' });
                const detailsCell = node('td', null, { colspan: '8' });
                const detailPanel = node('section', null, { class: 'sg-venue-courts' });
                detailPanel.append(node('h3', 'Hồ sơ đăng ký: ' + details.name));
                const summary = node('dl', null, { class: 'sg-booking-detail-grid' });
                for (const [label, value] of [
                    ['Chủ sân', details.hostName], ['Trạng thái', details.status], ['Mã địa điểm', details.slug],
                    ['Địa chỉ', [details.address, details.ward, details.district, details.city].filter(Boolean).join(', ')],
                    ['Điện thoại liên hệ', details.phone], ['Mô tả', details.description]
                ]) summary.append(node('dt', label), node('dd', value || 'Chưa cung cấp'));
                detailPanel.append(summary);
                const safeImageUrl = value => {
                    try {
                        const parsed = new URL(value, location.href);
                        return ['https:', 'http:'].includes(parsed.protocol) ? parsed.href : null;
                    } catch { return null; }
                };
                const coverUrl = safeImageUrl(details.coverImage);
                if (coverUrl) detailPanel.append(node('a', 'Mở ảnh đại diện địa điểm', {
                    href: coverUrl, target: '_blank', rel: 'noopener noreferrer'
                }));
                if (details.images?.length) {
                    detailPanel.append(node('h4', 'Ảnh địa điểm'));
                    for (const image of details.images) {
                        const imageUrl = safeImageUrl(image.url);
                        if (imageUrl) detailPanel.append(node('a', image.altText || 'Xem ảnh', {
                            href: imageUrl, target: '_blank', rel: 'noopener noreferrer'
                        }));
                    }
                }
                detailPanel.append(node('h4', 'Các sân đã đăng ký'));
                const courts = details.courts || [];
                const canBeListed = courts.some(court => court.active && court.sportActive);
                if (!canBeListed) {
                    detailPanel.append(message('Chưa có sân con và môn thể thao đang hoạt động để xuất hiện trong danh mục. Admin chỉ có thể gửi yêu cầu bổ sung cho đến khi Host đăng ký đủ.'));
                }
                if (!courts.length) {
                    detailPanel.append(message('Host chưa bổ sung sân con; hãy yêu cầu cập nhật trước khi duyệt.'));
                } else {
                    const table = node('table', null, { class: 'sg-table' });
                    const header = table.createTHead().insertRow();
                    for (const label of ['Tên sân', 'Môn thể thao', 'Mặt sân', 'Sức chứa', 'Khu vực', 'Giá cơ bản', 'Mô tả', 'Trạng thái']) header.append(node('th', label, { scope: 'col' }));
                    const body = table.createTBody();
                    for (const court of courts) {
                        const courtRow = body.insertRow();
                        courtRow.append(node('td', court.name), node('td', court.sport),
                            node('td', court.surfaceType || 'Chưa cung cấp'),
                            node('td', `${court.capacity ?? '—'} người`),
                            node('td', court.indoor ? 'Trong nhà' : 'Ngoài trời'),
                            node('td', currency.format(court.basePrice || 0)),
                            node('td', court.description || '—'),
                            node('td', court.active ? 'Đang bật' : 'Đang tắt'));
                    }
                    detailPanel.append(table);
                }
                for (const [title, items, getText] of [
                    ['Tiện ích', details.amenities, item => item.name],
                    ['Dịch vụ', details.services, item => `${item.name} · ${currency.format(item.price || 0)}${item.unit ? ' / ' + item.unit : ''}`]
                ]) {
                    detailPanel.append(node('h4', title));
                    detailPanel.append(items?.length
                        ? node('p', items.map(getText).join(' · '))
                        : message('Chưa đăng ký.'));
                }
                detailsCell.append(detailPanel);
                courtDetailsRow.append(detailsCell);
                row.after(courtDetailsRow);
                courtsButton.setAttribute('aria-expanded', 'true');
                if (venue.status === 'pending') {
                    for (const decision of actions.querySelectorAll('.sg-venue-review button')) {
                        decision.disabled = decision.value === 'approve' && !canBeListed;
                    }
                }
            } catch (error) {
                status.textContent = error.message;
            } finally {
                courtsButton.disabled = false;
            }
        });
        if (venue.status === 'pending') {
            const review = node('form', null, { class: 'sg-venue-review sg-venue-table-review' });
            field(review, 'Lý do cần Host bổ sung (bắt buộc)', 'reason', { maxlength: 500 });
            const approve = action('Duyệt địa điểm');
            approve.value = 'approve';
            approve.disabled = true;
            const reject = action('Gửi yêu cầu bổ sung');
            reject.value = 'reject';
            reject.disabled = true;
            reject.classList.add('sg-button-danger');
            review.append(approve, reject);
            wire(review, status, async (values, button) => {
                const approveVenue = button?.value === 'approve';
                const reason = String(values.get('reason') || '').trim();
                if (!approveVenue && !reason) throw new Error('Vui lòng nhập nội dung cần Host bổ sung.');
                await write('admin/venues/' + venue.id + '/review', 'POST', {
                    approve: approveVenue, reason: approveVenue ? null : reason
                });
                status.textContent = approveVenue ? 'Đã duyệt địa điểm.' : 'Đã gửi lý do bổ sung cho Host.';
                await load(pageNumber);
            });
            actions.append(review);
        }
    }
    panel.addEventListener('portal-view-change', event => {
        if (event.detail?.target === 'venues') {
            load().catch(error => {
                venueSummary.textContent = 'Không tải được danh sách sân thể thao.';
                venueGrid.replaceChildren(message(error.message || 'Vui lòng thử lại sau.'));
            });
        }
    });
    if (!host) {
        panel.addEventListener('portal-open-venue-review', () => {
            const statusControl = venueFilter.elements.namedItem('status');
            if (statusControl) statusControl.value = 'pending';
            setView('venues');
        });
    }
    await load();
}
