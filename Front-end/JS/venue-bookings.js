const number = new Intl.NumberFormat('vi-VN');

export function appendBookingCount(container, count) {
    if (!container || !Number.isSafeInteger(count) || count < 0) return;
    const label = document.createElement('span');
    label.className = 'venue-booking-count';
    label.textContent = `Đã đặt ${number.format(count)} lượt`;
    container.append(label);
}
