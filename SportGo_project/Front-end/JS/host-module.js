import { api, currency, dateTime, secured, write, node, field, action, message, wire, run } from './live-pages.js';

import { management } from './staff-module.js';

function setupHost({ panel, operations, list, status, load, venueHeading }) {
    const form = node('form', null, { class: 'sg-live-form' });
    field(form, 'Tên địa điểm', 'name', { required: '', maxlength: 120 });
    field(form, 'Đường dẫn', 'slug', { required: '', pattern: '[a-z0-9]+(?:-[a-z0-9]+)*', maxlength: 120 });
    field(form, 'Địa chỉ', 'address', { required: '', maxlength: 300 });
    field(form, 'Quận', 'district', { maxlength: 120 });
    form.append(action('Tạo bản nháp'));
    panel.insertBefore(form, venueHeading);
    wire(form, status, async values => {
        await write('host/venues', 'POST', Object.fromEntries(values));
        form.reset();
        status.textContent = 'Đã tạo địa điểm.';
        await load();
    });
    panel.append(operations);
    const bookings = action('Đơn đặt sân của bạn', 'button');
    bookings.id = 'host-bookings';
    bookings.addEventListener('click', async () => {
        operations.replaceChildren(node('h2', 'Đơn đặt sân'));
        try {
            const items = await api.request('host/bookings', secured);
            if (!items.length) operations.append(message('Chưa có đơn đặt sân.'));
            else {
                const viewport = node('div', null, { class: 'sg-table-scroll', tabindex: '0', role: 'region', 'aria-label': 'Đơn đặt sân' });
                const table = node('table', null, { class: 'sg-table' });
                const headings = table.createTHead().insertRow();
                for (const label of ['Mã đơn', 'Địa điểm', 'Trạng thái', 'Tổng tiền']) headings.append(node('th', label, { scope: 'col' }));
                const body = table.createTBody();
                for (const item of items) {
                    body.insertRow().append(node('th', item.bookingCode, { scope: 'row' }), node('td', item.venue),
                        node('td', item.status), node('td', currency.format(item.totalAmount)));
                }
                viewport.append(table);
                operations.append(viewport, node('p', 'API Integration Pending · chi tiết từng đơn dành cho Host.', { class: 'sg-state' }));
            }
        } catch (error) { status.textContent = error.message; }
    });
    panel.insertBefore(bookings, list);
    const reviews = action('Đánh giá của khách', 'button');
    reviews.id = 'host-reviews';
    reviews.addEventListener('click', async () => {
        operations.replaceChildren(node('h2', 'Đánh giá của khách'));
        try {
            const items = await api.request('host/reviews', secured);
            if (!items.length) operations.append(message('Chưa có đánh giá.'));
            for (const item of items) {
                operations.append(node('h3', item.venue), node('p', item.rating + '/5 · ' + (item.comment || '')));
                if (!item.visible) continue;
                const form = node('form', null, { class: 'sg-live-form' });
                field(form, 'Phản hồi', 'reply', { required: '', maxlength: 2000 }, 'textarea').value = item.hostReply || '';
                form.append(action('Lưu phản hồi'));
                operations.append(form);
                wire(form, status, async values => {
                    await write('host/reviews/' + item.id + '/reply', 'PUT', { reply: values.get('reply') });
                    status.textContent = 'Đã lưu phản hồi.';
                });
            }
        } catch (error) { status.textContent = error.message; }
    });
    panel.insertBefore(reviews, list);

    async function manageCourts(venue) {
        const root = 'host/venues/' + venue.id + '/courts';
        const [sports, courts] = await Promise.all([
            api.request('catalog/sports'), api.request(root, secured)
        ]);
        operations.replaceChildren(node('h2', 'Sân tại ' + venue.name));
        function editor(court) {
            const form = node('form', null, { class: 'sg-live-form' });
            field(form, 'Tên sân', 'name', { required: '', maxlength: 120 }).value = court?.name || '';
            const sport = field(form, 'Môn thể thao', 'sportId', {}, 'select');
            for (const item of sports) {
                const option = node('option', item.name, { value: item.id });
                option.selected = court?.sportId === item.id;
                sport.append(option);
            }
            field(form, 'Sức chứa', 'capacity', { type: 'number', min: 1, required: '' }).value = court?.capacity || 1;
            field(form, 'Giá cơ bản', 'basePrice', { type: 'number', min: 0, required: '' }).value = court?.basePrice ?? 0;
            field(form, 'Trong nhà', 'indoor', { type: 'checkbox' }).checked = court?.indoor ?? false;
            field(form, 'Đang hoạt động', 'active', { type: 'checkbox' }).checked = court?.active ?? true;
            form.append(action(court ? 'Lưu sân' : 'Tạo sân'));
            wire(form, status, async values => {
                await write(court ? root + '/' + court.id : root, court ? 'PUT' : 'POST', {
                    name: values.get('name'), sportId: Number(values.get('sportId')),
                    capacity: Number(values.get('capacity')), basePrice: Number(values.get('basePrice')),
                    indoor: values.has('indoor'), active: values.has('active')
                });
                status.textContent = 'Đã lưu sân.';
                await manageCourts(venue);
            });
            return form;
        }
        for (const court of courts) {
            operations.append(node('h3', court.name), editor(court));
            const manage = action('Quản lý lịch và khung giờ', 'button');
            manage.addEventListener('click', () => manageSchedule(court, schedule)
                .catch(error => { status.textContent = error.message; }));
            const schedule = node('div');
            const pricing = node('div');
            const managePrices = action('Quản lý quy tắc giá', 'button');
            managePrices.addEventListener('click', () => managePricing(court, pricing)
                .catch(error => { status.textContent = error.message; }));
            operations.append(manage, managePrices, schedule, pricing);
        }
        operations.append(node('h3', 'Sân mới'), editor(null));
    }

    async function manageServices(venue) {
        const root = 'host/venues/' + venue.id + '/services';
        const services = await api.request(root, secured);
        operations.replaceChildren(node('h2', 'Dịch vụ tại ' + venue.name));
        for (const service of [...services, null]) {
            const form = node('form', null, { class: 'sg-live-form' });
            field(form, 'Tên dịch vụ', 'name', { required: '', maxlength: 120 }).value = service?.name || '';
            field(form, 'Mô tả', 'description', { maxlength: 500 }).value = service?.description || '';
            field(form, 'Giá', 'price', { type: 'number', min: 0, required: '' }).value = service?.price ?? 0;
            field(form, 'Đơn vị', 'unit', { maxlength: 40 }).value = service?.unit || '';
            field(form, 'Đang hoạt động', 'active', { type: 'checkbox' }).checked = service?.active ?? true;
            form.append(action(service ? 'Lưu dịch vụ' : 'Tạo dịch vụ'));
            operations.append(form);
            wire(form, status, async values => {
                await write(service ? root + '/' + service.id : root, service ? 'PUT' : 'POST', {
                    name: values.get('name'), description: values.get('description'),
                    price: Number(values.get('price')), unit: values.get('unit'), active: values.has('active')
                });
                status.textContent = 'Đã lưu dịch vụ.';
                await manageServices(venue);
            });
        }
    }

    async function managePricing(court, container) {
        const root = 'host/courts/' + court.id + '/pricing';
        const rules = await api.request(root, secured);
        container.replaceChildren(node('h3', 'Quy tắc giá của ' + court.name));
        for (const rule of [...rules, null]) {
            const form = node('form', null, { class: 'sg-live-form' });
            field(form, 'Tên quy tắc', 'name', { required: '', maxlength: 120 }).value = rule?.name || '';
            const day = field(form, 'Ngày trong tuần', 'day', {}, 'select');
            day.append(node('option', 'Mọi ngày', { value: '' }));
            for (const [index, label] of ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'].entries()) {
                day.append(node('option', label, { value: index }));
            }
            day.value = rule?.dayOfWeek ?? '';
            field(form, 'Bắt đầu', 'starts', { type: 'time', required: '' }).value = rule?.startTime || '06:00';
            field(form, 'Kết thúc', 'ends', { type: 'time', required: '' }).value = rule?.endTime || '22:00';
            field(form, 'Giá mỗi giờ', 'price', { type: 'number', min: 0, required: '' }).value = rule?.pricePerHour ?? 0;
            field(form, 'Ưu tiên', 'priority', { type: 'number', required: '' }).value = rule?.priority ?? 0;
            field(form, 'Hiệu lực từ', 'effectiveFrom', { type: 'date' }).value = rule?.effectiveFrom || '';
            field(form, 'Hiệu lực đến', 'effectiveTo', { type: 'date' }).value = rule?.effectiveTo || '';
            field(form, 'Áp dụng', 'active', { type: 'checkbox' }).checked = rule?.active ?? true;
            form.append(action(rule ? 'Lưu quy tắc' : 'Tạo quy tắc'));
            container.append(form);
            wire(form, status, async values => {
                const withSeconds = value => value.length === 5 ? value + ':00' : value;
                await write(rule ? root + '/' + rule.id : root, rule ? 'PUT' : 'POST', {
                    name: values.get('name'), dayOfWeek: values.get('day') === '' ? null : Number(values.get('day')),
                    starts: withSeconds(values.get('starts')), ends: withSeconds(values.get('ends')),
                    price: Number(values.get('price')), priority: Number(values.get('priority')),
                    effectiveFrom: values.get('effectiveFrom') || null, effectiveTo: values.get('effectiveTo') || null,
                    active: values.has('active')
                });
                status.textContent = 'Đã lưu quy tắc giá.';
                await managePricing(court, container);
            });
        }
    }

    async function manageSchedule(court, container) {
        const root = 'host/courts/' + court.id;
        const schedules = await api.request(root + '/schedules', secured);
        container.replaceChildren(node('h3', 'Lịch hoạt động của ' + court.name));
        const schedule = node('form', null, { class: 'sg-live-form' });
        const day = field(schedule, 'Ngày trong tuần', 'day', {}, 'select');
        for (const [index, label] of ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'].entries()) {
            day.append(node('option', label, { value: index }));
        }
        const opens = field(schedule, 'Mở cửa', 'opens', { type: 'time', required: '' });
        const closes = field(schedule, 'Đóng cửa', 'closes', { type: 'time', required: '' });
        const duration = field(schedule, 'Phút mỗi khung', 'duration', {}, 'select');
        for (const minutes of [30, 60, 90, 120]) duration.append(node('option', minutes, { value: minutes }));
        const active = field(schedule, 'Áp dụng', 'active', { type: 'checkbox' });
        function selectDay() {
            const record = schedules.find(item => item.dayOfWeek === Number(day.value));
            opens.value = record?.openTime || '06:00';
            closes.value = record?.closeTime || '22:00';
            duration.value = record?.slotDuration || '60';
            active.checked = record?.active ?? true;
        }
        day.addEventListener('change', selectDay);
        selectDay();
        schedule.append(action('Lưu lịch hoạt động'));
        container.append(schedule);
        wire(schedule, status, async values => {
            const withSeconds = value => value.length === 5 ? value + ':00' : value;
            await write(root + '/schedules/' + values.get('day'), 'PUT', {
                opens: withSeconds(values.get('opens')), closes: withSeconds(values.get('closes')),
                slotDuration: Number(values.get('duration')), active: values.has('active')
            });
            status.textContent = 'Đã lưu lịch.';
            await manageSchedule(court, container);
        });

        const slots = node('form', null, { class: 'sg-live-form' });
        const date = field(slots, 'Ngày xem khung giờ', 'date', { type: 'date', required: '' });
        slots.append(action('Xem khung giờ'));
        const entries = node('div');
        container.append(slots, entries);
        async function loadSlots() {
            const items = await api.request(root + '/slots?date=' + date.value, secured);
            entries.replaceChildren();
            if (!items.length) entries.append(message('Không có khung giờ.'));
            for (const item of items) {
                const entry = node('div', null, { class: 'sg-live-actions' });
                entry.append(node('span', dateTime.format(new Date(item.startAt)) + ' · ' +
                    currency.format(item.price) + ' · ' + item.status));
                if (['available', 'blocked'].includes(item.status) && Date.parse(item.startAt) > Date.now()) {
                    const blocked = item.status !== 'blocked';
                    const button = action(blocked ? 'Khóa khung giờ' : 'Mở khung giờ', 'button');
                    button.addEventListener('click', async () => {
                        try {
                            await write(root + '/slots/' + item.id + '/blocked', 'PUT', { blocked });
                            await loadSlots();
                        } catch (error) { status.textContent = error.message; }
                    });
                    entry.append(button);
                }
                entries.append(entry);
            }
            status.textContent = '';
        }
        wire(slots, status, loadSlots);
        const create = node('form', null, { class: 'sg-live-form' });
        field(create, 'Bắt đầu (giờ Việt Nam)', 'starts', { type: 'datetime-local', required: '' });
        field(create, 'Kết thúc (giờ Việt Nam)', 'ends', { type: 'datetime-local', required: '' });
        field(create, 'Giá khung giờ', 'price', { type: 'number', min: 0, required: '' });
        create.append(action('Tạo khung giờ'));
        container.append(create);
        wire(create, status, async values => {
            await write(root + '/slots', 'POST', {
                starts: values.get('starts') + ':00+07:00', ends: values.get('ends') + ':00+07:00',
                price: Number(values.get('price'))
            });
            date.value = values.get('starts').slice(0, 10);
            await loadSlots();
            status.textContent = 'Đã tạo khung giờ.';
        });
    }

    return { manageCourts, manageServices };
}

run(() => management('host', setupHost));
