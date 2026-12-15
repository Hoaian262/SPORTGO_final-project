import { api, query, currency, dateTime, venueLink, node, field, action, message, link, section, wire, write, run } from './live-pages.js';

function imageSource(value) {
    if (typeof value !== 'string') return null;
    if (/^https:\/\//i.test(value)) return value;
    if (/^images\/[^/\\?#]+\.(?:avif|jpe?g|png|webp)$/i.test(value)) return value;
    return null;
}

function animateSearchPlaceholder(input) {
    if (!input || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const fallback = input.placeholder || 'Tên sân, quận hoặc khu vực...';
    const prompts = ['Tìm sân Phong Vũ...', 'Nhập tên sân hoặc môn thể thao...', 'Tìm theo quận, ví dụ: Quận 10...'];
    let promptIndex = 0;
    let characterIndex = 0;
    let deleting = false;
    let timer;

    const type = () => {
        if (input.value || document.activeElement === input) {
            input.placeholder = fallback;
            return;
        }
        const prompt = prompts[promptIndex];
        characterIndex += deleting ? -1 : 1;
        input.placeholder = prompt.slice(0, characterIndex);
        let delay = deleting ? 38 : 72;
        if (!deleting && characterIndex >= prompt.length) {
            deleting = true;
            delay = 1350;
        } else if (deleting && characterIndex <= 0) {
            deleting = false;
            promptIndex = (promptIndex + 1) % prompts.length;
            delay = 280;
        }
        timer = window.setTimeout(type, delay);
    };
    const start = () => {
        window.clearTimeout(timer);
        if (input.value || document.activeElement === input) {
            input.placeholder = fallback;
            return;
        }
        characterIndex = 0;
        input.placeholder = '';
        timer = window.setTimeout(type, 180);
    };
    input.addEventListener('focus', () => {
        window.clearTimeout(timer);
        input.placeholder = fallback;
    });
    input.addEventListener('input', () => {
        if (input.value) {
            window.clearTimeout(timer);
            input.placeholder = fallback;
        }
    });
    input.addEventListener('blur', start);
    if (!input.value) start();
}

function normalizeSearchText(value) {
    return String(value || '').normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function withinEditDistance(first, second, limit) {
    if (Math.abs(first.length - second.length) > limit) return false;
    let previous = Array.from({ length: second.length + 1 }, (_, index) => index);
    for (let row = 1; row <= first.length; row++) {
        const current = [row];
        let smallest = row;
        for (let column = 1; column <= second.length; column++) {
            current[column] = Math.min(
                current[column - 1] + 1,
                previous[column] + 1,
                previous[column - 1] + (first[row - 1] === second[column - 1] ? 0 : 1)
            );
            smallest = Math.min(smallest, current[column]);
        }
        if (smallest > limit) return false;
        previous = current;
    }
    return previous[second.length] <= limit;
}

function venueMatchesSearch(venue, value) {
    const keywords = normalizeSearchText(value).split(/\s+/).filter(word => word.length >= 2);
    const searchableText = normalizeSearchText([
        venue.name, venue.address, venue.ward, venue.district, venue.city
    ].join(' '));
    const words = searchableText.split(/\s+/);
    return keywords.length > 0 && keywords.every(keyword => words.some(word => {
        if (word.length < 2) return false;
        if (word.includes(keyword)) return true;
        const distanceLimit = keyword.length >= 8 ? 2 : keyword.length >= 4 ? 1 : 0;
        return distanceLimit > 0 && withinEditDistance(keyword, word, distanceLimit);
    }));
}

function legacyVenueFor(venue) {
    const normalize = value => String(value || '').normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
        .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const name = normalize(venue.name);
    const address = normalize(venue.address);
    return Array.isArray(window.courts)
        ? window.courts.find(item => normalize(item.name) === name ||
            (address && normalize(item.address) === address))
        : null;
}

const featuredImages = new Map([
    ['images/396.jpg', 'images/home/396.webp'],
    ['images/flik.jpg', 'images/home/flik.webp'],
    ['images/rian-sports.jpg', 'images/home/rian-sports.webp'],
    ['images/san-pickleball-pooc-1.webp', 'images/home/san-pickleball-pooc-1.webp'],
    ['images/atc.webp', 'images/home/atc.webp'],
    ['images/joy.webp', 'images/home/joy.webp']
]);

function venueCard(venue, date, featured = false, favoriteIds = new Set()) {
    const card = node('article', null, {
        class: featured ? 'home-court-card' : 'court-card',
        role: 'link',
        tabindex: '0',
        'aria-label': `Xem chi tiết ${venue.name}`
    });
    const image = node('div', null, { class: featured ? 'home-court-image' : 'court-card-image' });
    const imageUrl = imageSource(venue.coverImage) ?? 'images/court-header.jpeg';
    const thumbnail = featured && featuredImages.get(imageUrl);
    const photo = node('img', null, {
        loading: 'lazy', decoding: 'async', src: thumbnail || imageUrl, alt: venue.name
    });
    photo.addEventListener('error', () => { photo.src = thumbnail ? imageUrl : 'images/court-header.jpeg'; }, { once: true });
    const venueId = String(venue.id);
    const isFavorite = favoriteIds.has(venueId);
    const favorite = node('button', null, {
        type: 'button',
        class: `venue-favorite-toggle${isFavorite ? ' is-favorite' : ''}`,
        'aria-label': `${isFavorite ? 'Bỏ' : 'Thêm'} ${venue.name} ${isFavorite ? 'khỏi' : 'vào'} danh sách yêu thích`,
        'aria-pressed': String(isFavorite),
        title: isFavorite ? 'Bỏ yêu thích' : 'Thêm vào yêu thích'
    });
    const heart = node('i', null, {
        class: `${isFavorite ? 'fa-solid' : 'fa-regular'} fa-heart`,
        'aria-hidden': 'true'
    });
    favorite.append(heart);
    const favoriteStatus = node('span', null, { class: 'venue-favorite-status', role: 'status', 'aria-live': 'polite' });
    favorite.addEventListener('click', async event => {
        event.preventDefault();
        event.stopPropagation();
        if (!api.session()) {
            const returnTo = `courts-details.html?id=${encodeURIComponent(venueId)}&source=api`;
            location.assign('profile.html?view=login&return=' + encodeURIComponent(returnTo));
            return;
        }
        favorite.disabled = true;
        favoriteStatus.textContent = '';
        const removing = favoriteIds.has(venueId);
        try {
            await write(`customer/wishlist/${encodeURIComponent(venueId)}`, removing ? 'DELETE' : 'PUT');
            if (removing) favoriteIds.delete(venueId);
            else favoriteIds.add(venueId);
            const saved = favoriteIds.has(venueId);
            favorite.classList.toggle('is-favorite', saved);
            favorite.setAttribute('aria-pressed', String(saved));
            favorite.setAttribute('aria-label', `${saved ? 'Bỏ' : 'Thêm'} ${venue.name} ${saved ? 'khỏi' : 'vào'} danh sách yêu thích`);
            favorite.title = saved ? 'Bỏ yêu thích' : 'Thêm vào yêu thích';
            heart.className = `${saved ? 'fa-solid' : 'fa-regular'} fa-heart`;
        } catch (error) {
            favoriteStatus.textContent = error.message || 'Không thể cập nhật yêu thích lúc này.';
        } finally {
            favorite.disabled = false;
        }
    });
    image.append(photo, favorite, favoriteStatus);
    const content = node('div', null, { class: featured ? 'home-court-content' : 'court-card-content' });
    const detailHref = venueLink(venue.id) + (date ? '&date=' + encodeURIComponent(date) : '');
    const details = link('Đặt sân', detailHref + '#court-booking');
    if (featured) details.className = 'home-court-button';
    card.addEventListener('click', event => {
        if (event.target.closest('a, button')) return;
        location.assign(detailHref);
    });
    card.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.target !== card) return;
        event.preventDefault();
        location.assign(detailHref);
    });
    const bottom = node('div', null, { class: 'court-card-bottom' });
    bottom.append(node('p', currency.format(venue.minimumPrice) + '/giờ', { class: 'court-card-price' }), details);
    content.append(node('h3', venue.name, { class: 'court-card-title' }));
    const localVenue = legacyVenueFor(venue);
    const address = node('p', null, { class: 'court-card-address' });
    address.append(node('i', null, { class: 'fa-solid fa-location-dot', 'aria-hidden': 'true' }),
        document.createTextNode(' ' + (window.sportGoFormatVenueAddress?.(venue, localVenue?.address) || venue.address)));
    content.append(address);
    const rating = node('p', null, { class: 'court-card-rating' });
    const localRating = localVenue;
    const apiReviewCount = Number(venue.reviewCount || 0);
    const reviewCount = apiReviewCount || Number(localRating?.reviews || 0);
    const averageRating = apiReviewCount
        ? Number(venue.averageRating)
        : Number(localRating?.rating);
    const ratingText = Number.isFinite(averageRating) && reviewCount > 0
        ? `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(averageRating)} (${reviewCount} đánh giá)`
        : 'Chưa có đánh giá';
    rating.append(node('i', null, { class: 'fa-solid fa-star', 'aria-hidden': 'true' }),
        document.createTextNode(' ' + ratingText));
    content.append(rating, bottom);
    card.append(image, content);
    return card;
}

async function catalog() {
    const grid = document.querySelector('#court-grid');
    const count = document.querySelector('#court-count');
    const pagination = document.querySelector('#courts-pagination');
    const searchForm = document.querySelector('.home-search-form');
    const searchInput = document.querySelector('#home-search');
    animateSearchPlaceholder(searchInput);
    const dateInput = document.querySelector('#booking-date');
    const city = document.querySelector('#filter-city');
    const district = document.querySelector('#filter-district');
    const minPrice = document.querySelector('[name="min-price"]');
    const maxPrice = document.querySelector('[name="max-price"]');
    const minPriceSlider = document.querySelector('#price-range-min');
    const maxPriceSlider = document.querySelector('#price-range-max');
    const priceRangeSlider = document.querySelector('#price-range-slider');
    const priceRangeLabel = document.querySelector('#price-range-label');
    const MAX_PRICE = 1_000_000;
    const sort = document.querySelector('#sort-courts');
    const categories = [...document.querySelectorAll('.sport-category')];
    const empty = document.querySelector('#empty-message');
    const filtersPanel = document.querySelector('#court-filters');
    const filtersToggle = document.querySelector('#filters-toggle');
    const filterCount = document.querySelector('#filter-active-count');
    const activeFilters = document.querySelector('#active-filters');
    if (!grid || !count) return;

    if (searchInput) searchInput.value = query.get('keyword') || query.get('search') || '';
    if (dateInput) dateInput.value = query.get('date') || '';
    if (district && query.has('district')) district.value = query.get('district');
    if (minPrice) minPrice.value = query.has('minPrice') ? query.get('minPrice') : '0';
    if (maxPrice) maxPrice.value = query.has('maxPrice') ? query.get('maxPrice') : String(MAX_PRICE);
    const readPriceBound = (input, fallback) => input?.value === '' || !input
        ? fallback
        : Math.max(0, Math.min(MAX_PRICE, Number(input.value) || 0));
    if (minPrice) minPrice.value = String(readPriceBound(minPrice, 0));
    if (maxPrice) maxPrice.value = String(readPriceBound(maxPrice, MAX_PRICE));
    if (minPrice && maxPrice && Number(minPrice.value) > Number(maxPrice.value)) {
        minPrice.value = maxPrice.value;
    }
    const syncPriceRange = source => {
        let minimum = readPriceBound(minPrice, 0);
        let maximum = readPriceBound(maxPrice, MAX_PRICE);
        if (source === 'minimum-slider') {
            minimum = Number(minPriceSlider.value);
            if (minimum > maximum) minimum = maximum;
            if (minPrice) minPrice.value = String(minimum);
        } else if (source === 'maximum-slider') {
            maximum = Number(maxPriceSlider.value);
            if (maximum < minimum) maximum = minimum;
            if (maxPrice) maxPrice.value = String(maximum);
        } else if (source === 'minimum-input') {
            if (minPrice.value !== '' && Number(minPrice.value) !== minimum) minPrice.value = String(minimum);
            if (minimum > maximum) {
                minimum = maximum;
                minPrice.value = String(minimum);
            }
        } else if (source === 'maximum-input') {
            if (maxPrice.value !== '' && Number(maxPrice.value) !== maximum) maxPrice.value = String(maximum);
            if (maximum < minimum) {
                maximum = minimum;
                maxPrice.value = String(maximum);
            }
        }
        minimum = Math.min(minimum, maximum);
        if (minPriceSlider) minPriceSlider.value = String(minimum);
        if (maxPriceSlider) maxPriceSlider.value = String(maximum);
        if (priceRangeSlider) {
            priceRangeSlider.style.setProperty('--price-range-start', `${minimum / MAX_PRICE * 100}%`);
            priceRangeSlider.style.setProperty('--price-range-end', `${maximum / MAX_PRICE * 100}%`);
        }
        if (priceRangeLabel) {
            const format = value => `${value.toLocaleString('vi-VN')}đ`;
            priceRangeLabel.textContent = `${format(minimum)} đến ${format(maximum)}`;
        }
    };
    syncPriceRange();
    // The initial load reads the latest input even if submitted during setup.
    let ready = false;
    searchForm?.addEventListener('submit', event => {
        event.preventDefault();
        if (ready) load(1);
    });

    const [sportsResult, amenitiesResult, favoritesResult] = await Promise.allSettled([
        api.request('catalog/sports'),
        api.request('catalog/amenities'),
        api.session() ? api.request('customer/wishlist', { auth: true }) : Promise.resolve([])
    ]);
    const sports = sportsResult.status === 'fulfilled' ? sportsResult.value : [];
    const amenities = amenitiesResult.status === 'fulfilled' ? amenitiesResult.value : [];
    const favoriteIds = new Set(favoritesResult.status === 'fulfilled'
        ? favoritesResult.value.map(venue => String(venue.id)) : []);
    if (sportsResult.status === 'rejected') {
        const error = sportsResult.reason;
        count.textContent = error instanceof TypeError && /fetch/i.test(error.message)
            ? 'Không kết nối được máy chủ. Danh mục môn thể thao chưa tải được.'
            : error.message;
    }

    const normalize = value => String(value || '').normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
        .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const amenityAliases = {
        wifi: ['wifi', 'wi fi'],
        parking: ['bai giu xe', 'bai do xe', 'parking'],
        'changing-room': ['phong thay do', 'changing room'],
        toilet: ['nha ve sinh', 'toilet'],
    };
    let syncDistrictPicker = () => {};
    if (district) {
        const picker = node('div', null, { class: 'district-picker' });
        const trigger = node('button', null, {
            type: 'button', class: 'district-picker-trigger',
            id: 'district-picker-trigger', 'aria-haspopup': 'listbox', 'aria-expanded': 'false'
        });
        const districtLabel = district.previousElementSibling;
        if (districtLabel?.tagName === 'LABEL') {
            districtLabel.htmlFor = trigger.id;
            districtLabel.id = 'district-picker-label';
            trigger.setAttribute('aria-labelledby', districtLabel.id);
        }
        const triggerText = node('span');
        trigger.append(triggerText, node('i', null, { class: 'fa-solid fa-chevron-down', 'aria-hidden': 'true' }));

        const panel = node('div', null, { class: 'district-picker-panel', hidden: '' });
        const search = node('input', null, {
            type: 'search', class: 'district-picker-search',
            placeholder: 'Tìm quận, huyện…', 'aria-label': 'Tìm quận hoặc huyện'
        });
        const options = node('div', null, { class: 'district-picker-options', role: 'listbox', 'aria-label': 'Quận, huyện' });
        const optionButtons = [...district.options].map(option => {
            const button = node('button', option.textContent.trim(), {
                type: 'button', class: 'district-picker-option', role: 'option',
                'data-value': option.value, 'aria-selected': 'false'
            });
            button.addEventListener('click', () => {
                district.value = option.value;
                district.dispatchEvent(new Event('change', { bubbles: true }));
                panel.hidden = true;
                trigger.setAttribute('aria-expanded', 'false');
                trigger.focus();
            });
            options.append(button);
            return button;
        });
        search.addEventListener('input', () => {
            const term = normalize(search.value);
            for (const option of optionButtons) option.hidden = !normalize(option.textContent).includes(term);
        });
        trigger.addEventListener('click', () => {
            panel.hidden = !panel.hidden;
            trigger.setAttribute('aria-expanded', String(!panel.hidden));
            if (!panel.hidden) {
                search.value = '';
                search.dispatchEvent(new Event('input'));
                search.focus();
            }
        });
        picker.addEventListener('keydown', event => {
            if (event.key === 'Escape' && !panel.hidden) {
                panel.hidden = true;
                trigger.setAttribute('aria-expanded', 'false');
                trigger.focus();
            }
        });
        document.addEventListener('click', event => {
            if (!picker.contains(event.target) && !panel.hidden) {
                panel.hidden = true;
                trigger.setAttribute('aria-expanded', 'false');
            }
        });
        syncDistrictPicker = () => {
            triggerText.textContent = district.selectedOptions[0]?.textContent.trim() || 'Tất cả quận / huyện';
            for (const option of optionButtons) {
                const selected = option.dataset.value === district.value;
                option.setAttribute('aria-selected', String(selected));
            }
        };
        district.after(picker);
        picker.append(trigger, panel);
        panel.append(search, options);
        district.classList.add('district-picker-native');
        district.addEventListener('change', syncDistrictPicker);
        syncDistrictPicker();
    }
    const activeCategory = query.get('sport') || query.get('category') || 'all';
    const allLink = categories.find(item => item.dataset.category === 'all');
    for (const sport of sports) {
        if (categories.some(item => item.dataset.category.toLowerCase() === sport.name.toLowerCase())) continue;
        const item = node('a', sport.name, { href: '#', class: 'sport-category', 'data-sport-id': sport.id });
        item.dataset.category = sport.slug;
        categories.at(-1)?.after(item);
        categories.push(item);
    }

    let selectedSport = '';
    for (const item of categories) {
        const sport = sports.find(entry => entry.slug === item.dataset.category || entry.name === item.dataset.category);
        if (sport) item.dataset.sportId = sport.id;
        const isSelected = item.dataset.category === activeCategory || item.dataset.category.toLowerCase() === activeCategory.toLowerCase();
        item.classList.toggle('sport-category--active', isSelected || (activeCategory === 'all' && item === allLink));
        if (isSelected && sport) selectedSport = String(sport.id);
        item.addEventListener('click', event => {
            event.preventDefault();
            selectedSport = item.dataset.sportId || '';
            categories.forEach(category => category.classList.toggle('sport-category--active', category === item));
            load(1);
        });
    }

    const filterChips = [];
    const addFilterChip = (label, clear) => {
        const chip = node('button', null, {
            type: 'button',
            class: 'active-filter-chip',
            title: 'Bỏ lọc: ' + label,
            'aria-label': 'Bỏ lọc ' + label,
        });
        chip.append(node('span', label), node('i', null, { class: 'fa-solid fa-xmark', 'aria-hidden': 'true' }));
        chip.addEventListener('click', () => { clear(); renderFilterControls(); load(1); });
        filterChips.push(chip);
    };
    const renderFilterControls = () => {
        filterChips.length = 0;
        if (searchInput?.value.trim()) addFilterChip('Từ khóa: ' + searchInput.value.trim(), () => { searchInput.value = ''; });
        if (dateInput?.value) addFilterChip('Ngày: ' + dateInput.value, () => { dateInput.value = ''; });
        if (city?.value) addFilterChip(city.selectedOptions[0]?.textContent.trim() || 'Thành phố', () => { city.value = ''; });
        if (district?.value) addFilterChip(district.selectedOptions[0]?.textContent.trim() || district.value, () => {
            district.value = '';
            district.dispatchEvent(new Event('change', { bubbles: true }));
        });
        const selectedMinimum = Number(minPrice?.value || 0);
        const selectedMaximum = Number(maxPrice?.value || MAX_PRICE);
        if (selectedMinimum > 0 || selectedMaximum < MAX_PRICE) {
            const minLabel = minPrice?.value ? currency.format(Number(minPrice.value)) : '0đ';
            const maxLabel = maxPrice?.value ? currency.format(Number(maxPrice.value)) : 'không giới hạn';
            addFilterChip('Giá: ' + minLabel + ' – ' + maxLabel, () => {
                if (minPrice) minPrice.value = '0';
                if (maxPrice) maxPrice.value = String(MAX_PRICE);
                syncPriceRange();
            });
        }
        for (const input of document.querySelectorAll('input[name="amenities"]:checked')) {
            addFilterChip(input.closest('label')?.textContent.trim() || input.value, () => { input.checked = false; });
        }
        const ratingLabels = { '5': '5 sao', '4': '4 – dưới 5 sao', '3': 'Dưới 4 sao' };
        for (const input of document.querySelectorAll('input[name="rating"]:checked')) {
            addFilterChip(ratingLabels[input.value] || input.value, () => { input.checked = false; });
        }
        if (selectedSport) {
            const selectedCategory = categories.find(item => item.dataset.sportId === selectedSport);
            addFilterChip('Môn: ' + (selectedCategory?.textContent.trim() || 'Đang chọn'), () => {
                selectedSport = '';
                categories.forEach(item => item.classList.toggle('sport-category--active', item === allLink));
            });
        }

        const total = filterChips.length;
        if (filterCount) {
            filterCount.hidden = total === 0;
            filterCount.textContent = String(total);
        }
        if (activeFilters) {
            activeFilters.hidden = total === 0;
            activeFilters.replaceChildren(...filterChips);
        }
    };
    const setFiltersOpen = open => {
        filtersPanel?.classList.toggle('is-open', open);
        filtersToggle?.setAttribute('aria-expanded', String(open));
    };
    filtersToggle?.addEventListener('click', () => {
        const open = filtersToggle.getAttribute('aria-expanded') !== 'true';
        setFiltersOpen(open);
        if (open && window.matchMedia('(max-width: 768px)').matches) {
            filtersPanel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    });
    minPrice?.addEventListener('input', () => syncPriceRange('minimum-input'));
    minPrice?.addEventListener('change', () => syncPriceRange('minimum-input'));
    maxPrice?.addEventListener('input', () => syncPriceRange('maximum-input'));
    maxPrice?.addEventListener('change', () => syncPriceRange('maximum-input'));
    minPriceSlider?.addEventListener('input', () => syncPriceRange('minimum-slider'));
    maxPriceSlider?.addEventListener('input', () => syncPriceRange('maximum-slider'));
    for (const control of document.querySelectorAll('#court-filters input, #court-filters select, #home-search, #booking-date')) {
        control.addEventListener('input', renderFilterControls);
        control.addEventListener('change', renderFilterControls);
    }
    document.querySelector('#filter-reset')?.addEventListener('click', () => {
        if (searchInput) searchInput.value = '';
        if (dateInput) dateInput.value = '';
        if (city) city.value = '';
        if (district) {
            district.value = '';
            district.dispatchEvent(new Event('change', { bubbles: true }));
        }
        if (minPrice) minPrice.value = '0';
        if (maxPrice) maxPrice.value = String(MAX_PRICE);
        syncPriceRange();
        if (sort) sort.value = 'name';
        document.querySelectorAll('input[name="amenities"], input[name="rating"]').forEach(input => { input.checked = false; });
        selectedSport = '';
        categories.forEach(item => item.classList.toggle('sport-category--active', item === allLink));
        renderFilterControls();
        load(1);
    });
    document.querySelector('.filter-submit')?.addEventListener('click', async () => {
        await load(1);
        if (window.matchMedia('(max-width: 768px)').matches) setFiltersOpen(false);
    });

    ready = true;
    if (sort) sort.addEventListener('change', () => load(1));

    async function load(pageNumber) {
        count.textContent = 'Đang tải sân…';
        empty.hidden = true;
        renderFilterControls();
        const selectedRatings = [...document.querySelectorAll('input[name="rating"]:checked')]
            .map(input => input.value);
        const pageSize = selectedRatings.length ? 100 : 9;
        const params = new URLSearchParams({ page: selectedRatings.length ? 1 : pageNumber, pageSize });
        const values = {
            search: searchInput?.value.trim(),
            city: city?.value,
            district: district?.value,
            minPrice: Number(minPrice?.value || 0) > 0 ? minPrice.value : '',
            maxPrice: Number(maxPrice?.value || MAX_PRICE) < MAX_PRICE ? maxPrice.value : '',
            sportId: selectedSport,
            sort: sort?.value === 'price-low' ? 'price-asc' : sort?.value === 'price-high' ? 'price-desc' : (sort?.value || 'name')
        };
        for (const [key, value] of Object.entries(values)) if (value) params.set(key, value);
        const selectedAmenities = [...document.querySelectorAll('input[name="amenities"]:checked')];
        const unresolvedAmenities = [];
        for (const input of selectedAmenities) {
            const aliases = amenityAliases[input.value] || [normalize(input.value)];
            const match = amenities.find(item => aliases.includes(normalize(item.name)) ||
                aliases.some(alias => normalize(item.name).includes(alias)));
            if (match) params.append('amenityIds', match.id);
            else unresolvedAmenities.push(input.value);
        }
        if (unresolvedAmenities.length) {
            count.textContent = 'Chưa lọc được tiện ích: API chưa trả về danh mục tiện ích.';
            empty.hidden = false;
            empty.textContent = 'Hãy deploy bản API mới trên Render rồi thử lại. Danh sách sân hiện tại được giữ nguyên.';
            empty.setAttribute('role', 'status');
            return;
        }
        try {
            let result = await api.request('catalog/venues?' + params);
            if (selectedRatings.length) {
                const venues = [...result.items];
                for (let page = 2; venues.length < result.total; page++) {
                    const nextParams = new URLSearchParams(params);
                    nextParams.set('page', page);
                    const next = await api.request('catalog/venues?' + nextParams);
                    if (!next.items.length) break;
                    venues.push(...next.items);
                }

                const filtered = venues.filter(venue => {
                    const apiReviewCount = Number(venue.reviewCount || 0);
                    const localVenue = legacyVenueFor(venue);
                    const rating = apiReviewCount > 0
                        ? Number(venue.averageRating) : Number(localVenue?.rating);
                    if (!Number.isFinite(rating) || (apiReviewCount <= 0 && !localVenue)) return false;
                    return selectedRatings.some(band =>
                        band === '5' ? rating >= 5 : band === '4' ? rating >= 4 && rating < 5 : rating < 4);
                });
                result = {
                    items: filtered.slice((pageNumber - 1) * 9, pageNumber * 9),
                    total: filtered.length,
                    page: pageNumber,
                    pageSize: 9,
                };
            }
            if (values.search && !result.items.some(venue => venueMatchesSearch(venue, values.search))) {
                const candidateParams = new URLSearchParams(params);
                candidateParams.delete('search');
                candidateParams.set('page', '1');
                candidateParams.set('pageSize', '100');
                let candidatesResult = await api.request('catalog/venues?' + candidateParams);
                const candidates = [...candidatesResult.items];
                for (let page = 2; candidates.length < candidatesResult.total; page++) {
                    candidateParams.set('page', String(page));
                    const next = await api.request('catalog/venues?' + candidateParams);
                    if (!next.items.length) break;
                    candidates.push(...next.items);
                }
                let matches = candidates.filter(venue => venueMatchesSearch(venue, values.search));
                if (selectedRatings.length) {
                    matches = matches.filter(venue => {
                        const apiReviewCount = Number(venue.reviewCount || 0);
                        const localVenue = legacyVenueFor(venue);
                        const rating = apiReviewCount > 0
                            ? Number(venue.averageRating) : Number(localVenue?.rating);
                        if (!Number.isFinite(rating) || (apiReviewCount <= 0 && !localVenue)) return false;
                        return selectedRatings.some(band =>
                            band === '5' ? rating >= 5 : band === '4' ? rating >= 4 && rating < 5 : rating < 4);
                    });
                }
                result = {
                    items: matches.slice((pageNumber - 1) * 9, pageNumber * 9),
                    total: matches.length,
                    page: pageNumber,
                    pageSize: 9,
                };
            }
            grid.replaceChildren(...result.items.map(venue => venueCard(venue, dateInput?.value, false, favoriteIds)));
            count.textContent = `Hiển thị ${result.total} sân thể thao`;
            empty.hidden = result.items.length > 0;
            if (!result.items.length) empty.textContent = 'Không tìm thấy sân phù hợp với bộ lọc.';
            pagination?.replaceChildren();
            const pageCount = Math.ceil(result.total / result.pageSize);
            if (pageNumber > 1) {
                const previous = node('button', '‹', {
                    type: 'button', class: 'pagination-link pagination-arrow',
                    'aria-label': 'Trang trước'
                });
                previous.addEventListener('click', () => load(pageNumber - 1));
                pagination?.append(previous);
            }
            for (let page = 1; page <= pageCount; page++) {
                const button = node('button', String(page), { type: 'button', class: `pagination-link${page === pageNumber ? ' pagination-link--active' : ''}`, 'aria-current': page === pageNumber ? 'page' : 'false' });
                button.addEventListener('click', () => load(page));
                pagination?.append(button);
            }
            if (pageNumber < pageCount) {
                const next = node('button', '›', {
                    type: 'button', class: 'pagination-link pagination-arrow',
                    'aria-label': 'Trang tiếp theo'
                });
                next.addEventListener('click', () => load(pageNumber + 1));
                pagination?.append(next);
            }
        } catch (error) {
            const text = error instanceof TypeError && /fetch/i.test(error.message)
                ? 'Không kết nối được máy chủ. Hãy kiểm tra API rồi bấm Tìm kiếm để thử lại.'
                : error.message;
            count.textContent = text;
            grid.replaceChildren();
            empty.hidden = false;
            empty.textContent = `Không tải được danh sách sân: ${text}`;
            empty.setAttribute('role', 'alert');
            pagination?.replaceChildren();
        }
    }

    await load(1);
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
    animateSearchPlaceholder(document.querySelector('#home-search'));
    grid.replaceChildren(message('Đang tải danh mục…'));
    try {
        const [venues, sports, favorites] = await Promise.all([
            api.request('catalog/venues?pageSize=6'),
            api.request('catalog/sports'),
            api.session() ? api.request('customer/wishlist', { auth: true }).catch(() => []) : Promise.resolve([])
        ]);
        document.querySelector('[data-live-count="venues"]').textContent = venues.total;
        document.querySelector('[data-live-count="sports"]').textContent = sports.length;
        const favoriteIds = new Set(favorites.map(venue => String(venue.id)));
        grid.replaceChildren(...venues.items.map(venue => venueCard(venue, null, true, favoriteIds)));
    } catch (error) {
        const text = error instanceof TypeError && /fetch/i.test(error.message)
            ? 'Không thể kết nối đến máy chủ SportGo. Kiểm tra API đang chạy rồi thử lại.'
            : error.message;
        grid.replaceChildren(message(text));
    }
}

const page = location.pathname.split('/').pop();
run(page === 'courts.html' ? catalog : page === 'courts-details.html' ? details : home);
