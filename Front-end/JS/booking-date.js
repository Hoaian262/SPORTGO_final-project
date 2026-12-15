const vietnamDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

export function setupBookingDate(input, requestedDate = '') {
    if (!input) return;
    const today = () => vietnamDay.format(new Date());
    input.min = today();
    input.value = requestedDate;
    if (input.validity.rangeUnderflow || !input.value) {
        input.value = input.required ? input.min : '';
    }

    function refresh() {
        input.min = today();
        if (!input.validity.rangeUnderflow) return;
        input.value = input.required ? input.min : '';
        input.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // Normalize before schedule handlers read a manually entered date.
    input.addEventListener('change', () => {
        input.min = today();
        if (input.validity.rangeUnderflow) input.value = input.required ? input.min : '';
    }, true);
    input.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) refresh();
    });

    function scheduleMidnight() {
        const midnight = Date.parse(today() + 'T00:00:00+07:00');
        setTimeout(() => {
            refresh();
            scheduleMidnight();
        }, Math.max(1, midnight + 86400000 - Date.now()));
    }
    scheduleMidnight();
}
