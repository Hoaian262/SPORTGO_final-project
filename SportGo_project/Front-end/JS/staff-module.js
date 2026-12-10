import { confirmAction } from './ui-components.js';
import { api, currency, secured, write, node, field, action, message, wire } from './live-pages.js';
import { portalLayout, revenuePanel } from './portal-layout.js';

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
    let revenueChart, attentionList;
    if (!host) {
        const chartSection = node('section', null, { class: 'sg-card sg-overview-revenue' });
        chartSection.dataset.portalView = 'overview';
        revenueChart = node('div', null, { class: 'sg-revenue-chart', 'aria-live': 'polite' });
        chartSection.append(node('h2', 'Doanh thu 6 tháng gần nhất'), revenueChart);
        const attentionSection = node('section', null, { class: 'sg-card sg-overview-attention' });
        attentionSection.dataset.portalView = 'overview';
        attentionList = node('div', null, { class: 'sg-attention-list', 'aria-live': 'polite' });
        attentionSection.append(node('h2', 'Thông báo cần xử lý'), attentionList);
        panel.append(chartSection, attentionSection);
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
        const statusFilter = field(venueFilter, 'Trạng thái', 'status', {}, 'select');
        for (const [value, label] of [
            ['', 'Tất cả trạng thái'], ['pending', 'Chờ duyệt'], ['approved', 'Đang hoạt động'],
            ['rejected', 'Đã từ chối'], ['draft', 'Bản nháp']
        ]) statusFilter.append(node('option', label, { value }));
        const sortFilter = field(venueFilter, 'Sắp xếp', 'sortBy', {}, 'select');
        for (const [value, label] of [
            ['review-first', 'Chờ duyệt trước'], ['newest', 'Mới tạo trước'], ['oldest', 'Cũ trước'],
            ['name', 'Tên A đến Z'], ['courts', 'Nhiều sân trước']
        ]) sortFilter.append(node('option', label, { value }));
        sortFilter.value = 'review-first';
        venueFilter.append(action('Lọc địa điểm'));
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
    const revenue = revenuePanel(role);
    revenue.dataset.portalView = 'revenue';
    panel.append(revenue);
    setView('overview');
    if (!host) loadAdminOverview().catch(error => {
        revenueChart.replaceChildren(message('Không thể tải biểu đồ doanh thu: ' + error.message));
        attentionList.replaceChildren(message('Không thể tải thông báo: ' + error.message));
    });
    async function loadAdminOverview() {
        const [revenueRows, attention] = await Promise.all([
            api.request('admin/revenue', secured),
            api.request('admin/attention', secured)
        ]);
        revenueChart.replaceChildren();
        if (!revenueRows.length) {
            revenueChart.append(message('Chưa có dữ liệu doanh thu.'));
        } else {
            const maxRevenue = Math.max(1, ...revenueRows.map(item => Number(item.revenue) || 0));
            const compactCurrency = new Intl.NumberFormat('vi-VN', {
                notation: 'compact', maximumFractionDigits: 1
            });
            const monthName = new Intl.DateTimeFormat('vi-VN', { month: 'short', year: '2-digit' });
            const columns = node('div', null, { class: 'sg-revenue-columns', role: 'list',
                'aria-label': 'Doanh thu theo tháng trong sáu tháng gần nhất' });
            for (const item of revenueRows) {
                const revenueValue = Number(item.revenue) || 0;
                const month = new Date(item.month + '-01T12:00:00+07:00');
                const column = node('div', null, { class: 'sg-revenue-column', role: 'listitem',
                    'aria-label': `${monthName.format(month)}: ${currency.format(revenueValue)}, ${item.transactions} giao dịch` });
                const amount = node('span', compactCurrency.format(revenueValue), { class: 'sg-revenue-amount', 'aria-hidden': 'true' });
                const track = node('div', null, { class: 'sg-revenue-track', 'aria-hidden': 'true' });
                const bar = node('div', null, { class: 'sg-revenue-bar' });
                bar.style.height = Math.max(2, revenueValue / maxRevenue * 100) + '%';
                track.append(bar);
                column.append(amount, track, node('strong', monthName.format(month)),
                    node('small', (item.transactions || 0) + ' giao dịch'));
                columns.append(column);
            }
            revenueChart.append(columns);
        }

        attentionList.replaceChildren();
        if (!attention.length) {
            attentionList.append(message('Không có đơn hủy hoặc yêu cầu hoàn tiền cần chú ý.'));
            return;
        }
        for (const item of attention) {
            const isRefund = item.kind === 'refund_request';
            const alert = node('article', null, { class: 'sg-attention-item' });
            const summary = node('div');
            summary.append(node('strong', isRefund ? 'Yêu cầu hoàn tiền' : 'Đơn đặt sân đã hủy'),
                node('span', [item.code, item.customer].filter(Boolean).join(' · ') || 'Đơn đặt sân'));
            if (item.description) summary.append(node('small', item.description));
            const open = action(isRefund ? 'Mở yêu cầu' : 'Xem và xử lý', 'button');
            open.addEventListener('click', () => {
                setView('operations');
                panel.dispatchEvent(new CustomEvent('portal-records', {
                    detail: isRefund ? 'refunds' : { kind: 'bookings', bookingId: item.id }
                }));
            });
            alert.append(summary, open);
            attentionList.append(alert);
        }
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
            venues = await api.request('admin/venues?' + params, secured);
            venueSummary.textContent = `${venues.length} sân thể thao trên trang ${pageNumber}`;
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
            const statuses = { draft: 'Bản nháp', pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối' };
            card.append(node('h3', venue.name), node('span', statuses[venue.status] || venue.status, { class: 'sg-badge' }),
                node('p', venue.address));
            if (venue.rejectionReason) card.append(node('p', venue.rejectionReason));
            if (host) {
                const details = node('details');
                details.append(node('summary', 'Chi tiết địa điểm'), node('p', 'Đường dẫn: ' + venue.slug),
                    node('p', 'Quận: ' + (venue.district || 'Chưa cập nhật')));
                if (['draft', 'rejected'].includes(venue.status)) {
                    details.append(node('p', 'API Integration Pending · dữ liệu đọc dành cho biểu mẫu chỉnh sửa đầy đủ.', { class: 'sg-state' }));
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
            approved: ['Đang hoạt động', 'approved'], rejected: ['Đã từ chối', 'rejected']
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
        const courtsButton = action('Xem sân', 'button');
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
                const courts = await api.request('admin/venues/' + encodeURIComponent(venue.id) + '/courts', secured);
                courtDetailsRow = node('tr', null, { class: 'sg-venue-courts-row' });
                const detailsCell = node('td', null, { colspan: '8' });
                const detailPanel = node('section', null, { class: 'sg-venue-courts' });
                detailPanel.append(node('h3', 'Các sân thuộc ' + venue.name));
                if (!courts.length) {
                    detailPanel.append(message('Địa điểm này chưa có sân thể thao.'));
                } else {
                    const table = node('table', null, { class: 'sg-table' });
                    const header = table.createTHead().insertRow();
                    for (const label of ['Tên sân', 'Môn thể thao', 'Trạng thái']) header.append(node('th', label, { scope: 'col' }));
                    const body = table.createTBody();
                    for (const court of courts) {
                        const courtRow = body.insertRow();
                        courtRow.append(node('td', court.name), node('td', court.sport),
                            node('td', court.active ? 'Đang hoạt động' : 'Đã tắt'));
                    }
                    detailPanel.append(table);
                }
                detailsCell.append(detailPanel);
                courtDetailsRow.append(detailsCell);
                row.after(courtDetailsRow);
                courtsButton.setAttribute('aria-expanded', 'true');
            } catch (error) {
                status.textContent = error.message;
            } finally {
                courtsButton.disabled = false;
            }
        });
        if (venue.status === 'pending') {
            const review = node('form', null, { class: 'sg-venue-review sg-venue-table-review' });
            field(review, 'Lý do từ chối (bắt buộc khi từ chối)', 'reason', { maxlength: 500 });
            const approve = action('Duyệt địa điểm');
            approve.value = 'approve';
            const reject = action('Từ chối');
            reject.value = 'reject';
            reject.classList.add('sg-button-danger');
            review.append(approve, reject);
            wire(review, status, async (values, button) => {
                const approveVenue = button?.value === 'approve';
                const reason = String(values.get('reason') || '').trim();
                if (!approveVenue && !reason) throw new Error('Vui lòng nhập lý do từ chối địa điểm.');
                await write('admin/venues/' + venue.id + '/review', 'POST', {
                    approve: approveVenue, reason: approveVenue ? null : reason
                });
                status.textContent = approveVenue ? 'Đã duyệt địa điểm.' : 'Đã từ chối địa điểm.';
                await load(pageNumber);
            });
            actions.append(review);
        }
    }
    await load();
}
