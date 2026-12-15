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

export function searchVenues(venues, value, fields = row => row) {
    const literal = value.trim().toLowerCase();
    if (!literal) return { items: venues, approximate: false };
    const normalized = normalizeSearchText(value);
    const district = normalized.match(/\b(?:quan|q) *(\d+)\b/);
    const keywords = normalized.replace(/\b(?:quan|q) *\d+\b/, ' ').split(' ').filter(Boolean);
    const exact = [], close = [], suggestions = [];
    for (const row of venues) {
        const venue = fields(row);
        if (venue.codes?.some(code => String(code ?? '').toLowerCase().includes(literal))) {
            exact.push(row);
            continue;
        }
        if ((!keywords.length && !district) || /^sg-/i.test(literal)) continue;
        if (district) {
            const location = normalizeSearchText([venue.district, venue.address].join(' '));
            const numbers = location.matchAll(/\b(?:quan|q) *(\d+)\b/g);
            if (![...numbers].some(match => match[1] === district[1])) continue;
        }
        const name = normalizeSearchText([venue.name, venue.extra].join(' ')).split(' ');
        const words = name.concat(normalizeSearchText([
            venue.address, venue.ward, venue.district, venue.city
        ].join(' ')).split(' '));
        const missing = keywords.filter(key => !words.some(word =>
            /^\d+$/.test(key) ? word === key : word.includes(key)));
        if (!missing.length) {
            exact.push(row);
        } else if (missing.every(key => {
            // Numeric typos apply only to venue names, never street or district numbers.
            if (/^\d{3,}$/.test(key)) {
                return name.some(word => /^\d+$/.test(word) && word.length === key.length &&
                    withinEditDistance(key, word, 1));
            }
            return /^[a-z]{4,}$/.test(key) &&
                words.some(word => withinEditDistance(key, word, key.length >= 8 ? 2 : 1));
        })) {
            close.push(row);
        } else if (missing.every(key => /^[a-z]+$/.test(key)) && keywords.some(key =>
            key.length >= 2 && name.includes(key) && !['san', 'cau', 'long', 'bong'].includes(key))) {
            suggestions.push(row);
        }
    }
    if (exact.length) return { items: exact, approximate: false };
    return { items: close.length ? close : suggestions, approximate: true };
}

export function searchRows(rows, input, fields) {
    const result = searchVenues(rows, input.value, fields);
    let hint = input.nextElementSibling;
    if (!hint?.classList.contains('search-hint')) {
        hint = document.createElement('small');
        hint.className = 'search-hint';
        hint.setAttribute('role', 'status');
        input.after(hint);
    }
    hint.hidden = !result.approximate || !result.items.length;
    hint.textContent = hint.hidden ? '' : 'Gợi ý gần đúng';
    return result.items;
}

