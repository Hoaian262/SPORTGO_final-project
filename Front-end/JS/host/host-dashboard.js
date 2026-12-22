import { formatShortCode } from '../booking-codes.js';

const initHostDashboard = async () => {
    if (window.hostReady && !(await window.hostReady)) return;

    const canvas = document.getElementById("bookingChart");
    const filter = document.getElementById("bookingChartFilter");
    const api = window.sportGoApi;
    const setText = (id, value) => document.getElementById(id)?.replaceChildren(String(value));
    const empty = "Chưa có dữ liệu";
    const loading = "-";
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
            const bookingCode = formatShortCode(booking.bookingCode || booking.id, "SG-");
            row.innerHTML = `<td title="Mã hệ thống: ${escapeHtml(booking.bookingCode || booking.id || "—")}">#${escapeHtml(bookingCode)}</td><td>${escapeHtml(booking.venue || "—")}</td><td>${escapeHtml(booking.customer || "—")}</td><td>${formatDate(booking.startAt)}</td><td>${formatTime(booking.startAt)} - ${formatTime(booking.endAt)}</td><td>${formatMoney(booking.totalAmount)}</td><td>${window.hostBookingStatus.badge(booking.status)}</td>`;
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
            item.innerHTML = `<div class="upcoming-date"><strong>${String(start.getDate()).padStart(2, "0")}</strong><span>TH${String(start.getMonth() + 1).padStart(2, "0")}</span></div><div class="upcoming-info"><strong>${escapeHtml(booking.venue || "—")}</strong><span>${escapeHtml(booking.customer || "—")} · ${formatTime(booking.startAt)} - ${formatTime(booking.endAt)}</span></div>${window.hostBookingStatus.badge(booking.status)}`;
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
        for (const booking of bookings || []) {
            const key = window.hostBookingStatus.key(booking.status);
            counts.set(key, (counts.get(key) || 0) + 1);
        }
        document.querySelectorAll("[data-booking-status]").forEach(element => {
            const key = window.hostBookingStatus.key(element.dataset.bookingStatus);
            element.textContent = String(counts.get(key) || 0);
        });
    }

    const reportFailure = (section, error) => console.error(`Host dashboard: ${section} failed`, error);
    const tasks = [
        api.request("host/dashboard", { auth: true })
            .then(renderDashboard)
            .catch(error => { reportFailure("summary", error); renderDashboard(null); }),
        api.request("host/bookings?page=1", { auth: true })
            .then(response => {
                const bookings = response?.items || response || [];
                renderBookings(bookings);
                renderStatuses(bookings);
            })
            .catch(error => { reportFailure("bookings", error); renderBookings([]); renderStatuses([]); }),
        api.request("host/revenue", { auth: true })
            .then(renderChart)
            .catch(error => { reportFailure("revenue", error); renderChart([]); })
    ];
    await Promise.all(tasks);

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));
    }
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initHostDashboard, { once: true });
window.addEventListener('host:page-load', event => { if (event.detail?.script === 'host-dashboard.js') initHostDashboard(); });
