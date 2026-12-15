document.addEventListener("DOMContentLoaded", async () => {
    if (window.hostReady && !(await window.hostReady)) return;

    const canvas = document.getElementById("bookingChart");
    const filter = document.getElementById("bookingChartFilter");
    const api = window.sportGoApi;
    const setText = (id, value) => document.getElementById(id)?.replaceChildren(String(value));
    const empty = "Chưa có dữ liệu";
    const loading = "-";
    const statusNames = { paid: "Đã thanh toán", pending_payment: "Chờ thanh toán", completed: "Đã hoàn thành", cancelled: "Đã hủy", expired: "Đã hết hạn", confirmed: "Đã xác nhận", in_progress: "Đang diễn ra" };

    ["totalVenues", "activeVenues", "totalBookings", "todayBookings", "chartSummaryValue"].forEach(id => setText(id, loading));
    document.querySelectorAll(".status-item strong").forEach(element => { element.textContent = loading; });

    const formatDate = value => value ? new Date(value).toLocaleDateString("vi-VN") : "—";
    const formatTime = value => value ? new Date(value).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "—";
    const formatMoney = value => Number(value || 0).toLocaleString("vi-VN") + "đ";
    const setMessage = (element, message, columns) => {
        if (!element) return;
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = columns; cell.className = "empty-state"; cell.textContent = message;
        row.append(cell); element.replaceChildren(row);
    };

    function renderBookings(bookings) {
        const recentBody = document.getElementById("recentBookingsBody");
        const upcomingList = document.getElementById("upcomingBookingsList");
        if (!Array.isArray(bookings) || !bookings.length) {
            setMessage(recentBody, empty, 7);
            upcomingList?.replaceChildren(Object.assign(document.createElement("p"), { className: "empty-state", textContent: empty }));
            return;
        }
        recentBody?.replaceChildren(...bookings.slice(0, 5).map(booking => {
            const row = document.createElement("tr");
            row.innerHTML = `<td>#${escapeHtml(booking.bookingCode || booking.id || "—")}</td><td>${escapeHtml(booking.venue || "—")}</td><td>${escapeHtml(booking.customer || "—")}</td><td>${formatDate(booking.startAt)}</td><td>${formatTime(booking.startAt)} - ${formatTime(booking.endAt)}</td><td>${formatMoney(booking.totalAmount)}</td><td><span class="status-badge">${escapeHtml(statusNames[booking.status] || "Chưa xác định")}</span></td>`;
            return row;
        }));
        const upcoming = bookings.filter(booking => ["confirmed", "paid"].includes(booking.status) && booking.startAt && Date.parse(booking.startAt) > Date.now()).sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt)).slice(0, 5);
        if (!upcoming.length) {
            upcomingList?.replaceChildren(Object.assign(document.createElement("p"), { className: "empty-state", textContent: empty }));
            return;
        }
        upcomingList?.replaceChildren(...upcoming.map(booking => {
            const start = new Date(booking.startAt);
            const item = document.createElement("div"); item.className = "upcoming-item";
            item.innerHTML = `<div class="upcoming-date"><strong>${String(start.getDate()).padStart(2, "0")}</strong><span>TH${String(start.getMonth() + 1).padStart(2, "0")}</span></div><div class="upcoming-info"><strong>${escapeHtml(booking.venue || "—")}</strong><span>${escapeHtml(booking.customer || "—")} · ${formatTime(booking.startAt)} - ${formatTime(booking.endAt)}</span></div><span class="status-badge">${escapeHtml(statusNames[booking.status] || "Chưa xác định")}</span>`;
            return item;
        }));
    }

    function renderChart(revenue) {
        const labels = Array.isArray(revenue) ? revenue.map(item => {
            const month = String(item.month || item.Month || "");
            const parts = /^(\d{4})-(\d{2})/.exec(month);
            return parts ? `Tháng ${Number(parts[2])}/${parts[1]}` : "Kỳ doanh thu";
        }) : [];
        const values = Array.isArray(revenue) ? revenue.map(item => Number(item.revenue ?? item.Revenue ?? 0)) : [];
        if (!canvas || typeof Chart === "undefined" || !labels.length) {
            setText("chartSummaryValue", empty); setText("bookingChartStatus", "Chưa có dữ liệu doanh thu."); return;
        }
        setText("chartSummaryValue", values.reduce((total, value) => total + value, 0).toLocaleString("vi-VN") + "đ");
        setText("bookingChartStatus", "Biểu đồ hiển thị doanh thu theo tháng trong khoảng dữ liệu hiện có.");
        const chart = new Chart(canvas, { type: "line", data: { labels, datasets: [{ label: "Doanh thu", data: values, borderColor: "#1FAA63", backgroundColor: "rgba(31,170,99,.10)", fill: true, tension: .35, borderWidth: 3, pointRadius: 4, pointBackgroundColor: "#005B3B" }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { backgroundColor: "#005B3B", padding: 12, displayColors: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: "#EDF2ED" } }, x: { grid: { display: false } } } } });
    }

    function renderDashboard(totals) {
        setText("totalVenues", totals?.venues ?? empty); setText("activeVenues", totals?.activeVenues ?? empty);
        setText("totalBookings", totals?.bookings ?? empty); setText("todayBookings", totals?.todayBookings ?? empty);
    }

    function renderStatuses(bookings) {
        const counts = new Map();
        for (const booking of bookings || []) counts.set(booking.status, (counts.get(booking.status) || 0) + 1);
        ["confirmed", "pending_payment", "completed", "cancelled", "expired", "in_progress"].forEach((status, index) => {
            const element = document.querySelectorAll(".status-item strong")[index]; if (element) element.textContent = String((counts.get(status) || 0) + (status === "confirmed" ? counts.get("paid") || 0 : 0));
        });
    }

    try {
        const results = await Promise.allSettled([
            api.request("host/dashboard", { auth: true }), api.request("host/bookings?page=1", { auth: true }),
            api.request("host/revenue", { auth: true }), api.request("host/business-insights?days=30", { auth: true })
        ]);
        const [dashboard, bookingResponse, revenue] = results;
        renderDashboard(dashboard.status === "fulfilled" ? dashboard.value : null);
        const bookings = bookingResponse.status === "fulfilled" ? (bookingResponse.value.items || bookingResponse.value || []) : [];
        renderBookings(bookings); renderStatuses(bookings); renderChart(revenue.status === "fulfilled" ? revenue.value : []);
    } catch {
        renderDashboard(null); renderBookings([]); renderStatuses([]); renderChart([]);
    }

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));
    }
});
