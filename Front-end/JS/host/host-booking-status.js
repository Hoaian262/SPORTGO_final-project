(() => {
    const statuses = {
        pending_payment: { label: "Chờ thanh toán", className: "pending-payment" },
        confirmed: { label: "Đã đặt", className: "confirmed" },
        in_progress: { label: "Đang sử dụng sân", className: "in-progress" },
        completed: { label: "Hoàn tất sử dụng sân", className: "completed" },
        cancelled: { label: "Đã hủy đặt sân", className: "cancelled" },
        expired: { label: "Đã hết hạn", className: "expired" }
    };
    const aliases = { paid: "confirmed", pending: "pending_payment" };
    const normalize = status => aliases[status] || status;
    const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[character]));

    window.hostBookingStatus = {
        key: status => normalize(status),
        label(status) {
            if (status === "paid") return "Đã xác nhận";
            return statuses[normalize(status)]?.label || "Không xác định";
        },
        badge(status) {
            const key = normalize(status);
            const item = statuses[key];
            const className = item?.className || "unknown";
            const label = status === "paid" ? "Đã xác nhận" : item?.label || "Không xác định";
            return `<span class="status-badge booking-status booking-status--${className}">${escapeHtml(label)}</span>`;
        }
    };
})();
