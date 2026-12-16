import { appendBookingCount } from './venue-bookings.js';
// =====================================
// 1. LẤY MÃ SÂN TỪ URL
// =====================================

import { setupBookingDate } from './booking-date.js';

const params = new URLSearchParams(window.location.search);
setupBookingDate(document.querySelector('#booking-date'), params.get('date') || '');
const rawCourtId = params.get("id");
const apiVenue = params.get("source") === "api" || !/^\d+$/.test(rawCourtId || "");
async function setupVenueFavorite(venue) {
    const button = document.querySelector('#venue-favorite-button');
    if (!button || !venue?.id) return;
    const icon = button.querySelector('i');
    const status = document.querySelector('#venue-favorite-status');
    const api = window.sportGoApi;
    let customer = false;
    let saved = false;
    let busy = false;
    const paint = () => {
        button.setAttribute('aria-pressed', String(saved));
        button.setAttribute('aria-label', saved ? 'Bỏ sân khỏi địa điểm yêu thích' : 'Lưu sân vào địa điểm yêu thích');
        button.classList.toggle('is-favorite', saved);
        if (icon) icon.className = saved ? 'fa-solid fa-heart' : 'fa-regular fa-heart';
    };
    const login = () => {
        const returnUrl = new URL(location.href);
        returnUrl.searchParams.set('favorite', '1');
        const returnTo = returnUrl.pathname.split('/').pop() + returnUrl.search;
        location.href = 'profile.html?view=login&return=' + encodeURIComponent(returnTo);
    };

    if (!api?.session()) {
        paint();
        button.addEventListener('click', login);
        return;
    }
    button.disabled = true;
    try {
        const user = await api.request('auth/me', { auth: true });
        customer = user.role === 'customer';
        if (!customer) {
            button.title = 'Chỉ tài khoản khách hàng mới có thể lưu sân yêu thích.';
            return;
        }
        const favorites = await api.request('customer/wishlist', { auth: true });
        saved = favorites.some(item => String(item.id) === String(venue.id));
        if (params.get('favorite') === '1' && !saved) {
            await api.request('customer/wishlist/' + encodeURIComponent(venue.id), { method: 'PUT', auth: true });
            saved = true;
            if (status) status.textContent = `Đã lưu ${venue.name} vào địa điểm yêu thích.`;
        }
        paint();
        if (params.has('favorite')) {
            const cleanUrl = new URL(location.href);
            cleanUrl.searchParams.delete('favorite');
            history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
        }
    } catch (error) {
        if (status) status.textContent = error.message || 'Không tải được trạng thái yêu thích.';
    } finally {
        button.disabled = !customer;
    }

    button.addEventListener('click', async () => {
        if (busy) return;
        if (!api.session()) { login(); return; }
        busy = true;
        button.disabled = true;
        try {
            await api.request('customer/wishlist/' + encodeURIComponent(venue.id), {
                method: saved ? 'DELETE' : 'PUT', auth: true
            });
            saved = !saved;
            paint();
            if (status) status.textContent = saved
                ? `Đã lưu ${venue.name} vào địa điểm yêu thích.`
                : `Đã bỏ ${venue.name} khỏi địa điểm yêu thích.`;
        } catch (error) {
            if (status) status.textContent = error.message || 'Không thể cập nhật địa điểm yêu thích.';
        } finally {
            busy = false;
            button.disabled = !customer;
        }
    });
}

async function setupStaticVenueFavorite(court) {
    const api = window.sportGoApi;
    const normalize = value => String(value || '').normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd')
        .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    try {
        const result = await api.request('catalog/venues?search=' + encodeURIComponent(court.name) + '&pageSize=100');
        const venue = result.items.find(item => normalize(item.name) === normalize(court.name));
        if (venue) {
            await setupVenueFavorite(venue);
            const detail = await api.request('catalog/venues/' + encodeURIComponent(venue.id));
            await renderVenueReviews(detail, api, venue);
        } else {
            showReviewLoadError();
        }
    } catch {
        showReviewLoadError();
    }
}

function showReviewLoadError() {
    const summary = document.querySelector('#court-review-summary');
    const list = document.querySelector('#court-review-list');
    const quickRating = document.querySelector('.quick-rating');
    if (summary) summary.querySelector('strong').textContent = 'Không tải được đánh giá';
    if (quickRating) quickRating.textContent = 'Không tải được đánh giá';
    if (list) {
        const message = document.createElement('p');
        message.className = 'review-empty';
        message.textContent = 'Không thể tải đánh giá lúc này. Vui lòng thử tải lại trang.';
        list.replaceChildren(message);
    }
}

