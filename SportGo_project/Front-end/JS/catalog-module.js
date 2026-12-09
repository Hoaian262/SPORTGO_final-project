import { api, query, currency, dateTime, venueLink, node, field, action, message, link, section, wire, write, run } from './live-pages.js';

function imageSource(value) {
    if (typeof value !== 'string') return null;
    if (/^https:\/\//i.test(value)) return value;
    if (/^images\/[^/\\?#]+\.(?:avif|jpe?g|png|webp)$/i.test(value)) return value;
    return null;
}

function venueCard(venue, date, featured = false) {
    const card = node('article', null, { class: featured ? 'home-court-card' : 'court-card' });
    const image = node('div', null, { class: featured ? 'home-court-image' : 'court-card-image' });
    const imageUrl = imageSource(venue.coverImage) ?? 'images/court-header.jpeg';
    const photo = node('img', null, { src: imageUrl, alt: venue.name, loading: 'lazy' });
    photo.addEventListener('error', () => { photo.src = 'images/court-header.jpeg'; }, { once: true });
    image.append(photo);
    const content = node('div', null, { class: featured ? 'home-court-content' : 'court-card-content' });
    const details = link('Xem chi tiết', venueLink(venue.id) + (date ? '&date=' + encodeURIComponent(date) : ''));
    if (featured) details.className = 'home-court-button';
    content.append(node('h3', venue.name, { class: 'court-card-title' }),
        node('p', venue.address, { class: 'court-card-address' }),
        node('p', currency.format(venue.minimumPrice) + '/giờ'),
        details);
    card.append(image, content);
    return card;
}

async function catalog() {
    const panel = section('Tìm sân thể thao');
    const filters = node('form', null, { class: 'sg-live-form' });
    const search = field(filters, 'Tên sân hoặc địa chỉ', 'search', { type: 'search' });
    search.value = query.get('keyword') || query.get('search') || '';
    const sport = field(filters, 'Môn thể thao', 'sportId', {}, 'select');
    sport.append(node('option', 'Tất cả', { value: '' }));
    field(filters, 'Quận', 'district');
    field(filters, 'Giá từ', 'minPrice', { type: 'number', min: 0 });
    field(filters, 'Giá đến', 'maxPrice', { type: 'number', min: 0 });
    const indoor = field(filters, 'Loại sân', 'indoor', {}, 'select');
    for (const [value, text] of [['', 'Tất cả'], ['true', 'Trong nhà'], ['false', 'Ngoài trời']]) {
        indoor.append(node('option', text, { value }));
    }
    const date = field(filters, 'Ngày xem lịch sân', 'date', { type: 'date' });
    date.value = query.get('date') || '';
    const sort = field(filters, 'Sắp xếp', 'sort', {}, 'select');
    for (const [value, text] of [['name', 'Tên sân'], ['price-asc', 'Giá tăng dần'], ['price-desc', 'Giá giảm dần']]) {
        sort.append(node('option', text, { value }));
    }
    filters.append(action('Tìm sân'));
    const status = message('Đang tải danh mục…');
    const grid = node('div', null, { class: 'court-grid' });
    const navigation = node('div', null, { class: 'sg-live-actions' });
    panel.append(filters, status, grid, navigation);

    async function load(values, pageNumber) {
        const params = new URLSearchParams({ page: pageNumber, pageSize: 9 });
        for (const [key, value] of values) {
            if (value.trim() && key !== 'date') params.set(key, value.trim());
        }
        const result = await api.request('catalog/venues?' + params);
        grid.replaceChildren(...result.items.map(venue => venueCard(venue, values.get('date'))));
        status.textContent = result.total ? result.total + ' địa điểm' : 'Không có địa điểm phù hợp.';
        navigation.replaceChildren();
        for (const [text, target] of [['Trang trước', pageNumber - 1], ['Trang sau', pageNumber + 1]]) {
            if (target < 1 || target > Math.ceil(result.total / result.pageSize)) continue;
            const button = action(text, 'button');
            button.addEventListener('click', async () => {
                button.disabled = true;
                try { await load(values, target); } catch (error) {
                    status.textContent = error.message;
                    button.disabled = false;
                }
            });
            navigation.append(button);
        }
    }

    wire(filters, status, values => load(values, 1));
    for (const entry of await api.request('catalog/sports')) {
        const option = node('option', entry.name, { value: entry.id });
        option.selected = query.get('sport') === entry.slug || query.get('category') === entry.slug;
        sport.append(option);
    }
    await load(new FormData(filters), 1);
}

async function details() {
    const panel = section('Chi tiết địa điểm');
    const venue = await api.request('catalog/venues/' + encodeURIComponent(query.get('id')));
    panel.firstChild.textContent = venue.name;
    panel.append(node('p', venue.address), node('p', venue.description));
    if (api.session()) {
        const favorite = node('form');
        favorite.append(action('Lưu địa điểm yêu thích'));
        const saved = message('');
        panel.append(favorite, saved);
        wire(favorite, saved, async () => {
            await write('customer/wishlist/' + venue.id, 'PUT');
            saved.textContent = 'Đã lưu vào danh sách yêu thích.';
        });
    }
    if (venue.amenities.length) panel.append(node('p', venue.amenities.map(item => item.name).join(' · ')));
    const gallery = node('div', null, { class: 'sg-venue-gallery' });
    const images = new Map([[imageSource(venue.coverImage), venue.name]]);
    for (const item of venue.images) {
        const src = imageSource(item.url);
        if (src && !images.has(src)) images.set(src, item.altText || venue.name);
    }
    const photos = [...images].filter(([src]) => src).slice(0, 3);
    for (const [src, alt] of photos.length ? photos : [['images/court-header.jpeg', venue.name]]) {
        const photo = node('img', null, { src, alt, loading: 'lazy' });
        photo.addEventListener('error', () => { photo.src = 'images/court-header.jpeg'; }, { once: true });
        gallery.append(photo);
    }
    panel.append(gallery);
    const form = node('form', null, { class: 'sg-live-form' });
    const court = field(form, 'Sân', 'courtId', {}, 'select');
    for (const item of venue.courts) court.append(node('option', item.name + ' · ' + item.sport, { value: item.id }));
    const date = field(form, 'Ngày đặt sân', 'date', { type: 'date', required: '' });
    date.value = query.get('date') || new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format();
    form.append(action('Xem giờ trống'));
    const status = message('');
    const slots = node('div');
    const bookingPanel = node('section', null, { class: 'sg-card sg-booking-panel', 'aria-labelledby': 'slot-title' });
    bookingPanel.append(node('h2', 'Chọn ngày và khung giờ', { id: 'slot-title' }), form, status, slots);
    panel.append(bookingPanel);
    async function availability(values) {
        slots.replaceChildren();
        if (!values.get('courtId')) { status.textContent = 'Địa điểm chưa có sân hoạt động.'; return; }
        const available = await api.request('catalog/courts/' + values.get('courtId') + '/slots?date=' + values.get('date'));
        status.textContent = available.length ? 'Chọn một hoặc nhiều khung giờ.' : 'Ngày này không còn giờ trống.';
        if (!available.length) return;
        const booking = node('form', null, { class: 'sg-slot-grid' });
        for (const slot of available) {
            field(booking, dateTime.format(new Date(slot.startAt)) + ' · ' + currency.format(slot.price),
                'slot', { type: 'checkbox', value: slot.id });
        }
        booking.append(action('Tiếp tục đặt sân'));
        slots.append(booking);
        wire(booking, status, selected => {
            const ids = selected.getAll('slot');
            if (!ids.length || ids.length > 12) throw new Error('Chọn từ 1 đến 12 khung giờ.');
            const target = new URLSearchParams({ venue: venue.id });
            ids.forEach(id => target.append('slot', id));
            location.href = 'checkout.html?' + target;
        });
    }
    wire(form, status, availability);
    await availability(new FormData(form));
    if (venue.reviews.length) {
        panel.append(node('h2', 'Đánh giá'));
        for (const review of venue.reviews) {
            panel.append(node('p', review.rating + '/5 · ' + (review.comment || '')));
            if (review.hostReply) panel.append(node('p', 'Phản hồi của chủ sân · ' + review.hostReply));
        }
    }
}

async function home() {
    const grid = document.querySelector('.home-court-grid');
    if (!grid) return;
    grid.replaceChildren(message('Đang tải danh mục…'));
    try {
        const [venues, sports] = await Promise.all([
            api.request('catalog/venues?pageSize=6'), api.request('catalog/sports')
        ]);
        document.querySelector('[data-live-count="venues"]').textContent = venues.total;
        document.querySelector('[data-live-count="sports"]').textContent = sports.length;
        grid.replaceChildren(...venues.items.map(venue => venueCard(venue, null, true)));
    } catch (error) {
        grid.replaceChildren(message(error.message));
    }
}

const page = location.pathname.split('/').pop();
run(page === 'courts.html' ? catalog : page === 'courts-details.html' ? details : home);
