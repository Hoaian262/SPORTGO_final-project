
document.addEventListener("DOMContentLoaded", async () => {
    if (window.hostReady && !(await window.hostReady)) return;
    const body = document.getElementById("bookingTableBody");
    if (!body) return;

    let bookings = [
        { id: "SG00124", customer: "Nguyễn Minh Anh", phone: "0901234567", venue: "Sân cầu lông A", date: "2026-12-10", time: "08:00 - 09:00", total: 120000, status: "Đã thanh toán", method: "VNPay" },
        { id: "SG00123", customer: "Trần Quốc Bảo", phone: "0912345678", venue: "Sân bóng đá B", date: "2026-12-10", time: "17:00 - 18:00", total: 350000, status: "Chờ thanh toán", method: "VNPay" },
        { id: "SG00122", customer: "Lê Hoàng Nam", phone: "0923456789", venue: "Sân tennis C", date: "2026-12-11", time: "19:00 - 20:00", total: 200000, status: "Đã thanh toán", method: "VNPay" },
        { id: "SG00121", customer: "Phạm Thu Hà", phone: "0934567890", venue: "Sân cầu lông A", date: "2026-12-09", time: "18:00 - 19:00", total: 150000, status: "Đã hoàn thành", method: "VNPay" },
        { id: "SG00120", customer: "Võ Minh Tuấn", phone: "0945678901", venue: "Sân bóng đá B", date: "2026-12-08", time: "16:00 - 17:00", total: 350000, status: "Đã hủy", method: "VNPay" }
    ];

    const api = window.sportGoApi;
    const statusNames = {
        pending_payment: "Chờ thanh toán", paid: "Đã thanh toán", completed: "Đã hoàn thành",
        cancelled: "Đã hủy", expired: "Đã hết hạn"
    };

    async function load() {
        const response = await api.request("host/bookings?page=1", { auth: true });
        bookings = (response.items || response).map(item => ({
            ...item,
            bookingId: item.id,
            id: item.bookingCode || item.id,
            date: item.startAt ? item.startAt.slice(0, 10) : "",
            time: item.startAt && item.endAt ? `${new Date(item.startAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} - ${new Date(item.endAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}` : "—",
            total: Number(item.totalAmount || 0),
            status: statusNames[item.status] || item.status,
            method: "—"
        }));
        render();


        const requestedBooking = new URLSearchParams(window.location.search).get("booking");
        if (requestedBooking) {
            const booking = bookings.find(item =>
                String(item.bookingId) === requestedBooking || String(item.id) === requestedBooking
            );
            if (booking) openDetail(booking);
        }
    }

    function formatDate(date) {
        const [year, month, day] = date.split("-");
        return `${day}/${month}/${year}`;
    }

    function statusBadge(status) {
        const classes = {
            "Đã thanh toán": "success",
            "Chờ thanh toán": "warning",
            "Đã hoàn thành": "info",
            "Đã hủy": "danger"
        };
        return `<span class="status-badge ${classes[status] || "neutral"}">${status}</span>`;
    }

    function updateStats() {
        document.getElementById("bookingTotal").textContent = bookings.length;
        document.getElementById("bookingPending").textContent = bookings.filter(b => b.status === "Chờ thanh toán").length;
        document.getElementById("bookingPaid").textContent = bookings.filter(b => b.status === "Đã thanh toán").length;
        document.getElementById("bookingCompleted").textContent = bookings.filter(b => b.status === "Đã hoàn thành").length;
    }

    function render() {
        const keyword = document.getElementById("bookingSearch").value.toLowerCase();
        const status = document.getElementById("bookingStatusFilter").value;
        const venue = document.getElementById("bookingVenueFilter").value;

        const filtered = bookings.filter(b =>
            (b.id.toLowerCase().includes(keyword) ||
                b.customer.toLowerCase().includes(keyword) ||
                b.venue.toLowerCase().includes(keyword)) &&
            (!status || b.status === status) &&
            (!venue || b.venue === venue)
        );

        body.innerHTML = filtered.length ? filtered.map(b => `
            <tr>
                <td><strong>#${b.id}</strong></td>
                <td>${b.customer}</td>
                <td>${b.venue}</td>
                <td>${formatDate(b.date)}</td>
                <td>${b.time}</td>
                <td><strong>${b.total.toLocaleString("vi-VN")}đ</strong></td>
                <td>${statusBadge(b.status)}</td>
                <td><button class="icon-action" data-detail="${b.id}" title="Xem chi tiết"><i class="fa-solid fa-eye"></i></button></td>
            </tr>
        `).join("") : `<tr><td colspan="8"><div class="empty-state"><i class="fa-solid fa-clipboard-list"></i><p>Không tìm thấy lượt đặt sân.</p></div></td></tr>`;

        updateStats();
    }

    function openDetail(booking) {
        const content = document.getElementById("bookingDetailContent");

        content.innerHTML = `
            <div class="form-grid">
                <div class="form-group"><label>Mã đặt sân</label><div class="form-control">#${booking.id}</div></div>
                <div class="form-group"><label>Trạng thái</label><div>${statusBadge(booking.status)}</div></div>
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

    body.addEventListener("click", event => {
        const button = event.target.closest("[data-detail]");
        if (!button) return;

        const booking = bookings.find(b => b.id === button.dataset.detail);
        if (booking) openDetail(booking);
    });

    document.getElementById("bookingSearch").addEventListener("input", render);
    document.getElementById("bookingStatusFilter").addEventListener("change", render);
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

    load().catch(error => showToast(error.message, "error"));
});
