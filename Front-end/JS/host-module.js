import { api, currency, dateTime, secured, write, node, field, action, message, wire, run } from './live-pages.js';

import { management } from './staff-module.js';

function setupHost({ panel, operations, list, status, load, venueHeading }) {
    panel.classList.add('sg-host-dashboard');
    const form = node('form', null, { class: 'sg-live-form' });
    form.id = 'host-venue-form';
    field(form, 'Tên địa điểm', 'name', { required: '', maxlength: 120 });
    field(form, 'Đường dẫn', 'slug', { required: '', pattern: '[a-z0-9]+(?:-[a-z0-9]+)*', maxlength: 120 });
    field(form, 'Địa chỉ', 'address', { required: '', maxlength: 300 });
    field(form, 'Quận', 'district', { maxlength: 120 });
    form.append(action('Tạo hồ sơ địa điểm'));
    panel.insertBefore(node('p', 'Tạo hồ sơ, bổ sung sân con và thông tin cần thiết, sau đó gửi xét duyệt. Nếu Admin yêu cầu bổ sung, lý do sẽ hiển thị tại hồ sơ để bạn chỉnh sửa và gửi lại.', { class: 'sg-state sg-venue-application-help' }), form);
    panel.insertBefore(form, venueHeading);
    wire(form, status, async values => {
        await write('host/venues', 'POST', Object.fromEntries(values));
        form.reset();
        status.textContent = 'Đã tạo địa điểm.';
        await load();
    });
    panel.append(operations);

    renderHostDashboard().catch(error => {
        status.textContent = error.message;
    });

    async function renderHostDashboard() {
        const overview = panel.querySelector('#overview');
        if (!overview) return;
        const [totals, bookings, user, venueApplications] = await Promise.all([
            api.request('host/dashboard', secured),
            api.request('host/bookings?page=1', secured),
            api.request('auth/me', secured),
            api.request('host/venues?page=1', secured)
        ]);
        setupHostHeader(user, bookings, venueApplications);
        const welcome = node('section', null, { class: 'sg-host-welcome' });
        const welcomeCopy = node('div');
        welcomeCopy.append(
            node('p', 'Bảng điều khiển Host', { class: 'sg-eyebrow' }),
            node('h2', 'Xin chào, Chủ sân!'),
            node('p', new Intl.DateTimeFormat('vi-VN', {
                dateStyle: 'full', timeZone: 'Asia/Ho_Chi_Minh'
            }).format(new Date()))
        );
        const quick = node('div', null, { class: 'sg-host-quick-actions' });
        const addVenue = action('+ Thêm địa điểm', 'button');
        addVenue.addEventListener('click', () => {
            document.getElementById('host-venue-form')?.scrollIntoView({ behavior: 'smooth' });
        });
        quick.append(addVenue);
        welcome.append(welcomeCopy, quick);
        panel.insertBefore(welcome, overview);

        const cards = [
            ['Tổng số sân', totals.courts ?? 0, 'Sân đang quản lý', 'courts'],
            ['Sân đang hoạt động', totals.activeCourts ?? totals.courts ?? 0, 'Có thể nhận đặt sân', 'active'],
            ['Tổng lượt đặt', totals.bookings ?? 0, 'Tất cả lượt đặt', 'bookings'],
            ['Đặt sân hôm nay', totals.todayBookings ?? 0, 'Theo ngày sử dụng', 'today']
        ];
        overview.replaceChildren(...cards.map(([label, value, note, icon]) => {
            const item = node('div', null, { class: 'sg-card sg-host-stat' });
            item.append(node('span', icon === 'courts' ? '▦' : icon === 'active' ? '✓' : icon === 'bookings' ? '▤' : '◷', { class: 'sg-host-stat-icon', 'aria-hidden': 'true' }),
                node('dt', label), node('dd', value), node('small', note));
            return item;
        }));

        const dashboardGrid = node('div', null, { class: 'sg-host-dashboard-grid' });
        dashboardGrid.append(activityChart(bookings), bookingStatuses(bookings));
        const recent = recentBookings(bookings);
        const upcoming = upcomingBookings(bookings);
        dashboardGrid.append(recent, upcoming);
        panel.insertBefore(dashboardGrid, venueHeading);
    }

    function setupHostHeader(user, bookings, venueApplications) {
        const topbar = document.querySelector('.sg-portal-topbar');
        if (!topbar || topbar.querySelector('.sg-host-search')) return;
        const account = topbar.querySelector('.sg-portal-account');
        const name = user?.fullName || 'Host';
        const search = node('label', null, { class: 'sg-host-search' });
        search.append(node('span', 'Tìm nhanh', { class: 'sg-visually-hidden' }),
            node('input', null, { type: 'search', placeholder: 'Tìm sân hoặc booking...', 'aria-label': 'Tìm sân hoặc booking' }));
        const searchInput = search.querySelector('input');
        searchInput.addEventListener('input', () => {
            const query = searchInput.value.trim().toLowerCase();
            for (const element of panel.querySelectorAll('.sg-live-booking, .sg-host-upcoming-item')) {
                element.hidden = query && !element.textContent.toLowerCase().includes(query);
            }
        });
        const notification = node('button', '🔔', { type: 'button', class: 'sg-host-notification', 'aria-label': 'Thông báo' });
        const todayCount = bookings.filter(item => item.startAt && new Date(item.startAt).toDateString() === new Date().toDateString()).length;
        const venuesNeedingUpdates = venueApplications.filter(venue => venue.status === 'rejected');
        const notificationCount = todayCount + venuesNeedingUpdates.length;
        if (notificationCount) notification.dataset.count = notificationCount;
        notification.addEventListener('click', () => {
            notification.classList.toggle('is-active');
            if (venuesNeedingUpdates.length) {
                setView('venues');
                status.textContent = venuesNeedingUpdates.map(venue =>
                    `Địa điểm “${venue.name}” cần bổ sung: ${venue.rejectionReason || 'Xem góp ý Admin trong hồ sơ.'}`
                ).join(' ');
            } else {
                status.textContent = todayCount ? 'Bạn có ' + todayCount + ' lượt đặt sân hôm nay.' : 'Hiện chưa có thông báo mới.';
            }
        });
        topbar.insertBefore(search, account);
        topbar.insertBefore(notification, account);
        if (account) {
            const summary = account.querySelector('summary');
            if (summary) {
                summary.replaceChildren(node('span', name, { class: 'sg-host-account-name' }),
                    node('span', name.charAt(0).toUpperCase(), { class: 'sg-host-avatar' }));
            }
            const email = node('small', api.session()?.user?.email || (user?.role === 'host' ? 'Tài khoản chủ sân' : 'Tài khoản quản lý'), { class: 'sg-host-account-meta' });
            account.append(email);
            const logout = node('button', 'Đăng xuất', { type: 'button', class: 'sg-host-logout' });
            logout.addEventListener('click', async () => {
                if (!window.confirm('Bạn có chắc chắn muốn đăng xuất không?')) return;
                logout.disabled = true;
                try {
                    await write('auth/logout', 'POST');
                } finally {
                    api.save(null);
                    location.replace('../profile.html');
                }
            });
            account.append(logout);
        }
    }

    /* function miniCalendar() {
        const section = node('aside', null, { class: 'sg-host-mini-calendar' });
        section.append(node('h3', 'Select Date'), node('small', 'All Venues'));
        const header = node('div', null, { class: 'sg-host-mini-header' });
        header.append(node('strong', new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(new Date())), node('span', '⌄'));
        const grid = node('div', null, { class: 'sg-host-mini-grid' });
        for (const label of ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']) grid.append(node('b', label));
        for (let day = 1; day <= 31; day++) {
            const button = node('button', String(day), { type: 'button' });
            if (day === new Date().getDate()) button.classList.add('is-selected');
            grid.append(button);
        }
        section.append(header, grid, node('div', null, { class: 'sg-host-mini-actions' }));
        section.querySelector('.sg-host-mini-actions').append(node('button', 'Clear', { type: 'button' }), node('button', 'Today', { type: 'button' }));
        return section;
    }

    function weeklySchedule() {
        const section = node('div', null, { class: 'sg-host-weekly-schedule' });
        const heading = node('div', null, { class: 'sg-host-week-heading' });
        heading.append(node('h3', '◷  Week of ' + weekLabel()), node('div', null, { class: 'sg-host-week-nav' }));
        heading.querySelector('.sg-host-week-nav').append(node('button', '‹', { type: 'button', 'aria-label': 'Previous week' }), node('button', '›', { type: 'button', 'aria-label': 'Next week' }));
        const table = node('div', null, { class: 'sg-host-week-grid', role: 'grid' });
        table.append(node('div', 'Time', { class: 'sg-host-time-label' }));
        const today = new Date();
        const monday = new Date(today);
        monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
        for (let day = 0; day < 7; day++) {
            const date = new Date(monday);
            date.setDate(monday.getDate() + day);
            const header = node('div', null, { class: 'sg-host-day-heading' });
            header.append(node('strong', new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(date)), node('small', date.getDate() + '/' + (date.getMonth() + 1)));
            table.append(header);
        }
        for (let hour = 8; hour <= 16; hour++) {
            table.append(node('div', String(hour).padStart(2, '0') + ':00', { class: 'sg-host-time-label' }));
            for (let day = 0; day < 7; day++) {
                const slot = node('button', 'Book', { type: 'button', class: 'sg-host-slot ' + (day < 2 ? 'is-muted' : day === 2 && hour % 3 === 0 ? 'is-pending' : 'is-available') });
                table.append(slot);
            }
        }
        section.append(heading, table);
        return section;
    }

    function weekLabel() {
        const today = new Date();
        const monday = new Date(today);
        monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);
        return monday.getDate() + '/' + (monday.getMonth() + 1) + ' - ' + sunday.getDate() + '/' + (sunday.getMonth() + 1) + '/' + sunday.getFullYear();
    }

    */ function activityChart(bookings) {
        const section = node('section', null, { class: 'sg-card sg-portal-section sg-host-chart' });
        section.append(node('div', null, { class: 'sg-host-section-heading' }));
        section.querySelector('.sg-host-section-heading').append(node('h2', 'Hoạt động đặt sân'), node('span', '30 lượt gần nhất'));
        const groups = new Map();
        for (const item of bookings) {
            const date = item.startAt ? new Date(item.startAt) : new Date(item.createdAt);
            const key = date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
            groups.set(key, (groups.get(key) || 0) + 1);
        }
        const values = [...groups.entries()].slice(-7);
        const max = Math.max(1, ...values.map(([, value]) => value));
        const chart = node('div', null, { class: 'sg-host-bars', role: 'img', 'aria-label': 'Số lượt đặt sân gần đây' });
        for (const [label, value] of values) {
            const bar = node('div', null, { class: 'sg-host-bar-item' });
            const fill = node('span', null, { class: 'sg-host-bar-fill' });
            fill.style.height = Math.max(8, value / max * 100) + '%';
            fill.title = value + ' lượt đặt';
            bar.append(fill, node('strong', value), node('small', label));
            chart.append(bar);
        }
        if (!values.length) chart.append(message('Chưa có dữ liệu hoạt động.'));
        section.append(chart);
        return section;
    }

    function bookingStatuses(bookings) {
        const section = node('section', null, { class: 'sg-card sg-portal-section sg-host-statuses' });
        section.append(node('h2', 'Trạng thái đặt sân'));
        const counts = new Map();
        for (const item of bookings) counts.set(item.status, (counts.get(item.status) || 0) + 1);
        const total = Math.max(1, bookings.length);
        const labels = { pending: 'Chờ xử lý', confirmed: 'Đã xác nhận', paid: 'Đã thanh toán', cancelled: 'Đã hủy', completed: 'Hoàn tất' };
        if (!counts.size) section.append(message('Chưa có lượt đặt sân.'));
        for (const [key, count] of counts) {
            const row = node('div', null, { class: 'sg-host-status-row' });
            const progress = node('span', null, { class: 'sg-host-progress' });
            progress.append(node('i', null, { style: 'width:' + count / total * 100 + '%' }));
            row.append(node('span', labels[key] || key), node('strong', count), progress);
            section.append(row);
        }
        return section;
    }

    function recentBookings(bookings) {
        const section = node('section', null, { class: 'sg-card sg-portal-section sg-host-recent' });
        const heading = node('div', null, { class: 'sg-host-section-heading' });
        heading.append(node('h2', 'Lượt đặt sân gần đây'), node('button', 'Xem tất cả', { type: 'button', class: 'sg-text-button' }));
        heading.querySelector('button').addEventListener('click', () => document.getElementById('host-bookings')?.click());
        section.append(heading);
        if (!bookings.length) {
            section.append(message('Chưa có lượt đặt sân.'));
            return section;
        }
        const viewport = node('div', null, { class: 'sg-table-scroll', tabindex: '0', role: 'region', 'aria-label': 'Lượt đặt sân gần đây' });
        const table = node('table', null, { class: 'sg-table' });
        const head = table.createTHead().insertRow();
        for (const label of ['Mã đặt', 'Sân', 'Khách hàng', 'Thời gian', 'Tổng tiền', 'Trạng thái']) head.append(node('th', label, { scope: 'col' }));
        const body = table.createTBody();
        for (const item of bookings.slice(0, 6)) {
            const row = body.insertRow();
            const schedule = item.startAt ? dateTime.format(new Date(item.startAt)) : 'Chưa có lịch';
            row.append(node('th', item.bookingCode || '—', { scope: 'row' }), node('td', item.courts || item.venue || '—'),
                node('td', item.customer || '—'), node('td', schedule), node('td', currency.format(item.totalAmount || 0)), node('td', item.status || '—'));
        }
        viewport.append(table);
        section.append(viewport);
        return section;
    }

    function upcomingBookings(bookings) {
        const section = node('section', null, { class: 'sg-card sg-portal-section sg-host-upcoming' });
        section.append(node('h2', 'Lịch đặt sân sắp tới'));
        const upcoming = bookings.filter(item => item.startAt && Date.parse(item.startAt) > Date.now()).slice(0, 5);
        if (!upcoming.length) {
            section.append(message('Chưa có lịch sắp tới.'));
            return section;
        }
        for (const item of upcoming) {
            const entry = node('article', null, { class: 'sg-host-upcoming-item' });
            entry.append(node('strong', item.courts || item.venue || 'Sân chưa xác định'),
                node('span', dateTime.format(new Date(item.startAt))),
                node('small', (item.status || '—') + ' · ' + currency.format(item.totalAmount || 0)));
            section.append(entry);
        }
        return section;
    }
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