async function renderVenueReviews(venue, api, summaryVenue = venue) {
    const list = document.querySelector('#court-review-list');
    const summary = document.querySelector('#court-review-summary');
    const quickRating = document.querySelector('.quick-rating');
    const reviews = Array.isArray(venue?.reviews) ? venue.reviews : [];
    if (!list) return;

    list.replaceChildren();
    if (!reviews.length) {
        const empty = document.createElement('p');
        empty.className = 'review-empty';
        empty.textContent = 'Sân chưa có đánh giá nào.';
        list.append(empty);
    } else {
        for (const review of reviews) {
            const card = document.createElement('article');
            card.className = 'review-card';
            const header = document.createElement('div');
            header.className = 'review-card-header';
            const avatar = document.createElement('div');
            avatar.className = 'review-avatar';
            avatar.textContent = 'K';
            const user = document.createElement('div');
            user.className = 'review-user';
            const name = document.createElement('h3');
            name.textContent = 'Khách hàng SportGo';
            const date = document.createElement('span');
            const createdAt = new Date(review.createdAt);
            date.textContent = Number.isNaN(createdAt.getTime()) ? '' : createdAt.toLocaleDateString('vi-VN');
            user.append(name, date);
            header.append(avatar, user);

            const stars = document.createElement('div');
            stars.className = 'review-stars';
            const rating = Math.max(0, Math.min(5, Number(review.rating) || 0));
            stars.textContent = `${'★'.repeat(rating)}${'☆'.repeat(5 - rating)}`;
            const comment = document.createElement('p');
            comment.className = 'review-comment';
            comment.textContent = review.comment || 'Khách hàng không để lại nhận xét.';
            card.append(header, stars, comment);
            if (review.hostReply) {
                const reply = document.createElement('p');
                reply.className = 'review-comment review-host-reply';
                reply.textContent = `Phản hồi từ sân: ${review.hostReply}`;
                card.append(reply);
            }
            list.append(card);
        }
    }

    let average = Number(summaryVenue?.averageRating);
    let count = Number(summaryVenue?.reviewCount);
    try {
        const result = await api.request('catalog/venues?search=' + encodeURIComponent(venue.name) + '&pageSize=100');
        const aggregate = result.items.find(item => String(item.id) === String(venue.id));
        if (aggregate) {
            average = Number(aggregate.averageRating);
            count = Number(aggregate.reviewCount);
        } else {
            average = NaN;
            count = NaN;
        }
    } catch {
        // A detail response contains only the latest reviews, not the full aggregate.
    }

    if (Number.isFinite(count) && count > 0 && Number.isFinite(average)) {
        const formattedAverage = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(average);
        if (summary) {
            summary.querySelector('strong').textContent = `${formattedAverage}/5`;
            summary.querySelector('span').textContent = `(${count} lượt đánh giá)`;
        }
        if (quickRating) {
            quickRating.replaceChildren();
            const star = document.createElement('i');
            star.className = 'fa-solid fa-star';
            const small = document.createElement('small');
            small.textContent = `(${count})`;
            quickRating.append(star, document.createTextNode(` ${formattedAverage} `), small);
        }
    } else if (Number.isFinite(count) && count === 0) {
        if (summary) {
            summary.querySelector('strong').textContent = 'Chưa có đánh giá';
            summary.querySelector('span').textContent = '';
        }
        if (quickRating) quickRating.textContent = 'Chưa có đánh giá';
    } else {
        if (summary) {
            summary.querySelector('strong').textContent = 'Chưa tải được thống kê';
            summary.querySelector('span').textContent = '';
        }
        if (quickRating) quickRating.textContent = 'Chưa tải được thống kê';
    }
}

