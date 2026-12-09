import { confirmAction } from './ui-components.js';
import { api, currency, secured, write, node, field, action, message, wire } from './live-pages.js';
import { portalLayout, revenuePanel } from './portal-layout.js';

export async function management(role, setup) {
    const host = role === 'host';
    const { panel, guest } = portalLayout(role);
    if (guest) return;
    const totals = await api.request(role + '/dashboard', secured);
    const stats = node('dl', null, { class: 'sg-kpis', id: 'overview' });
    for (const [label, value] of [['Địa điểm', totals.venues], ['Sân', totals.courts],
        ['Đơn đặt sân', totals.bookings], ['Thanh toán thành công', currency.format(totals.successfulPayments)]]) {
        const item = node('div', null, { class: 'sg-card' });
        item.append(node('dt', label), node('dd', value));
        stats.append(item);
    }
    panel.append(stats);
    const status = message('');
    status.className = 'sg-portal-notice';
    const list = node('div');
    const venueHeading = node('h2', host ? 'Địa điểm của bạn' : 'Địa điểm chờ duyệt', { id: 'venues' });
    panel.append(venueHeading, status, list);
    const operations = node('div', null, { id: 'operations', class: 'sg-portal-section' });
    const voucherPanel = node('div', null, { id: 'vouchers', class: 'sg-portal-section' });
    const vouchers = action('Quản lý voucher', 'button');
    vouchers.id = 'manage-vouchers';
    panel.insertBefore(vouchers, list);
    panel.append(voucherPanel);
    vouchers.addEventListener('click', () => manageVouchers().catch(error => { status.textContent = error.message; }));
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
    if (!host) {
        const directory = node('section', null, { id: 'venue-directory', class: 'sg-card sg-portal-section' });
        const show = action('Tải danh sách địa điểm', 'button');
        const results = node('div');
        directory.append(node('h2', 'Địa điểm toàn hệ thống'), show, results);
        panel.append(directory);
        async function showDirectory(page = 1) {
            results.replaceChildren(message('Đang tải địa điểm…'));
            try {
                const venues = await api.request('admin/venues?pendingOnly=false&page=' + page, secured);
                results.replaceChildren(...venues.map(venue => node('p', [venue.name, venue.address, venue.status].join(' · '))));
                if (!venues.length) results.append(message('Không có địa điểm trên trang này.'));
                for (const [label, next] of [['Trang trước', page - 1], ['Trang sau', page + 1]]) {
                    if (next < 1 || (next > page && venues.length < 30)) continue;
                    const pageButton = action(label, 'button');
                    pageButton.addEventListener('click', () => showDirectory(next));
                    results.append(pageButton);
                }
            } catch (error) {
                results.replaceChildren(node('p', error.message, { role: 'alert' }));
            }
        }
        show.addEventListener('click', () => showDirectory());
    }
    panel.append(revenuePanel(role));
    async function load(pageNumber = 1) {
        const venues = await api.request(role + '/venues?page=' + pageNumber, secured);
        list.replaceChildren();
        if (!venues.length) list.append(message('Không có địa điểm trên trang này.'));
        for (const venue of venues) {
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
            if (!host || ['draft', 'rejected'].includes(venue.status)) {
                const form = node('form', null, { class: 'sg-live-form' });
                if (!host) {
                    field(form, 'Lý do nếu từ chối', 'reason', { maxlength: 500 });
                    const approve = action('Duyệt');
                    approve.value = 'approve';
                    const reject = action('Từ chối');
                    reject.value = 'reject';
                    form.append(approve, reject);
                } else {
                    form.append(action('Gửi xét duyệt'));
                }
                card.append(form);
                wire(form, status, async (values, button) => {
                    if (!await confirmAction('Xác nhận cập nhật địa điểm này?')) { status.textContent = ''; return; }
                    await write(role + '/venues/' + venue.id + (host ? '/submit' : '/review'),
                        'POST', host ? undefined : { approve: button?.value === 'approve', reason: values.get('reason') });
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
            list.append(button);
        }
    }
    await load();
}
