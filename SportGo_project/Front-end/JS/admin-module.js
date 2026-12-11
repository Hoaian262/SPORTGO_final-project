import { confirmAction } from './ui-components.js';
import { api, currency, secured, write, node, field, action, message, wire, run } from './live-pages.js';

import { management } from './staff-module.js';

function setupAdmin({ panel, operations, status }) {
    panel.append(operations);
    const filter = node('form', null, { class: 'sg-live-form' });
    const resource = field(filter, 'Dữ liệu quản trị', 'resource', {}, 'select');
    const resources = { users: 'Tài khoản', sports: 'Môn thể thao',
        bookings: 'Đơn đặt sân',
        vouchers: 'Voucher', reviews: 'Đánh giá' };
    for (const [key, label] of Object.entries(resources)) {
        resource.append(node('option', label, { value: key }));
    }
    filter.append(action('Xem dữ liệu'));
    const records = node('div');
    panel.addEventListener('portal-records', event => {
        const detail = event.detail;
        const kind = typeof detail === 'string' ? detail : detail?.kind;
        if (!Object.hasOwn(resources, kind)) return;
        resource.value = kind;
        showRecords(kind).then(() => detail?.bookingId ? showBookingDetails(detail.bookingId) : undefined)
            .catch(error => { status.textContent = error.message; });
    });
    const recordsHeading = node('h2', 'Hồ sơ hệ thống');
    operations.append(recordsHeading, filter, records);
    const fields = {
        id: 'Mã',
        name: 'Tên',
        role: 'Vai trò',
        active: 'Hoạt động',
        venue: 'Địa điểm',
        voucher: 'Mã voucher',
        paymentStatus: 'Thanh toán',
        sport: 'Môn',
        slug: 'Đường dẫn',
        code: 'Mã voucher',
        status: 'Trạng thái',
        amount: 'Số tiền',
        reference: 'Mã giao dịch',
        booking: 'Mã đơn',
        provider: 'Nhà cung cấp',
        discountType: 'Loại giảm',
        discountValue: 'Mức giảm',
        expiresAt: 'Hết hạn',
        rating: 'Điểm',
        comment: 'Nhận xét',
        visible: 'Hiển thị',
        reason: 'Lý do'
    };
    const bookingStatusNames = {
        pending_payment: 'Chờ thanh toán', confirmed: 'Đã xác nhận', cancelled: 'Đã hủy',
        completed: 'Hoàn tất', expired: 'Hết hạn', refunded: 'Đã hoàn tiền'
    };
    const paymentStatusNames = {
        pending: 'Đang chờ thanh toán', success: 'Đã thanh toán', failed: 'Thất bại',
        requires_review: 'Cần đối soát', refunded: 'Đã hoàn tiền', not_paid: 'Chưa thanh toán'
    };
    async function showRecords(kind, number = 1) {
        const source = await api.request('admin/records/' + kind + '?page=' + number, secured);
        const rows = source;
        records.replaceChildren();
        recordsHeading.textContent = 'Hồ sơ hệ thống';
        filter.hidden = false;
        if (kind === 'users') {
            const addAccount = action('Thêm tài khoản', 'button');
            addAccount.addEventListener('click', () => showAccountForm(number));
            records.append(addAccount);
        }
        if (!rows.length) records.append(message('Không có dữ liệu trên trang này.'));
        const table = node('table', null, { class: 'sg-table' });
        table.createCaption().textContent = resources[kind];
        const columns = Object.keys(fields).filter(key => key !== 'id' && rows.some(row => Object.hasOwn(row, key)));
        const header = table.createTHead().insertRow();
        for (const key of columns) header.append(node('th', fields[key], { scope: 'col' }));
        const editable = ['reviews', 'users'].includes(kind);
        const hasActions = editable || kind === 'bookings';
        if (hasActions) header.append(node('th', 'Thao tác', { scope: 'col' }));
        const body = table.createTBody();
        for (const row of rows) {
            const entry = body.insertRow();
            for (const key of columns) {
                const value = row[key];
                if (value == null) { entry.append(node('td', '—')); continue; }
                const display = key === 'amount' ? currency.format(value)
                    : key === 'status' && kind === 'bookings' ? (bookingStatusNames[value] || value)
                    : key === 'paymentStatus' ? (paymentStatusNames[value] || value)
                    : typeof value === 'boolean' ? (value ? 'Có' : 'Không') : value;
                entry.append(node('td', display));
            }
            const controls = hasActions ? entry.insertCell() : null;
            if (kind === 'bookings') {
                const detail = action('Xem chi tiết', 'button');
                detail.addEventListener('click', () => showBookingDetails(row.id)
                    .catch(error => { status.textContent = error.message; }));
                controls.append(detail);
            }
            if (kind === 'reviews' || (kind === 'users' && ['customer', 'host'].includes(row.role))) {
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
            if (kind === 'users' && ['customer', 'host'].includes(row.role)) {
                const remove = action('Xóa tài khoản', 'button');
                remove.addEventListener('click', async () => {
                    remove.disabled = true;
                    try {
                        if (!await confirmAction('Bạn có chắc muốn xóa tài khoản này? Tài khoản sẽ không thể đăng nhập lại.')) return;
                        await write('admin/users/' + encodeURIComponent(row.id), 'DELETE');
                        status.textContent = 'Đã xóa tài khoản.';
                        await showRecords(kind, number);
                    } catch (error) {
                        status.textContent = error.message;
                    } finally {
                        remove.disabled = false;
                    }
                });
                controls.append(remove);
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

    function showAccountForm(number) {
        recordsHeading.textContent = 'Thêm tài khoản';
        filter.hidden = true;
        records.replaceChildren();

        const back = action('Quay lại danh sách', 'button');
        back.addEventListener('click', () => showRecords('users', number)
            .catch(error => { status.textContent = error.message; }));
        const createForm = node('form', null, { class: 'sg-live-form sg-account-create-form' });
        field(createForm, 'Họ và tên', 'fullName', { required: '', maxlength: '120', autocomplete: 'name' });
        field(createForm, 'Email', 'email', { required: '', maxlength: '254', type: 'email', autocomplete: 'email' });
        field(createForm, 'Mật khẩu tạm thời', 'password', {
            required: '', minlength: '8', maxlength: '256', type: 'password', autocomplete: 'new-password'
        });
        const role = field(createForm, 'Loại tài khoản', 'role', {}, 'select');
        role.append(node('option', 'Khách hàng', { value: 'customer' }),
            node('option', 'Chủ sân', { value: 'host' }));
        createForm.append(action('Thêm tài khoản'));
        records.append(back, createForm);
        wire(createForm, status, async values => {
            await write('admin/users', 'POST', {
                fullName: values.get('fullName'), email: values.get('email'),
                password: values.get('password'), role: values.get('role')
            });
            await showRecords('users', number);
            status.textContent = 'Đã thêm tài khoản.';
        });
    }

    async function showBookingDetails(id) {
        const booking = await api.request('admin/bookings/' + encodeURIComponent(id), secured);
        const dialog = node('dialog', null, { class: 'sg-booking-dialog', 'aria-labelledby': 'sg-booking-dialog-title' });
        const header = node('header', null, { class: 'sg-booking-dialog-header' });
        const title = node('h2', 'Chi tiết đơn ' + (booking.bookingCode || ''), { id: 'sg-booking-dialog-title' });
        const close = action('Đóng', 'button');
        close.addEventListener('click', () => dialog.close());
        header.append(title, close);
        const body = node('div', null, { class: 'sg-booking-dialog-body' });
        const statusNames = {
            pending_payment: 'Chờ thanh toán', confirmed: 'Đã xác nhận', cancelled: 'Đã hủy',
            completed: 'Hoàn tất', expired: 'Hết hạn', refunded: 'Đã hoàn tiền'
        };
        const details = node('dl', null, { class: 'sg-booking-detail-grid' });
        const dateTime = new Intl.DateTimeFormat('vi-VN', {
            dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh'
        });
        const displayDate = value => value ? dateTime.format(new Date(value)) : '—';
        for (const [label, value] of [
            ['Trạng thái', statusNames[booking.status] || booking.status || '—'],
            ['Địa điểm', booking.venueName], ['Khách hàng', booking.customerName],
            ['Số điện thoại', booking.customerPhone], ['Email', booking.customerEmail],
            ['Thanh toán hiện tại', paymentStatusNames[booking.payments?.[0]?.status] || booking.payments?.[0]?.status || 'Chưa thanh toán'],
            ['Ngày tạo đơn', displayDate(booking.createdAt)], ['Mã voucher', booking.voucherCode || 'Không áp dụng'],
            ['Thời điểm gửi yêu cầu hoàn tiền (nếu có)', displayDate(booking.refunds?.[0]?.createdAt)],
            ['Ghi chú', booking.customerNote]
        ]) {
            details.append(node('dt', label), node('dd', value || '—'));
        }
        body.append(details);

        function appendDetailTable(caption, columns, items, valuesFor) {
            const section = node('section', null, { class: 'sg-booking-detail-section' });
            section.append(node('h3', caption));
            if (!items?.length) {
                section.append(message('Không có dữ liệu.'));
                body.append(section);
                return;
            }
            const table = node('table', null, { class: 'sg-table' });
            table.createCaption().textContent = caption;
            const row = table.createTHead().insertRow();
            for (const column of columns) row.append(node('th', column, { scope: 'col' }));
            const data = table.createTBody();
            for (const item of items) {
                const entry = data.insertRow();
                for (const value of valuesFor(item)) entry.append(node('td', value ?? '—'));
            }
            const scroll = node('div', null, { class: 'sg-table-scroll' });
            scroll.append(table);
            section.append(scroll);
            body.append(section);
        }

        appendDetailTable('Khung giờ và sân', ['Sân', 'Bắt đầu', 'Kết thúc', 'Thành tiền'],
            booking.slots, slot => [slot.courtName, displayDate(slot.startAt), displayDate(slot.endAt), currency.format(slot.unitPrice || 0)]);
        appendDetailTable('Dịch vụ', ['Dịch vụ', 'Số lượng', 'Đơn giá', 'Thành tiền'],
            booking.services, item => [item.name, item.quantity, currency.format(item.unitPrice || 0), currency.format(item.subtotal || 0)]);
        appendDetailTable('Thanh toán của đơn', ['Mã giao dịch', 'Cổng thanh toán', 'Số tiền', 'Trạng thái', 'Thời gian'],
            booking.payments, payment => [payment.reference, payment.provider, currency.format(payment.amount || 0),
                paymentStatusNames[payment.status] || payment.status, displayDate(payment.createdAt)]);
        appendDetailTable('Yêu cầu hoàn tiền', ['Số tiền', 'Lý do', 'Trạng thái', 'Thời điểm gửi'],
            booking.refunds, refund => [currency.format(refund.amount || 0), refund.reason,
                refund.status, displayDate(refund.createdAt)]);
        const paymentStatus = booking.payments?.[0]?.status;
        if (paymentStatus === 'requires_review') {
            body.append(message('Giao dịch đang cần đối soát. Trạng thái và mã giao dịch ở bảng trên là dữ liệu hiện có; hệ thống chưa hỗ trợ xác nhận đối soát từ Admin.'));
        }
        if (booking.status === 'cancelled' && paymentStatus === 'success' && !booking.refunds?.length) {
            body.append(message('Đơn đã thanh toán và đã hủy nhưng chưa có yêu cầu hoàn tiền được ghi nhận. Kiểm tra lý do và thời điểm hủy theo chính sách hiện hành.'));
        }
        const refundable = booking.status === 'cancelled' && paymentStatus === 'success'
            && booking.refunds?.find(refund => !['completed', 'refunded', 'success'].includes(String(refund.status).toLowerCase()));
        if (refundable && booking.payments?.[0]?.provider?.toLowerCase() === 'vnpay') {
            body.append(message('Trước khi hoàn tiền, hãy kiểm tra lý do hủy, thời điểm gửi yêu cầu so với giờ chơi, khoản đã thanh toán và voucher. Chính sách hoàn tiền vẫn cần được admin đối chiếu.'));
            const noteForm = node('form', null, { class: 'sg-live-form' });
            field(noteForm, 'Ghi chú xử lý của admin (không bắt buộc)', 'note', { maxlength: '300' });
            const refundButton = action('Xác nhận yêu cầu hoàn tiền');
            noteForm.append(refundButton);
            noteForm.addEventListener('submit', async event => {
                event.preventDefault();
                if (!await confirmAction(`Xác nhận gửi yêu cầu hoàn ${currency.format(refundable.amount || 0)} qua VNPay? Chỉ hoàn tất khi VNPay xác nhận.`)) return;
                refundButton.disabled = true;
                try {
                    const result = await write(`admin/bookings/${encodeURIComponent(id)}/refunds/${encodeURIComponent(refundable.id)}/process`, 'POST', { note: new FormData(noteForm).get('note') });
                    dialog.close();
                    status.textContent = result?.status === 'refunded'
                        ? 'VNPay xác nhận hoàn tiền; đơn đã chuyển sang Đã hoàn tiền.'
                        : 'VNPay đang xử lý. Đơn chưa được đánh dấu đã hoàn tiền.';
                    await showBookingDetails(id);
                } catch (error) {
                    status.textContent = error.message;
                } finally {
                    refundButton.disabled = false;
                }
            });
            body.append(noteForm);
        }
        if (booking.refunds?.some(refund => !['completed', 'rejected', 'cancelled', 'refunded', 'failed', 'success'].includes(String(refund.status).toLowerCase()))) {
            body.append(message('Đơn có yêu cầu hoàn tiền đang chờ xử lý. Chỉ gửi lại yêu cầu sau khi đã kiểm tra trạng thái giao dịch tại VNPay để tránh hoàn tiền trùng.'));
        }
        const totals = node('dl', null, { class: 'sg-booking-totals' });
        for (const [label, value] of [
            ['Tiền sân', booking.courtSubtotal], ['Dịch vụ', booking.serviceSubtotal],
            ['Giảm giá', booking.discountAmount], ['Tổng cộng', booking.totalAmount]
        ]) totals.append(node('dt', label), node('dd', currency.format(value || 0)));
        body.append(totals);
        if (booking.cancellationReason) body.append(node('p', 'Lý do hủy: ' + booking.cancellationReason, { class: 'sg-state' }));
        const requestedAt = booking.refunds?.[0]?.createdAt;
        const firstSessionAt = booking.slots?.[0]?.startAt;
        if (requestedAt && firstSessionAt) {
            const hoursBefore = (new Date(firstSessionAt) - new Date(requestedAt)) / 3600000;
            const timing = hoursBefore >= 0
                ? `Yêu cầu được gửi trước giờ chơi ${hoursBefore.toFixed(1)} giờ.`
                : `Yêu cầu được gửi sau giờ chơi ${Math.abs(hoursBefore).toFixed(1)} giờ.`;
            body.append(node('p', timing + ' Đối chiếu thời điểm này với chính sách hủy đang áp dụng.', { class: 'sg-state' }));
        }
        dialog.append(header, body);
        dialog.addEventListener('click', event => {
            if (event.target === dialog) dialog.close();
        });
        dialog.addEventListener('close', () => dialog.remove(), { once: true });
        panel.append(dialog);
        dialog.showModal();
    }
    wire(filter, status, async values => {
        await showRecords(values.get('resource'));
        status.textContent = '';
    });

    // Quản lý voucher
    async function manageAdminVouchers() {
        // 1. Tạo khu vực quản lý voucher
        const voucherPanel = node('section', null, {
            id: 'admin-vouchers',
            class: 'sg-card sg-portal-section'
        });
        voucherPanel.dataset.portalView = 'admin-vouchers';

        const voucherContent = node('div');

        voucherPanel.append(
            node('h2', 'Quản lý Voucher'),
            voucherContent
        );

        panel.append(voucherPanel);

        // 2. Tải danh sách voucher
        async function loadAdminVouchers(page = 1) {
            const vouchers = await api.request(
                'admin/vouchers?page=' + page,
                secured
            );

            voucherContent.replaceChildren();

            const addVoucher = action('Thêm voucher', 'button');
            addVoucher.addEventListener('click', () => showAdminVoucherForm(page)
                .catch(error => { status.textContent = error.message; }));
            voucherContent.append(addVoucher);

            if (!vouchers.length) {
                voucherContent.append(message('Chưa có voucher nào.'));
                return;
            }

            // 3. Tạo bảng danh sách
            const table = node('table', null, {
                class: 'sg-table'
            });

            table.createCaption().textContent = 'Danh sách voucher';

            const header = table.createTHead().insertRow();

            for (const label of [
                'Mã voucher',
                'Tên voucher',
                'Địa điểm',
                'Loại giảm',
                'Mức giảm',
                'Ngày hết hạn',
                'Trạng thái',
                'Thao tác'
            ]) {
                header.append(node('th', label, { scope: 'col' }));
            }

            const body = table.createTBody();

            // 4. Hiển thị từng voucher
            for (const voucher of vouchers) {
                const row = body.insertRow();

                const discount = voucher.discountType === 'percentage'
                    ? voucher.discountValue + '%'
                    : currency.format(voucher.discountValue);

                const values = [
                    voucher.code,
                    voucher.name,
                    voucher.venue || 'Toàn hệ thống',
                    voucher.discountType === 'percentage'
                        ? 'Phần trăm'
                        : 'Số tiền cố định',
                    discount,
                    voucher.expiresAt,
                    voucher.active ? 'Đang bật' : 'Đã tắt'
                ];

                for (const value of values) {
                    row.append(node('td', value ?? '—'));
                }

                // 5. Nút bật/tắt voucher
                const controls = row.insertCell();
                const form = node('form');

                form.append(action(
                    voucher.active ? 'Tắt voucher' : 'Bật voucher'
                ));

                controls.append(form);

                wire(form, status, async () => {
                    if (!await confirmAction(
                        'Bạn có chắc muốn thay đổi trạng thái voucher?'
                    )) {
                        status.textContent = '';
                        return;
                    }

                    await write(
                        'admin/vouchers/' + voucher.id + '/active',
                        'PUT',
                        { active: !voucher.active }
                    );

                    status.textContent = 'Đã cập nhật trạng thái voucher.';
                    await loadAdminVouchers(page);
                });
            }

            // 6. Khung hiển thị bảng
            const viewport = node('div', null, {
                class: 'sg-table-scroll',
                tabindex: '0',
                role: 'region',
                'aria-label': 'Danh sách voucher'
            });

            viewport.append(table);
            voucherContent.append(viewport);

            // 7. Phân trang
            for (const [label, next] of [
                ['Trang trước', page - 1],
                ['Trang sau', page + 1]
            ]) {
                if (next < 1 || (next > page && vouchers.length < 30)) {
                    continue;
                }

                const button = action(label, 'button');

                button.addEventListener('click', () => {
                    loadAdminVouchers(next).catch(error => {
                        status.textContent = error.message;
                    });
                });

                voucherContent.append(button);
            }
        }

        async function showAdminVoucherForm(page) {
            const venues = await api.request('admin/venues?pendingOnly=false', secured);
            voucherContent.replaceChildren();

            const back = action('Quay lại danh sách', 'button');
            back.addEventListener('click', () => loadAdminVouchers(page)
                .catch(error => { status.textContent = error.message; }));
            const form = node('form', null, { class: 'sg-live-form sg-voucher-create-form' });
            const venue = field(form, 'Áp dụng tại', 'venueId', {}, 'select');
            venue.append(node('option', 'Toàn hệ thống', { value: '' }));
            for (const item of venues) venue.append(node('option', item.name, { value: item.id }));
            field(form, 'Mã voucher', 'code', { required: '', maxlength: '40', pattern: '[a-zA-Z0-9_-]+' });
            field(form, 'Tên voucher', 'name', { required: '', maxlength: '120' });
            const type = field(form, 'Loại giảm', 'discountType', {}, 'select');
            type.append(node('option', 'Phần trăm', { value: 'percentage' }),
                node('option', 'Số tiền cố định', { value: 'fixed_amount' }));
            const discount = field(form, 'Mức giảm', 'discountValue', {
                type: 'number', min: '1', max: '100', required: ''
            });
            type.addEventListener('change', () => {
                if (type.value === 'percentage') discount.max = '100';
                else discount.removeAttribute('max');
            });
            field(form, 'Đơn hàng tối thiểu (₫)', 'minOrderAmount', {
                type: 'number', min: '0', value: '0'
            });
            field(form, 'Mức giảm tối đa (₫)', 'maxDiscount', { type: 'number', min: '1' });
            field(form, 'Tổng lượt sử dụng', 'usageLimit', { type: 'number', min: '1' });
            field(form, 'Lượt dùng mỗi khách', 'perUserLimit', { type: 'number', min: '1', value: '1' });
            field(form, 'Thời gian bắt đầu (giờ Việt Nam)', 'startsAt', { type: 'datetime-local', required: '' });
            field(form, 'Thời gian hết hạn (giờ Việt Nam)', 'expiresAt', { type: 'datetime-local', required: '' });
            form.append(action('Thêm voucher'));
            voucherContent.append(back, form);

            wire(form, status, async values => {
                await write('admin/vouchers', 'POST', {
                    venueId: values.get('venueId') || null,
                    code: values.get('code'),
                    name: values.get('name'),
                    discountType: values.get('discountType'),
                    discountValue: Number(values.get('discountValue')),
                    minOrderAmount: Number(values.get('minOrderAmount') || 0),
                    maxDiscount: values.get('maxDiscount') ? Number(values.get('maxDiscount')) : null,
                    usageLimit: values.get('usageLimit') ? Number(values.get('usageLimit')) : null,
                    perUserLimit: Number(values.get('perUserLimit') || 1),
                    startsAt: values.get('startsAt') + ':00+07:00',
                    expiresAt: values.get('expiresAt') + ':00+07:00'
                });
                await loadAdminVouchers();
                status.textContent = 'Đã thêm voucher.';
            });
        }

        // 8. Tải dữ liệu lần đầu
        await loadAdminVouchers();
    }

    manageAdminVouchers().catch(error => {
        status.textContent = error.message;
    });
}

run(() => management('admin', setupAdmin));
