
document.addEventListener("DOMContentLoaded", async () => {
    if (window.hostReady && !(await window.hostReady)) return;
    const canvas = document.getElementById("bookingChart");
    const filter = document.getElementById("bookingChartFilter");
    const api = window.sportGoApi;

    if (!canvas || typeof Chart === "undefined") return;

    const [totals, bookingResponse, revenue] = await Promise.all([
        api.request("host/dashboard", { auth: true }),
        api.request("host/bookings?page=1", { auth: true }),
        api.request("host/revenue", { auth: true })
    ]);
    const bookings = bookingResponse.items || bookingResponse;
    const setText = (id, value) => {
        const element = document.getElementById(id);
        if (element) element.textContent = value;
    };
    setText("totalVenues", totals.venues ?? 0);
    setText("activeVenues", totals.activeVenues ?? 0);
    setText("totalBookings", totals.bookings ?? 0);
    setText("todayBookings", totals.todayBookings ?? 0);
    document.querySelector(".chart-summary h2")?.replaceChildren(String(totals.bookings ?? 0));

    const statusCounts = new Map();
    for (const booking of bookings) statusCounts.set(booking.status, (statusCounts.get(booking.status) || 0) + 1);
    const statusValues = ["paid", "pending_payment", "completed", "cancelled"];
    document.querySelectorAll(".status-item strong").forEach((element, index) => {
        element.textContent = statusCounts.get(statusValues[index]) || 0;
    });

    const recentBody = document.querySelector(".table-card tbody");
    if (recentBody) {
        recentBody.replaceChildren(...bookings.slice(0, 5).map(booking => {
            const row = document.createElement("tr");
            const date = booking.startAt ? new Date(booking.startAt) : null;
            row.innerHTML = `<td>#${booking.bookingCode || booking.id}</td><td>${booking.venue || "—"}</td><td>${booking.customer || "—"}</td><td>${date ? date.toLocaleDateString("vi-VN") : "—"}</td><td>${date ? date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "—"}</td><td>${Number(booking.totalAmount || 0).toLocaleString("vi-VN")}đ</td><td><span class="status-badge">${booking.status || "—"}</span></td>`;
            return row;
        }));
    }

    const revenueLabels = revenue.map(item => item.month || item.Month);
    const revenueValues = revenue.map(item => Number(item.revenue ?? item.Revenue ?? 0));
    const chartData = { 7: { labels: revenueLabels, values: revenueValues }, 30: { labels: revenueLabels, values: revenueValues } };

    const chart = new Chart(canvas, {
        type: "line",
        data: {
            labels: chartData[7].labels,
            datasets: [{
                label: "Lượt đặt sân",
                data: chartData[7].values,
                borderColor: "#1FAA63",
                backgroundColor: "rgba(31,170,99,.10)",
                fill: true,
                tension: .35,
                borderWidth: 3,
                pointRadius: 4,
                pointBackgroundColor: "#005B3B"
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: "#005B3B",
                    padding: 12,
                    displayColors: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { precision: 0 },
                    grid: { color: "#EDF2ED" }
                },
                x: {
                    grid: { display: false }
                }
            }
        }
    });

    filter.addEventListener("change", () => {
        const data = chartData[filter.value];

        chart.data.labels = data.labels;
        chart.data.datasets[0].data = data.values;
        chart.update();
    });
});