async function loadApiVenue() {
    if (!rawCourtId) throw new Error('Thiếu mã sân.');
    const api = window.sportGoApi;
    const venue = await api.request('catalog/venues/' + encodeURIComponent(rawCourtId)).catch(error => {
        throw new Error(error.status === 404 ? 'Không tìm thấy sân này hoặc sân chưa được công khai.' : 'Không tải được thông tin sân.');
    });
    renderVenueReviews(venue, api).catch(() => {});
    setupVenueFavorite(venue);
    const page = document.querySelector('.court-detail-page');
    const mainImage = document.querySelector('.court-feature-image img');
    const localImage = value => typeof value === 'string' && /^images\/[^/\\?#]+\.(?:avif|jpe?g|png|webp)$/i.test(value) ? value : 'images/court-header.jpeg';
    const text = (selector, value) => { const element = document.querySelector(selector); if (element) element.textContent = value || 'Đang cập nhật'; };
    const normalize = value => String(value || '').normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const localVenue = Array.isArray(window.courts)
        ? window.courts.find(item => normalize(item.name) === normalize(venue.name)) : null;
    const address = window.sportGoFormatVenueAddress?.(venue, localVenue?.address) || venue.address;
    const mapLink = document.querySelector('.court-map-link');
    if (mapLink) {
        const hasCoordinates = Number.isFinite(Number(venue.latitude))
            && Number.isFinite(Number(venue.longitude))
            && venue.latitude != null && venue.longitude != null;
        const destination = hasCoordinates
            ? `${venue.latitude},${venue.longitude}`
            : [venue.name, address || venue.address, venue.city].filter(Boolean).join(', ');
        const mapUrl = new URL('https://www.google.com/maps/search/');
        mapUrl.searchParams.set('api', '1');
        mapUrl.searchParams.set('query', destination);
        mapLink.href = mapUrl.toString();
        mapLink.target = '_blank';
        mapLink.rel = 'noopener noreferrer';
    }
    if (mainImage) { mainImage.src = localImage(venue.coverImage); mainImage.alt = venue.name; }
    text('.court-profile-info h1', venue.name);
    appendBookingCount(document.querySelector('.court-profile-bookings'), venue.bookingCount);
    text('.court-profile-address span', address);
    text('.court-profile-description', venue.description);
    text('.information-item .information-value', address);
    const values = document.querySelectorAll('.information-item .information-value');
    if (values[0]) values[0].textContent = address || 'Đang cập nhật';
    if (values[1]) { values[1].textContent = venue.phone || 'Đang cập nhật'; values[1].setAttribute('href', venue.phone ? `tel:${venue.phone.replace(/\s/g, '')}` : '#'); }
    if (values[2]) values[2].textContent = '05:00–24:00 hằng ngày';
    if (values[3]) values[3].textContent = `${venue.courts.length} sân thể thao`;
    const tag = document.querySelector('.court-sport-tag');
    if (tag) tag.textContent = [...new Set(venue.courts.map(item => item.sport))].join(' · ') || 'Sân thể thao';
    const description = document.querySelector('.court-description p');
    if (description) description.textContent = venue.description || 'Thông tin giới thiệu sân đang được cập nhật.';
    const amenities = document.querySelector('.amenities-list');
    if (amenities) amenities.replaceChildren(...venue.amenities.map(item => { const chip = document.createElement('span'); chip.textContent = item.name; return chip; }));
    const photos = [venue.coverImage, ...venue.images.map(item => item.url)].filter(Boolean).slice(0, 3);
    const gallerySection = document.querySelector('.court-gallery')?.closest('.detail-section');
    const gallery = document.querySelector('.court-gallery');
    if (gallery && photos.length) {
        gallery.replaceChildren(...photos.map((src, index) => { const figure = document.createElement('figure'); figure.className = 'gallery-item'; const img = document.createElement('img'); img.src = localImage(src); img.alt = venue.images[index - 1]?.altText || venue.name; figure.append(img); return figure; }));
    } else if (gallerySection) gallerySection.hidden = true;
    const pricesBody = document.querySelector('.price-table tbody');
    if (pricesBody) {
        const courts = Array.isArray(venue.courts) ? venue.courts : [];
        const dayNames = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
        const groupedRules = new Map();
        for (const [index, court] of courts.entries()) {
            const courtName = court.name || `Sân ${index + 1}`;
            for (const rule of Array.isArray(court.pricingRules) ? court.pricingRules : []) {
                const amount = Number(rule.pricePerHour);
                if (!Number.isFinite(amount) || amount <= 0) continue;
                const key = [rule.name, rule.startTime, rule.endTime, amount, rule.dayOfWeek,
                    rule.effectiveFrom, rule.effectiveTo].join('|');
                const group = groupedRules.get(key) || { rule, amount, courts: [] };
                group.courts.push(courtName);
                groupedRules.set(key, group);
            }
        }

        let rows = [...groupedRules.values()].sort((a, b) =>
            String(a.rule.startTime).localeCompare(String(b.rule.startTime)) ||
            a.amount - b.amount || String(a.rule.name).localeCompare(String(b.rule.name), 'vi'));
        if (!rows.length) {
            const normalize = value => String(value || '').normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('vi')
                .replace(/[^a-z0-9]+/g, ' ').trim();
            const legacyVenue = Array.isArray(window.courts)
                ? window.courts.find(item => normalize(item.name) === normalize(venue.name) ||
                    normalize(item.address) === normalize(venue.address))
                : null;
            const legacyPrices = Array.isArray(legacyVenue?.prices) ? legacyVenue.prices : [];
            rows = legacyPrices.map(rule => ({
                rule: { name: rule.name, time: rule.time },
                amount: Number(rule.price),
                courts: courts.map((court, index) => court.name || `Sân ${index + 1}`),
            })).filter(item => Number.isFinite(item.amount) && item.amount > 0);
        }
        pricesBody.replaceChildren();
        if (rows.length) {
            for (const { rule, amount, courts: applicableCourts } of rows) {
                const row = document.createElement('tr');
                const label = document.createElement('td');
                const time = document.createElement('td');
                const price = document.createElement('td');
                const ruleName = document.createElement('strong');
                ruleName.textContent = rule.name || 'Giá thuê';
                label.append(ruleName);

                const courtLabel = applicableCourts.length === courts.length
                    ? 'Tất cả sân' : applicableCourts.join(', ');
                const detail = document.createElement('small');
                const day = Number(rule.dayOfWeek);
                const dayLabel = rule.dayOfWeek != null && Number.isInteger(day) && dayNames[day]
                    ? `${dayNames[day]} · ` : '';
                detail.textContent = `${dayLabel}${courtLabel}`;
                label.append(detail);

                const start = String(rule.startTime || '').slice(0, 5);
                const end = String(rule.endTime || '').slice(0, 5);
                time.textContent = rule.time || (start && end ? `${start}–${end}` : 'Theo lịch áp dụng');
                price.textContent = `${amount.toLocaleString('vi-VN')}đ/giờ`;
                row.append(label, time, price);
                pricesBody.append(row);
            }
        } else if (courts.length) {
            for (const [index, court] of courts.entries()) {
                const row = document.createElement('tr');
                const name = document.createElement('td');
                const period = document.createElement('td');
                const price = document.createElement('td');
                name.textContent = court.name || `Sân ${index + 1}`;
                period.textContent = 'Giá cơ bản';
                const amount = Number(court.basePrice);
                price.textContent = Number.isFinite(amount) && amount > 0
                    ? `${amount.toLocaleString('vi-VN')}đ/giờ`
                    : 'Đang cập nhật';
                row.append(name, period, price);
                pricesBody.append(row);
            }
        } else {
            const row = document.createElement('tr');
            const cell = document.createElement('td');
            cell.colSpan = 3;
            cell.textContent = 'Chưa có dữ liệu giá sân.';
            row.append(cell);
            pricesBody.append(row);
        }
    }
    const bookingForm = document.querySelector('#booking-form');
    const grid = document.querySelector('#booking-schedule-grid');
    const scheduleMessage = document.querySelector('#booking-schedule-message');
    const summary = document.querySelector('#booking-selection-summary');
    const bookingMessage = document.querySelector('#booking-message');
    const dateInput = document.querySelector('#booking-date');
    const releaseKey = 'sportgo.checkoutBackRelease';
    let releaseAttempt = null;
    const selected = new Map();
    const currency = value => `${Number(value).toLocaleString('vi-VN')}đ`;
    const clock = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit'
    });
    function element(tag, value) {
        const node = document.createElement(tag);
        if (value != null) node.textContent = value;
        return node;
    }
    function paintSummary() {
        summary.replaceChildren(element('h4', 'Chi phí dự kiến'));
        if (!selected.size) {
            summary.append(element('p', 'Chưa chọn khung giờ.'));
            return;
        }
        let total = 0;
        const list = element('ul');
        for (const item of selected.values()) {
            total += item.price;
            const row = element('li');
            row.append(element('span', item.name + ' · ' + item.time), element('strong', currency(item.price)));
            list.append(row);
        }
        const amount = element('p', selected.size + ' khung giờ · Tổng cộng' + ' ');
        amount.className = 'booking-total';
        amount.append(element('strong', currency(total)));
        summary.append(list, amount);
    }

    function scheduleTable(data) {
        // Use the actual API slot start times. Some venues open on half hours
        // (for example 06:30), which were previously omitted by fixed HH:00 columns.
        const timeSlots = [...new Set(data.flatMap(({ slots }) =>
            slots.map(slot => clock.format(new Date(slot.startAt)))))].sort((a, b) => {
                const toMinutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
                return toMinutes(a) - toMinutes(b);
            });
        const table = element('table');
        table.className = 'booking-schedule-table';
        const header = table.createTHead().insertRow();
        for (const label of ['Sân / Giờ', ...timeSlots]) {
            const cell = element('th', label);
            cell.scope = 'col';
            header.append(cell);
        }
        const body = table.createTBody();
        for (const { court, slots } of data) {
            const byTime = new Map();
            for (const slot of slots) {
                const time = clock.format(new Date(slot.startAt));
                const current = byTime.get(time);
                const slotStatus = String(slot.status ?? slot.Status ?? '').toLowerCase();
                const currentStatus = String(current?.status ?? current?.Status ?? '').toLowerCase();
                // If duplicate rows exist for the same court/time, an occupied
                // row must win so an available duplicate cannot paint it green.
                if (!current || (currentStatus === 'available' && slotStatus !== 'available')) {
                    byTime.set(time, slot);
                }
            }
            const row = body.insertRow();
            const name = element('th', court.name);
            name.scope = 'row';
            row.append(name);
            for (const time of timeSlots) {
                const slot = byTime.get(time);
                const status = String(slot?.status ?? slot?.Status ?? '').toLowerCase();
                const isAvailable = status === 'available';
                const control = element(isAvailable ? 'button' : 'span');
                control.className = 'booking-slot booking-slot--' + (isAvailable ? 'available' : 'booked');
                if (isAvailable && selected.has(slot.id)) {
                    control.classList.add('booking-slot--selected');
                }
                const endTime = slot?.endAt ? clock.format(new Date(slot.endAt)) : null;
                const slotTime = slot && endTime ? `${time}–${endTime}` : time;
                const stateLabel = !slot ? 'Không có lịch' : status === 'held' ? 'Đang được giữ' :
                    status === 'booked' ? 'Đã được đặt' : 'Không khả dụng';
                control.setAttribute('aria-label', court.name + ', ' + slotTime + ', ' +
                    (isAvailable ? 'Còn trống' : stateLabel));
                if (isAvailable) {
                    control.type = 'button';
                    control.setAttribute('aria-pressed', String(selected.has(slot.id)));
                    Object.assign(control.dataset, { id: slot.id, court: court.name, time: slotTime, price: slot.price });
                }
                row.insertCell().append(control);
            }
        }
        return table;
    }

    let slotDrag = null;
    let suppressClick = false;
    function setSlotSelected(button, shouldSelect) {
        const { id, court, time, price } = button.dataset;
        if (shouldSelect) selected.set(id, { id, name: court, time, price: Number(price) });
        else selected.delete(id);
        button.classList.toggle('booking-slot--selected', shouldSelect);
        button.setAttribute('aria-pressed', String(shouldSelect));
        paintSummary();
    }

    grid.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        const button = event.target.closest('button.booking-slot--available');
        if (!button) return;
        slotDrag = {
            pointerId: event.pointerId,
            startId: button.dataset.id,
            startButton: button,
            shouldSelect: !selected.has(button.dataset.id),
            moved: false
        };
    });
    grid.addEventListener('pointerover', event => {
        if (!slotDrag || event.pointerId !== slotDrag.pointerId) return;
        const button = event.target.closest('button.booking-slot--available');
        if (!button || button.dataset.id === slotDrag.startId && !slotDrag.moved) return;
        if (!slotDrag.moved) {
            slotDrag.moved = true;
            setSlotSelected(slotDrag.startButton, slotDrag.shouldSelect);
        }
        setSlotSelected(button, slotDrag.shouldSelect);
    });
    window.addEventListener('pointerup', event => {
        if (!slotDrag || event.pointerId !== slotDrag.pointerId) return;
        if (slotDrag.moved) {
            suppressClick = true;
            window.setTimeout(() => { suppressClick = false; }, 100);
        }
        slotDrag = null;
    });
    window.addEventListener('pointercancel', () => { slotDrag = null; });
    grid.addEventListener('click', event => {
        const button = event.target.closest('button.booking-slot');
        if (!button) return;
        if (suppressClick) {
            suppressClick = false;
            return;
        }
        setSlotSelected(button, !selected.has(button.dataset.id));
    });

    function showScheduleMessage(text) {
        const message = element('p', text);
        message.className = 'booking-schedule-empty';
        grid.replaceChildren(message);
    }
    let generation = 0;
    let loadingSchedule = false;
    async function renderAvailability({ preserveSelection = false } = {}) {
        if (preserveSelection && loadingSchedule) return;
        const requestId = ++generation;
        loadingSchedule = false;
        const date = dateInput.value;
        if (!preserveSelection) {
            selected.clear();
            paintSummary();
        }
        scheduleMessage.textContent = '';
        if (!date || !dateInput.validity.valid || !venue.courts.length) {
            showScheduleMessage('Sân chưa có khung giờ để đặt.');
            return;
        }
        loadingSchedule = true;
        if (!preserveSelection) showScheduleMessage('Đang tải lịch sân…');
        try {
            const data = await Promise.all(venue.courts.map(async court => ({
                court,
                slots: await api.request('catalog/courts/' + encodeURIComponent(court.id) +
                    '/slots?date=' + encodeURIComponent(date) + '&includeUnavailable=true')
            })));
            if (requestId !== generation || date !== dateInput.value) return;
            const availableIds = new Set(data.flatMap(({ slots }) => slots
                .filter(slot => String(slot.status ?? slot.Status ?? '').toLowerCase() === 'available')
                .map(slot => slot.id)));
            try { releaseAttempt = JSON.parse(sessionStorage.getItem(releaseKey)); } catch { releaseAttempt = null; }
            if (releaseAttempt?.venueId !== venue.id) releaseAttempt = null;
            if (releaseAttempt && releaseAttempt.date === date && releaseAttempt.slotIds?.length) {
                const allReleased = releaseAttempt.slotIds.every(id => availableIds.has(id));
                if (allReleased) {
                    bookingMessage.textContent = 'Đã giải phóng khung giờ. Bạn có thể chọn lại.';
                    bookingMessage.classList.remove('booking-message--error');
                    sessionStorage.removeItem(releaseKey);
                    releaseAttempt = null;
                } else if (releaseAttempt.status === 'failed' || Date.now() - releaseAttempt.startedAt > 15000) {
                    bookingMessage.textContent = releaseAttempt.reason === 'PAYMENT_ALREADY_INITIATED'
                        ? 'Đơn đã có giao dịch thanh toán nên khung giờ vẫn được giữ. Vui lòng kiểm tra Lịch sử đặt sân.'
                        : 'Chưa xác nhận được việc giải phóng khung giờ. Vui lòng kiểm tra Lịch sử đặt sân.';
                    bookingMessage.classList.add('booking-message--error');
                    sessionStorage.removeItem(releaseKey);
                    releaseAttempt = null;
                } else {
                    bookingMessage.textContent = 'Đang giải phóng khung giờ… Lịch sẽ tự cập nhật.';
                    bookingMessage.classList.remove('booking-message--error');
                }
            }
            let selectionBecameUnavailable = false;
            for (const id of selected.keys()) {
                if (!availableIds.has(id)) {
                    selected.delete(id);
                    selectionBecameUnavailable = true;
                }
            }
            grid.replaceChildren(scheduleTable(data));
            if (selectionBecameUnavailable) {
                paintSummary();
                bookingMessage.textContent = 'Khung giờ bạn vừa chọn đã được khách khác giữ hoặc đặt. Vui lòng chọn khung giờ khác.';
                bookingMessage.classList.add('booking-message--error');
            }
            if (!availableIds.size) scheduleMessage.textContent = 'Không còn giờ trống trong ngày đã chọn. Vui lòng chọn ngày khác.';
        } catch {
            if (requestId === generation) showScheduleMessage('Không tải được lịch sân. Hãy thử lại sau.');
        } finally {
            if (requestId === generation) loadingSchedule = false;
        }
    }
    dateInput?.addEventListener('change', renderAvailability);
    renderAvailability();
    window.setInterval(() => {
        if (document.visibilityState === 'visible') {
            renderAvailability({ preserveSelection: true });
        }
    }, 5000);
    bookingForm?.addEventListener('submit', event => {
        event.preventDefault();
        if (!selected.size) { bookingMessage.textContent = 'Vui lòng chọn ít nhất một khung giờ còn trống.'; bookingMessage.classList.add('booking-message--error'); return; }
        if (selected.size > 12) { bookingMessage.textContent = 'Bạn chỉ có thể đặt tối đa 12 khung giờ trong một lần.'; bookingMessage.classList.add('booking-message--error'); return; }
        sessionStorage.setItem('sportgoApiPendingBooking', JSON.stringify({ venueId: venue.id, venueName: venue.name, date: dateInput.value, slots: [...selected.values()] }));
        const checkoutQuery = new URLSearchParams({ venue: venue.id, date: dateInput.value });
        for (const slotId of selected.keys()) checkoutQuery.append('slot', slotId);
        location.href = `checkout.html?${checkoutQuery.toString()}`;
    });
    if (page) page.dataset.venueLoaded = 'true';
}

