import { searchRows } from '../search.js';
import { formatShortCode } from '../booking-codes.js';

const initHostBookings = async () => {
    if (window.hostReady && !(await window.hostReady)) return;
    const body = document.getElementById("bookingTableBody");
    if (!body) return;

    let bookings = [];

    const api = window.sportGoApi;
    const pageSize = 30;

    async function load() {
        const items = [];
        for (let page = 1; ; page++) {
            const response = await api.request("host/bookings?page=" + page, { auth: true });
            const batch = Array.isArray(response) ? response : response.items;
            if (!Array.isArray(batch)) throw new Error("Dữ liệu đặt sân không đúng định dạng.");
            items.push(...batch);
            if (batch.length < pageSize) break;
        }
        const uniqueItems = [...new Map(items.map(item => [item.id, item])).values()];
        bookings = uniqueItems.map(item => ({
            ...item,
            rawStatus: item.status,
            bookingId: item.id,
            bookingCode: item.bookingCode || item.id,
            id: formatShortCode(item.bookingCode || item.id, "SG-"),
            date: item.startAt ? item.startAt.slice(0, 10) : "",
            time: item.startAt && item.endAt ? `${new Date(item.startAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} - ${new Date(item.endAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}` : "—",
            total: Number(item.totalAmount || 0),
            status: window.hostBookingStatus.label(item.status),
            method: "—"
        }));
        const params = new URLSearchParams(window.location.search);
        const requestedStatus = params.get("status") || "";
        const statusFilter = document.getElementById("bookingStatusFilter");
        if ([...statusFilter.options].some(option => option.value === requestedStatus)) statusFilter.value = requestedStatus;
        const periodFilter = document.getElementById("bookingPeriodFilter");
        if ([...periodFilter.options].some(option => option.value === params.get("period"))) {
            periodFilter.value = params.get("period") || "";
        }
        updateVenueFilter();
        render();


        const requestedBooking = new URLSearchParams(window.location.search).get("booking");
        if (requestedBooking) {
            const booking = bookings.find(item =>
                String(item.bookingId) === requestedBooking || String(item.id) === requestedBooking
            );
            if (booking) openDetail(booking);
        }
    }

    function updateVenueFilter() {
        const filter = document.getElementById("bookingVenueFilter");
        const current = filter.value;
        const venues = [...new Set(bookings.map(booking => booking.venue).filter(Boolean))].sort();
        filter.replaceChildren(new Option(venues.length ? "Tất cả sân" : "Chưa có dữ liệu", ""), ...venues.map(venue => new Option(venue, venue)));
        filter.value = venues.includes(current) ? current : "";
    }

    function formatDate(date) {
        const [year, month, day] = date.split("-");
        return `${day}/${month}/${year}`;
    }

    function statusBadge(status) { return window.hostBookingStatus.badge(status); }

    function vietnamDate(value) {
        if (!value) return "";
        const parts = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit"
        }).formatToParts(new Date(value));
        const date = Object.fromEntries(parts.map(part => [part.type, part.value]));
        return `${date.year}-${date.month}-${date.day}`;
    }

    function updateStats() {
        document.getElementById("bookingTotal").textContent = bookings.length;
        document.getElementById("bookingPending").textContent = bookings.filter(b => b.rawStatus === "pending_payment").length;
        document.getElementById("bookingConfirmed").textContent = bookings.filter(b => window.hostBookingStatus.key(b.rawStatus) === "confirmed").length;
        document.getElementById("bookingCompleted").textContent = bookings.filter(b => b.rawStatus === "completed").length;
    }

    function render() {
        const searchInput = document.getElementById("bookingSearch");
        const status = document.getElementById("bookingStatusFilter").value;
        const venue = document.getElementById("bookingVenueFilter").value;
        const period = document.getElementById("bookingPeriodFilter").value;
        const today = vietnamDate(new Date());

        const eligible = bookings.filter(b =>
            (!status || window.hostBookingStatus.key(b.rawStatus) === window.hostBookingStatus.key(status)) &&
            (period !== "today" || vietnamDate(b.startAt) === today) &&
            (!venue || b.venue === venue)
        );
        const filtered = searchRows(eligible, searchInput, b => ({ name: b.venue, extra: b.customer, codes: [b.id, b.bookingCode] }));

        body.innerHTML = filtered.length ? filtered.map(b => `
            <tr>
                <td><strong title="Mã hệ thống: ${b.bookingCode}">#${b.id}</strong></td>
                <td>${b.customer}</td>
                <td>${b.venue}</td>
                <td>${formatDate(b.date)}</td>
                <td>${b.time}</td>
                <td><strong>${b.total.toLocaleString("vi-VN")}đ</strong></td>
                <td>${statusBadge(b.rawStatus)}</td>
                <td><button class="icon-action" data-detail="${b.bookingId}" title="Xem chi tiết"><i class="fa-solid fa-eye"></i></button></td>
            </tr>
        `).join("") : `<tr><td colspan="8"><div class="empty-state"><i class="fa-solid fa-clipboard-list"></i><p>Không tìm thấy lượt đặt sân.</p></div></td></tr>`;

        updateStats();
    }

    function openDetail(booking) {
        const content = document.getElementById("bookingDetailContent");

        content.innerHTML = `
            <div class="form-grid">
                <div class="form-group"><label>Mã đặt sân</label><div class="form-control" title="Mã hệ thống: ${booking.bookingCode}">#${booking.id}</div></div>
                <div class="form-group"><label>Trạng thái</label><div>${statusBadge(booking.rawStatus)}</div></div>
                <div class="form-group"><label>Khách hàng</label><div class="form-control">${booking.customer}</div></div>
                <div class="form-group"><label>Số điện thoại</label><div class="form-control">${booking.phone}</div></div>
                <div class="form-group"><label>Tên sân</label><div class="form-control">${booking.venue}</div></div>
                <div class="form-group"><label>Ngày sử dụng</label><div class="form-control">${formatDate(booking.date)}</div></div>
                <div class="form-group"><label>Khung giờ</label><div class="form-control">${booking.time}</div></div>
                <div class="form-group"><label>Phương thức thanh toán</label><div class="form-control">${booking.method}</div></div>
                <div class="form-group full"><label>Tổng tiền</label><div class="form-control"><strong>${booking.total.toLocaleString("vi-VN")}đ</strong></div></div>
            </div>
            <div class="form-actions"><button class="btn btn-primary" data-close-modal="bookingDetailModal">Đóng</button></div>
        `;

        document.getElementById("bookingDetailModal").classList.add("show");

        content.querySelector('[data-close-modal="bookingDetailModal"]').addEventListener("click", () => {
            document.getElementById("bookingDetailModal").classList.remove("show");
        });
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        }[character]));
    }

    body.addEventListener("click", event => {
        const button = event.target.closest("[data-detail]");
        if (!button) return;

        const booking = bookings.find(b => String(b.bookingId) === button.dataset.detail);
        if (booking) openDetail(booking);
    });

    document.getElementById("bookingSearch").addEventListener("input", render);
    document.getElementById("bookingStatusFilter").addEventListener("change", render);
    document.getElementById("bookingPeriodFilter").addEventListener("change", render);
    document.getElementById("bookingVenueFilter").addEventListener("change", render);

    // Xuất CSV
    document.getElementById("exportBookings").addEventListener("click", () => {
        const rows = [
            ["Mã đặt sân", "Khách hàng", "Số điện thoại", "Tên sân", "Ngày sử dụng", "Khung giờ", "Tổng tiền", "Trạng thái", "Thanh toán"],
            ...bookings.map(b => [
                b.id, b.customer, b.phone, b.venue,
                formatDate(b.date), b.time, b.total, b.status, b.method
            ])
        ];

        const csv = "\uFEFF" + rows.map(row =>
            row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")
        ).join("\n");

        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "sportgo-bookings.csv";
        link.click();
        URL.revokeObjectURL(url);

        showToast("Đã xuất danh sách đặt sân.");
    });

    document.querySelectorAll('[data-close-modal="bookingDetailModal"]').forEach(btn => {
        btn.addEventListener("click", () => {
            document.getElementById("bookingDetailModal").classList.remove("show");
        });
    });

    document.getElementById("bookingDetailModal").addEventListener("click", event => {
        if (event.target.id === "bookingDetailModal") {
            event.currentTarget.classList.remove("show");
        }
    });

    load().catch(() => {
        bookings = [];
        updateVenueFilter();
        render();
        showToast("Không thể tải dữ liệu đặt sân", "error");
    });
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initHostBookings, { once: true });
window.addEventListener('host:page-load', event => { if (event.detail?.script === 'host-bookings.js') initHostBookings(); });
