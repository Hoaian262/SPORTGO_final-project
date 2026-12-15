// ========================================
// checkout.js - Trang hóa đơn: nhập thông tin và xác nhận đặt sân
// Đọc "sportgoPendingBooking" (sessionStorage), ghi "sportgoBookings" (localStorage)
// ========================================
(() => {
    const PENDING_KEY = "sportgoPendingBooking";
    const BOOKINGS_KEY = "sportgoBookings";
    const HOLDS_KEY = "sportgoHolds";
    const infoBox = document.getElementById("invoice-info");
    const body = document.getElementById("invoice-body");
    const totalEl = document.getElementById("invoice-total");
    const form = document.getElementById("checkout-form");
    const message = document.getElementById("checkout-message");
    if (!infoBox || !form) return;

    const checkoutQuery = new URLSearchParams(location.search);
    const bookingId = checkoutQuery.get('booking');
    const venue = checkoutQuery.get('venue');
    const requestedDate = checkoutQuery.get('date');
    const slots = checkoutQuery.getAll('slot').filter(Boolean);
    if (!slots.length) slots.push(...(checkoutQuery.get('slots') || '').split(',').filter(Boolean));

    // Only restore a draft belonging to the current selection.
    function matchingDraft() {
        if (bookingId) return null;
        let draft;
        try { draft = JSON.parse(sessionStorage.getItem('sportgoApiPendingBooking')); }
        catch { return null; }
        if (!draft?.venueId || (venue && venue !== draft.venueId) ||
            (requestedDate && draft.date && requestedDate !== draft.date) ||
            !Array.isArray(draft.slots) || !draft.slots.length) return null;

        const ids = new Set(draft.slots.map(slot => slot?.id).filter(Boolean));
        if (ids.size !== draft.slots.length) return null;
        if (slots.length && (slots.length !== ids.size || new Set(slots).size !== ids.size || !slots.every(id => ids.has(id)))) return null;
        return draft;
    }

    const draft = matchingDraft();
    const apiVenueId = venue || draft?.venueId;
    const apiSlotIds = slots.length ? slots : (draft?.slots.map(slot => slot.id) || []);

    if (bookingId || venue || slots.length || draft) {
        const canonical = new URLSearchParams();
        if (apiVenueId) canonical.set('venue', apiVenueId);
        const date = requestedDate || draft?.date;
        if (date) canonical.set('date', date);
        apiSlotIds.forEach(id => canonical.append('slot', id));
        if (bookingId) canonical.set('booking', bookingId);
        if (checkoutQuery.toString() !== canonical.toString()) {
            location.replace('checkout.html?' + canonical.toString());
            return;
        }
        const main = document.querySelector('#main-content');
        const renderLoadState = (title, detail, href, linkText) => {
            const container = document.createElement('div');
            container.className = 'checkout-container';
            const card = document.createElement('section');
            card.className = 'checkout-card';
            const heading = document.createElement('h2');
            heading.textContent = title;
            const text = document.createElement('p');
            text.className = 'checkout-message';
            text.setAttribute('role', 'status');
            text.textContent = detail;
            card.append(heading, text);
            if (href) {
                const back = document.createElement('a');
                back.className = 'checkout-back';
                back.href = href;
                back.textContent = linkText;
                card.append(back);
            }
            container.append(card);
            main.replaceChildren(container);
        };
        renderLoadState('Đang tải đặt sân', 'Vui lòng chờ trong giây lát…');
<<<<<<< HEAD
        import('./checkout-module.js?v=18').catch(error => {
=======
        import('./checkout-module.js?v=21').then(module => module.startCheckout(draft)).catch(error => {
>>>>>>> 84e30ce12fc133dd2d830e2148c954f49b727ec0
            console.error('SportGo checkout module failed to load', error);
            const detail = location.protocol === 'file:'
                ? 'Hãy mở SportGo qua máy chủ HTTP (ví dụ http://localhost:5500), không mở trực tiếp tệp.'
                : 'Không tải được phần đặt sân. Chi tiết lỗi: ' + (error?.message || 'không xác định');
            const href = apiVenueId
                ? 'courts-details.html?id=' + encodeURIComponent(apiVenueId) + '&source=api' + (date ? '&date=' + encodeURIComponent(date) : '')
                : 'courts.html';
            renderLoadState('Chưa tải được checkout', detail, href, 'Quay lại chọn sân');
        });
        return;
    }

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, c => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        })[c]);
    }

    function formatPrice(n) {
        return `${Number(n || 0).toLocaleString("vi-VN")}đ`;
    }

    function formatDate(iso) {
        const [y, m, d] = String(iso).split("-");
        return y && m && d ? `${d}/${m}/${y}` : iso;
    }

    function showMessage(text, isError = true) {
        message.textContent = text;
        message.classList.toggle("checkout-message--error", isError);
    }

    // Đọc lịch đặt đang chờ; hỏng hoặc chưa có thì trả về null
    function loadPending() {
        try {
            const data = JSON.parse(sessionStorage.getItem(PENDING_KEY));
            if (data && Array.isArray(data.slots) && data.slots.length > 0) return data;
        } catch (error) {
            console.error("Không đọc được hóa đơn:", error);
        }
        return null;
    }

    function loadBookings() {
        try {
            const data = JSON.parse(localStorage.getItem(BOOKINGS_KEY));
            return Array.isArray(data) ? data : [];
        } catch {
            return [];
        }
    }

    const pending = loadPending();

    // Không có gì để thanh toán -> báo và ẩn form
    if (!pending) {
        infoBox.innerHTML = `
            <p>Chưa có lịch đặt nào cần thanh toán.</p>
            <p><a href="courts.html">Chọn sân để đặt</a></p>
        `;
        form.hidden = true;
        return;
    }

    // ---------- Giữ chỗ: đếm ngược ----------
    const countdownEl = document.getElementById("hold-countdown");
    const owner = sessionStorage.getItem("sportgoHoldOwner");
    const detailUrl = `courts-details.html?id=${pending.courtId}&date=${pending.date}`;
    let timerId = null;

    function releaseHold() {
        try {
            const holds = JSON.parse(localStorage.getItem(HOLDS_KEY));
            if (Array.isArray(holds)) {
                localStorage.setItem(
                    HOLDS_KEY,
                    JSON.stringify(holds.filter(h => h.owner !== owner))
                );
            }
        } catch {
            localStorage.removeItem(HOLDS_KEY);
        }
    }

    function expireHold() {
        clearInterval(timerId);
        releaseHold();
        sessionStorage.removeItem(PENDING_KEY);
        alert("Đã hết giờ giữ sân (10 phút). Bạn sẽ được đưa về trang chi tiết sân để chọn lại.");
        window.location.href = detailUrl + "&expired=1";
    }

    function tick() {
        const remaining = Number(pending.expiresAt) - Date.now();
        if (!pending.expiresAt || remaining <= 0) {
            expireHold();
            return;
        }
        const totalSeconds = Math.ceil(remaining / 1000);
        const mm = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
        const ss = String(totalSeconds % 60).padStart(2, "0");
        countdownEl.textContent = `${mm}:${ss}`;
        countdownEl.classList.toggle("checkout-timer--warning", totalSeconds <= 60);
    }

    tick();
    timerId = setInterval(tick, 1000);

    // ---------- Vẽ hóa đơn ----------
    infoBox.innerHTML = `
        <p><strong>${escapeHtml(pending.courtName)}</strong></p>
        <p>Ngày đặt: ${escapeHtml(formatDate(pending.date))}</p>
    `;

    body.innerHTML = pending.slots.map(slot => `
        <tr>
            <td>${escapeHtml(slot.subCourtName)}</td>
            <td>${escapeHtml(slot.startTime)} – ${escapeHtml(slot.endTime)}</td>
            <td>${formatPrice(slot.price)}</td>
        </tr>
    `).join("");

    const total = pending.slots.reduce((sum, s) => sum + Number(s.price || 0), 0);
    totalEl.textContent = formatPrice(total);

    // ---------- Kiểm tra trùng giờ lần cuối ----------
    function findConflict(bookings) {
        return pending.slots.find(slot =>
            bookings.some(b => {
              if (
    Number(b.courtId) !== Number(pending.courtId) ||
    b.date !== pending.date
) return false;
                if (b.subCourtId && String(b.subCourtId) !== String(slot.subCourtId)) return false;
                // "HH:MM" đã đệm số 0 nên so sánh chuỗi là đúng
                return slot.startTime < b.endTime && slot.endTime > b.startTime;
            })
        );
    }

    // ---------- Xác nhận ----------
    form.addEventListener("submit", event => {
        event.preventDefault();

        if (Date.now() >= Number(pending.expiresAt)) {
            expireHold();
            return;
        }

        const name = document.getElementById("customer-name").value.trim();
        const phone = document.getElementById("customer-phone").value.trim();
        const email = document.getElementById("customer-email").value.trim();
        const note = document.getElementById("customer-note").value.trim();
        const payment = form.elements.payment.value;

        if (name.length < 2) return showMessage("Vui lòng nhập họ và tên.");
        if (!/^0\d{9}$/.test(phone)) return showMessage("Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0.");
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return showMessage("Email không hợp lệ.");

        const bookings = loadBookings();
        const conflict = findConflict(bookings);
        if (conflict) {
            return showMessage(
                `${conflict.subCourtName}, khung ${conflict.startTime}–${conflict.endTime} vừa có người đặt. Vui lòng quay lại chọn giờ khác.`
            );
        }

        const orderId = "SG" + Date.now();
        const newBookings = pending.slots.map(slot => ({
            orderId,
            courtId: pending.courtId,
            courtName: pending.courtName,
            courtImage: pending.courtImage,
            subCourtId: slot.subCourtId,
            subCourtName: slot.subCourtName,
            date: pending.date,
            startTime: slot.startTime,
            endTime: slot.endTime,
            price: slot.price,
            customerName: name,
            customerPhone: phone,
            customerEmail: email,
            note,
            paymentMethod: payment
        }));

        try {
            localStorage.setItem(BOOKINGS_KEY, JSON.stringify([...bookings, ...newBookings]));
        } catch {
            return showMessage("Không thể lưu lịch đặt. Vui lòng kiểm tra bộ nhớ trình duyệt.");
        }

        clearInterval(timerId);
        releaseHold();
        sessionStorage.removeItem(PENDING_KEY);
        window.location.href = "booking-history.html?success=1";
    });

        const backLink = document.querySelector(".checkout-back");
    if (backLink) {
        backLink.setAttribute("href", detailUrl);
        backLink.addEventListener("click", () => {
            clearInterval(timerId);
            releaseHold();
            sessionStorage.removeItem(PENDING_KEY);
        });
    }
    
})();