if (apiVenue) {
    loadApiVenue().catch(error => {
        const page = document.querySelector('.court-detail-page');
        if (!page) return;
        page.innerHTML = '<section class="detail-section" role="alert"><h1>Không tải được thông tin sân</h1><p></p><a href="courts.html">Quay lại danh sách sân</a></section>';
        page.querySelector('p').textContent = error.message;
    });
} else {
const courtId = Number(rawCourtId);

// =====================================
// 2. LẤY DỮ LIỆU SÂN TỪ COURTS-DATA.JS
// =====================================

const selectedCourt = window.courts?.find(
    court => court.id === courtId
);
// =====================================
// 3. XỬ LÝ MÃ SÂN KHÔNG HỢP LỆ
// =====================================

if (!selectedCourt) {
    document.querySelector(".court-detail-page").innerHTML = `
        <div style="text-align:center; padding:80px 20px;">
            <h2>Không tìm thấy sân thể thao!</h2>
            <p>Mã sân không hợp lệ hoặc sân không tồn tại.</p>
            <a href="courts.html">Quay lại danh sách sân</a>
        </div>
    `;
} else {

    // =====================================
    // 4. HIỂN THỊ THÔNG TIN SÂN
    // =====================================

    const court = selectedCourt;
    setupStaticVenueFavorite(court);

    document.querySelector(".court-feature-image img").src = court.image;
    document.querySelector(".court-feature-image img").alt = court.name;

    document.querySelector(".court-sport-tag").textContent = court.sport;
    document.querySelector(".court-profile-info h1").textContent = court.name;

    document.querySelector(".court-profile-address span").textContent =
        court.address;

    document.querySelector(".court-profile-description").textContent =
        court.description || "Thông tin giới thiệu sân đang được cập nhật.";

   
const quickInfo = document.querySelectorAll(".court-quick-info > div strong");

if (quickInfo.length >= 2) {
    // Cập nhật giờ mở cửa
    quickInfo[0].textContent =
        court.hours?.trim() || "Đang cập nhật";

    quickInfo[1].textContent = 'Chưa có đánh giá';
}

    // =====================================
    // 5. HIỂN THỊ THÔNG TIN CHI TIẾT
    // =====================================

    const informationValues =
        document.querySelectorAll(".information-item .information-value");

    if (informationValues.length >= 4) {
        informationValues[0].textContent = court.address;

        informationValues[1].textContent =
            court.phone || "Đang cập nhật";

        informationValues[2].textContent =
            court.hours || "Đang cập nhật";

        informationValues[3].textContent =
            court.number || "Đang cập nhật";
    }

    // Tiện ích
    const amenitiesList = document.querySelector(".amenities-list");

    if (amenitiesList) {
        amenitiesList.innerHTML = court.amenities
            ? court.amenities.map(item => `<span>${item}</span>`).join("")
            : "<span>Đang cập nhật</span>";
    }

    // Giới thiệu sân
    const description = document.querySelector(".court-description p");

    if (description) {
        description.textContent =
            court.description || "Thông tin giới thiệu sân đang được cập nhật.";
    }

    // =====================================
    // 6. HIỂN THỊ BẢNG GIÁ
    // =====================================

    const priceTable = document.querySelector(".price-table tbody");

    if (court.prices) {
        priceTable.innerHTML = court.prices.map(item => `
            <tr>
                <td>${item.name}</td>
                <td>${item.time}</td>
                <td>${item.price.toLocaleString("vi-VN")}đ</td>
            </tr>
        `).join("");
    } else {
        priceTable.innerHTML = `
            <tr>
                <td>Giá thuê</td>
                <td>Đang cập nhật</td>
                <td>${court.price.toLocaleString("vi-VN")}đ/giờ</td>
            </tr>
        `;
    }

    // =====================================
    // 7. HIỂN THỊ ALBUM ẢNH
    // =====================================

    const gallerySection = document.querySelector(".court-gallery")
        ?.closest(".detail-section");

    if (court.gallery) {
        const galleryImages =
            document.querySelectorAll(".court-gallery img");

        galleryImages.forEach((img, index) => {
            img.src = court.gallery[index];
            img.alt = court.name;
        });
    } else if (gallerySection) {
        gallerySection.style.display = "none";
    }

    // =====================================
    // 8. XỬ LÝ ĐẶT SÂN
    // =====================================

    const bookingForm = document.querySelector("#booking-form");

    if (bookingForm) {
        const bookingDateInput = document.querySelector("#booking-date");
        const scheduleGrid = document.querySelector("#booking-schedule-grid");
        const scheduleMessage = document.querySelector("#booking-schedule-message");
        const selectionSummary = document.querySelector("#booking-selection-summary");
        const bookingMessage = document.querySelector("#booking-message");
        const bookingsStorageKey = "sportgoBookings";
        const holdsStorageKey = "sportgoHolds";
        const HOLD_MINUTES = 10;

        // Đọc các lượt giữ chỗ còn hạn (tự bỏ lượt đã hết hạn)
        function readHolds() {
            try {
                const data = JSON.parse(localStorage.getItem(holdsStorageKey));
                if (!Array.isArray(data)) return [];
                return data.filter((hold) => Number(hold.expiresAt) > Date.now());
            } catch {
                return [];
            }
        }

        // Id của phiên hiện tại, để không tự chặn chính mình
        function getHoldOwner() {
            let owner = sessionStorage.getItem("sportgoHoldOwner");
            if (!owner) {
                owner = "h" + Date.now() + Math.random().toString(36).slice(2, 7);
                sessionStorage.setItem("sportgoHoldOwner", owner);
            }
            return owner;
        }
        const selectedSlots = new Map();
        const courtCount = Math.max(
            1,
            Number(String(court.number || "").match(/\d+/)?.[0]) || 1
        );
        const subCourts = Array.from({ length: courtCount }, (_, index) => ({
            id: `${court.id}-${index + 1}`,
            name: `Sân ${index + 1}`
        }));


        function showBookingMessage(message, isError = false) {
            bookingMessage.textContent = message;
            bookingMessage.classList.toggle("booking-message--error", isError);
        }

        function readBookings() {
            const storedBookings = localStorage.getItem(bookingsStorageKey);

            if (!storedBookings) {
                return [];
            }

            const bookings = JSON.parse(storedBookings);
            if (!Array.isArray(bookings)) {
                throw new Error("Dữ liệu đặt sân không đúng định dạng.");
            }

            return bookings;
        }

        function timeToMinutes(value) {
            if (typeof value !== "string" || !/^\d{2}:\d{2}$/.test(value)) {
                return null;
            }

            const [hours, minutes] = value.split(":").map(Number);
            if (hours > 24 || minutes > 59 || (hours === 24 && minutes !== 0)) {
                return null;
            }

            return hours * 60 + minutes;
        }

        function getBookingInterval(booking) {
            const start = timeToMinutes(booking.startTime || booking.start);
            const end = timeToMinutes(booking.endTime || booking.end);

            if (start !== null && end !== null && end > start) {
                return { start, end };
            }

            const legacyTime = timeToMinutes(booking.time);
            return legacyTime !== null
                ? { start: legacyTime, end: legacyTime + 60 }
                : null;
        }

        function getSlotPrice(start, end) {
            const pricePeriod = court.prices?.find((period) => {
                const match = period.time.match(/^(\d{2}:\d{2})[–-](\d{2}:\d{2})$/);
                if (!match) {
                    return false;
                }

                const periodStart = timeToMinutes(match[1]);
                const periodEnd = timeToMinutes(match[2]);
                return periodStart !== null && periodEnd !== null
                    && start >= periodStart && end <= periodEnd;
            });

            return pricePeriod?.price ?? court.price;
        }

        function getDateBookings(date) {
            return readBookings().filter((booking) =>
                Number(booking.courtId) === court.id && booking.date === date
            );
        }

        function formatTime(minutes) {
            return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
        }

        function getOperatingRanges(date) {
            const source = String(court.hours || '');
            if (/24\s*giờ/i.test(source)) return [{ start: 0, end: 24 * 60 }];

            const day = new Date(`${date}T12:00:00`).getDay();
            const weekend = day === 0 || day === 6;
            const segments = source.split('|').map(value => value.trim()).filter(Boolean);
            const daySegment = segments.find(segment => weekend
                ? /T7\s*-\s*CN/i.test(segment)
                : /T2\s*-\s*T6/i.test(segment));
            const selectedSegments = daySegment ? [daySegment] : segments.filter(segment =>
                !/T\s*\d\s*-\s*(?:T\s*\d|CN)/i.test(segment));
            const ranges = selectedSegments.flatMap(segment =>
                [...segment.matchAll(/(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/g)]
                    .map(match => ({
                        start: Number(match[1]) * 60 + Number(match[2]),
                        end: Number(match[3]) * 60 + Number(match[4])
                    }))
                    .filter(range => range.end > range.start));

            return ranges.length ? ranges : [{ start: 5 * 60, end: 24 * 60 }];
        }

        function formatPrice(price) {
            return `${price.toLocaleString("vi-VN")}đ`;
        }

        function renderSelectionSummary() {
            if (!selectionSummary) {
                return;
            }

            const selected = Array.from(selectedSlots.values())
                .sort((first, second) =>
                    first.subCourtName.localeCompare(second.subCourtName, "vi")
                    || first.start - second.start
                );
            const total = selected.reduce((sum, slot) => sum + slot.price, 0);

            if (selected.length === 0) {
                selectionSummary.innerHTML = `
                    <h4>Chi phí dự kiến</h4>
                    <p>Chưa chọn khung giờ.</p>
                `;
                return;
            }

            const selectedRows = selected.map((slot) => `
                <li>
                    <span>${slot.subCourtName} · ${formatTime(slot.start)}</span>
                    <strong>${formatPrice(slot.price)}</strong>
                </li>
            `).join("");

            selectionSummary.innerHTML = `
                <h4>Chi phí dự kiến</h4>
                <ul>${selectedRows}</ul>
                <p class="booking-total">
                    <span>${selected.length} khung giờ · Tổng cộng</span>
                    <strong>${formatPrice(total)}</strong>
                </p>
            `;
        }

        function renderSchedule() {
            if (!scheduleGrid || !bookingDateInput.value) {
                if (scheduleGrid) {
                    scheduleGrid.innerHTML =
                        '<p class="booking-schedule-empty">Vui lòng chọn ngày để xem lịch sân.</p>';
                }
                selectedSlots.clear();
                renderSelectionSummary();
                return;
            }

            let dateBookings;
            try {
                dateBookings = getDateBookings(bookingDateInput.value);
            } catch (error) {
                scheduleGrid.innerHTML =
                    '<p class="booking-schedule-empty">Không thể đọc dữ liệu lịch đặt sân.</p>';
                scheduleMessage.textContent = error.message;
                return;
            }

            scheduleMessage.textContent = "";
            const timeSlots = getOperatingRanges(bookingDateInput.value).flatMap(range => {
                const slots = [];
                for (let start = range.start; start < range.end; start += 60) {
                    slots.push({ start, end: Math.min(start + 60, range.end) });
                }
                return slots;
            });

            const headerCells = timeSlots.map(({ start }) => `
                <th scope="col">${formatTime(start)}</th>
            `).join("");
            const courtRows = subCourts.map((subCourt) => {
                const slotCells = timeSlots.map(({ start, end }) => {
                    const bookingForSlot = dateBookings.find((booking) => {
                        const belongsToSubCourt = !booking.subCourtId
                            || String(booking.subCourtId) === subCourt.id;
                        const interval = getBookingInterval(booking);
                        return belongsToSubCourt && interval
                            && start < interval.end && end > interval.start;
                    });
                    const heldByOthers = readHolds().some((hold) =>
                        hold.owner !== getHoldOwner()
                        && Number(hold.courtId) === court.id
                        && hold.date === bookingDateInput.value
                        && String(hold.subCourtId) === subCourt.id
                        && formatTime(start) < hold.endTime
                        && formatTime(end) > hold.startTime
                    );
                    const isBooked = Boolean(bookingForSlot) || heldByOthers;
                    const selectionKey = `${subCourt.id}:${start}`;
                    const isSelected = selectedSlots.has(selectionKey);
                    const status = isBooked ? "Đã đặt" : isSelected ? "Đang chọn" : "Còn trống";
                    const classes = [
                        "booking-slot",
                        isBooked ? "booking-slot--booked" : "booking-slot--available",
                        isSelected && !isBooked ? "booking-slot--selected" : ""
                    ].filter(Boolean).join(" ");

                    return `
                        <td>
                            <button
                                type="button"
                                class="${classes}"
                                data-sub-court-id="${subCourt.id}"
                                data-sub-court-name="${subCourt.name}"
                                data-start="${formatTime(start)}"
                                data-end="${formatTime(end)}"
                                aria-label="${subCourt.name}, ${formatTime(start)} đến ${formatTime(end)}: ${status}"
                                ${isBooked ? "disabled" : ""}
                            >
                                <span class="visually-hidden">${status}</span>
                            </button>
                        </td>
                    `;
                }).join("");

                return `
                    <tr>
                        <th scope="row">${subCourt.name}</th>
                        ${slotCells}
                    </tr>
                `;
            }).join("");

            scheduleGrid.innerHTML = `
                <table class="booking-schedule-table">
                    <thead>
                        <tr>
                            <th scope="col">Sân / Giờ</th>
                            ${headerCells}
                        </tr>
                    </thead>
                    <tbody>${courtRows}</tbody>
                </table>
            `;

            scheduleGrid.querySelectorAll(".booking-slot").forEach((slot) => {
                slot.addEventListener("click", () => {
                    const start = timeToMinutes(slot.dataset.start);
                    const end = timeToMinutes(slot.dataset.end);
                    if (start === null || end === null || slot.disabled) {
                        return;
                    }

                    const selectionKey = `${slot.dataset.subCourtId}:${start}`;
                    if (selectedSlots.has(selectionKey)) {
                        selectedSlots.delete(selectionKey);
                    } else {
                        selectedSlots.set(selectionKey, {
                            subCourtId: slot.dataset.subCourtId,
                            subCourtName: slot.dataset.subCourtName,
                            start,
                            end,
                            price: getSlotPrice(start, end)
                        });
                    }

                    scheduleMessage.textContent = "";
                    renderSchedule();
                });
            });

            renderSelectionSummary();
        }

        bookingDateInput.addEventListener("change", () => {
            selectedSlots.clear();
            renderSchedule();
            
            if (params.get("expired")) {
            showBookingMessage("Đã hết thời gian giữ sân (10 phút). Vui lòng chọn lại khung giờ.", true);
        }
        });
        renderSchedule();

        bookingForm.addEventListener("submit", function(event) {
            event.preventDefault();

            const bookingDate = bookingDateInput.value;
            const requestedSlots = Array.from(selectedSlots.values());

            if (requestedSlots.length > 12) {
                showBookingMessage("Bạn chỉ có thể đặt tối đa 12 khung giờ trong một lần.", true);
                return;
            }

            if (!bookingDate || requestedSlots.length === 0) {
                showBookingMessage("Vui lòng chọn ngày và ít nhất một khung giờ còn trống.", true);
                return;
            }

            let bookingList;
            try {
                bookingList = readBookings();
            } catch (error) {
                showBookingMessage(error.message, true);
                return;
            }

            const conflictingSlot = requestedSlots.find((slot) =>
                bookingList.some((booking) => {
                    if (Number(booking.courtId) !== court.id || booking.date !== bookingDate) {
                        return false;
                    }

                    if (booking.subCourtId
                        && String(booking.subCourtId) !== slot.subCourtId) {
                        return false;
                    }

                    const interval = getBookingInterval(booking);
                    return interval && slot.start < interval.end && slot.end > interval.start;
                })
            );

            if (conflictingSlot) {
                showBookingMessage(
                    `${conflictingSlot.subCourtName}, khung ${formatTime(conflictingSlot.start)}–${formatTime(conflictingSlot.end)} vừa được đặt. Vui lòng chọn lại.`,
                    true
                );
                selectedSlots.delete(`${conflictingSlot.subCourtId}:${conflictingSlot.start}`);
                renderSchedule();
                return;
            }

            // Giữ chỗ 10 phút
            const owner = getHoldOwner();
            const expiresAt = Date.now() + HOLD_MINUTES * 60 * 1000;

            const otherHolds = readHolds().filter((hold) => hold.owner !== owner);
            const newHolds = requestedSlots.map((slot) => ({
                owner,
                courtId: court.id,
                date: bookingDate,
                subCourtId: slot.subCourtId,
                startTime: formatTime(slot.start),
                endTime: formatTime(slot.end),
                expiresAt
            }));

            const pendingBooking = {
                courtId: court.id,
                courtName: court.name,
                courtImage: court.image,
                date: bookingDate,
                expiresAt,
                slots: requestedSlots.map((slot) => ({
                    subCourtId: slot.subCourtId,
                    subCourtName: slot.subCourtName,
                    startTime: formatTime(slot.start),
                    endTime: formatTime(slot.end),
                    price: slot.price
                }))
            };

            try {
                localStorage.setItem(holdsStorageKey, JSON.stringify([...otherHolds, ...newHolds]));
                sessionStorage.setItem("sportgoPendingBooking", JSON.stringify(pendingBooking));
            } catch {
                showBookingMessage("Không thể chuyển sang trang hóa đơn. Vui lòng thử lại.", true);
                return;
            }

            window.location.href = "checkout.html";
        });
    }
}
}
