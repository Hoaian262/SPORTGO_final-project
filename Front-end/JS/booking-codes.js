export function formatShortCode(raw, prefix = '') {
    const str = String(raw || '').trim();
    if (!str) return '—';
    if (str.toUpperCase().startsWith('SG-')) {
        if (/^SG-\d{8}-\d{4,}$/i.test(str)) return str.toUpperCase();
        const parts = str.split('-');
        if (parts.length >= 2 && parts[parts.length - 1].length > 8) {
            return `SG-${parts[parts.length - 1].slice(-6).toUpperCase()}`;
        }
        return str.length > 14 ? str.slice(0, 14).toUpperCase() : str;
    }
    const clean = str.replace(/[^a-zA-Z0-9]/g, '');
    if (clean.length > 12) {
        return `${prefix}${clean.slice(-6).toUpperCase()}`;
    }
    return str;
}
