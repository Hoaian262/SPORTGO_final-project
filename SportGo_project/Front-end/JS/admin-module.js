import { confirmAction } from './ui-components.js';
import { api, currency, secured, write, node, field, action, message, wire, run } from './live-pages.js';

import { management } from './staff-module.js';

function setupAdmin({ panel, operations, status }) {
    panel.append(operations);
    const filter = node('form', null, { class: 'sg-live-form' });
    const resource = field(filter, 'Dữ liệu quản trị', 'resource', {}, 'select');
    const resources = { users: 'Tài khoản', hosts: 'Chủ sân', courts: 'Sân', sports: 'Môn thể thao',
        bookings: 'Đơn đặt', payments: 'Thanh toán', reconciliation: 'Cần đối soát',
        vouchers: 'Voucher', reviews: 'Đánh giá', refunds: 'Yêu cầu hoàn tiền' };
    for (const [key, label] of Object.entries(resources)) {
        resource.append(node('option', label, { value: key }));
    }
    filter.append(action('Xem dữ liệu'));
    const records = node('div');
    panel.addEventListener('portal-records', event => {
        const kind = event.detail;
        if (!Object.hasOwn(resources, kind)) return;
        resource.value = kind;
        showRecords(kind).catch(error => { status.textContent = error.message; });
    });
    operations.append(node('h2', 'Hồ sơ hệ thống'), filter, records);
    const fields = { id: 'Mã', name: 'Tên', role: 'Vai trò', active: 'Hoạt động',
        venue: 'Địa điểm', sport: 'Môn', slug: 'Đường dẫn', code: 'Mã tham chiếu',
        status: 'Trạng thái', amount: 'Số tiền', reference: 'Mã giao dịch',
        booking: 'Mã đơn', provider: 'Nhà cung cấp', discountType: 'Loại giảm',
        discountValue: 'Mức giảm', expiresAt: 'Hết hạn', rating: 'Điểm',
        comment: 'Nhận xét', visible: 'Hiển thị', reason: 'Lý do' };
    async function showRecords(kind, number = 1) {
        const source = await api.request('admin/records/' + (kind === 'hosts' ? 'users' : kind) + '?page=' + number, secured);
        const rows = kind === 'hosts' ? source.filter(row => row.role === 'host') : source;
        records.replaceChildren();
        if (kind === 'hosts') records.append(message('Danh sách chủ sân được lọc từ trang tài khoản hiện tại.'));
        if (kind === 'refunds' || kind === 'reconciliation') {
            records.append(node('p', 'API Integration Pending · thao tác xử lý giao dịch tại cổng thanh toán.', { class: 'sg-state' }));
        }
        if (!rows.length) records.append(message('Không có dữ liệu trên trang này.'));
        const table = node('table', null, { class: 'sg-table' });
        table.createCaption().textContent = resources[kind];
        const columns = Object.keys(fields).filter(key => key !== 'id' && rows.some(row => Object.hasOwn(row, key)));
        const header = table.createTHead().insertRow();
        for (const key of columns) header.append(node('th', fields[key], { scope: 'col' }));
        const editable = ['reviews', 'users', 'hosts'].includes(kind);
        if (editable) header.append(node('th', 'Thao tác', { scope: 'col' }));
        const body = table.createTBody();
        for (const row of rows) {
            const entry = body.insertRow();
            for (const key of columns) {
                const value = row[key];
                if (value == null) { entry.append(node('td', '—')); continue; }
                const display = key === 'amount' ? currency.format(value)
                    : typeof value === 'boolean' ? (value ? 'Có' : 'Không') : value;
                entry.append(node('td', display));
            }
            const controls = editable ? entry.insertCell() : null;
            if (kind === 'reviews' || (['users', 'hosts'].includes(kind) && ['customer', 'host'].includes(row.role))) {
                const form = node('form');
                const isReview = kind === 'reviews';
                const button = action(isReview ? (row.visible ? 'Ẩn đánh giá' : 'Hiện đánh giá')
                    : (row.active ? 'Vô hiệu hóa' : 'Kích hoạt'));
                form.append(button);
                controls.append(form);
                wire(form, status, async () => {
                    if (!await confirmAction('Xác nhận thay đổi bản ghi này?')) { status.textContent = ''; return; }
                    const route = 'admin/' + (isReview ? 'reviews' : 'users') + '/' + row.id + (isReview ? '/visibility' : '/active');
                    await write(route, 'PUT', isReview ? { visible: !row.visible } : { active: !row.active });
                    status.textContent = 'Đã cập nhật.';
                    await showRecords(kind, number);
                });
            }
        }
        if (rows.length) {
            const viewport = node('div', null, { class: 'sg-table-scroll', tabindex: '0', role: 'region', 'aria-label': resources[kind] });
            viewport.append(table);
            records.append(viewport);
        }
        for (const [label, next] of [['Trang trước', number - 1], ['Trang sau', number + 1]]) {
            if (next < 1 || (next > number && source.length < 30)) continue;
            const button = action(label, 'button');
            button.addEventListener('click', () => showRecords(kind, next)
                .catch(error => { status.textContent = error.message; }));
            records.append(button);
        }
    }
    wire(filter, status, async values => {
        await showRecords(values.get('resource'));
        status.textContent = '';
    });
}

run(() => management('admin', setupAdmin));
