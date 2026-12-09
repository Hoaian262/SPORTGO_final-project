
document.addEventListener("DOMContentLoaded", () => {
    const body = document.getElementById("scheduleTableBody");
    if (!body) return;

    let slots = [
        {id:1, day:"Thứ 2", start:"06:00", end:"07:00", price:100000, status:"Mở"},
        {id:2, day:"Thứ 2", start:"07:00", end:"08:00", price:120000, status:"Mở"},
        {id:3, day:"Thứ 2", start:"17:00", end:"18:00", price:150000, status:"Mở"},
        {id:4, day:"Thứ 3", start:"06:00", end:"07:00", price:100000, status:"Đóng"},
        {id:5, day:"Thứ 3", start:"18:00", end:"19:00", price:160000, status:"Mở"},
        {id:6, day:"Thứ 7", start:"08:00", end:"09:00", price:180000, status:"Mở"}
    ];

    const modal = document.getElementById("slotModal");
    const form = document.getElementById("slotForm");

    function render() {
        const day = document.getElementById("scheduleDay").value;
        const filtered = slots.filter(s => day === "Tất cả" || s.day === day);

        body.innerHTML = filtered.length ? filtered.map(s => `
            <tr>
                <td>${s.day}</td>
                <td>${s.start}</td>
                <td>${s.end}</td>
                <td><strong>${s.price.toLocaleString("vi-VN")}đ</strong></td>
                <td><span class="status-badge ${s.status === "Mở" ? "success" : "neutral"}">${s.status === "Mở" ? "Đang mở" : "Tạm đóng"}</span></td>
                <td>
                    <div class="action-group">
                        <button class="icon-action" data-action="edit" data-id="${s.id}" title="Chỉnh sửa"><i class="fa-solid fa-pen"></i></button>
                        <button class="icon-action" data-action="toggle" data-id="${s.id}" title="Đổi trạng thái"><i class="fa-solid fa-power-off"></i></button>
                        <button class="icon-action delete" data-action="delete" data-id="${s.id}" title="Xóa"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </td>
            </tr>
        `).join("") : `<tr><td colspan="6"><div class="empty-state"><i class="fa-solid fa-calendar-xmark"></i><p>Chưa có khung giờ.</p></div></td></tr>`;
    }

    function openModal(slot = null) {
        form.reset();
        document.getElementById("slotId").value = slot ? slot.id : "";
        document.getElementById("slotModalTitle").textContent = slot ? "Chỉnh sửa khung giờ" : "Thêm khung giờ";

        if (slot) {
            document.getElementById("slotDay").value = slot.day;
            document.getElementById("slotStart").value = slot.start;
            document.getElementById("slotEnd").value = slot.end;
            document.getElementById("slotPrice").value = slot.price;
            document.getElementById("slotStatus").value = slot.status;
        }

        modal.classList.add("show");
    }

    function hasOverlap(candidate, ignoredId = null) {
        const start = candidate.start;
        const end = candidate.end;

        return slots.some(s =>
            s.id !== ignoredId &&
            s.day === candidate.day &&
            s.start < end &&
            start < s.end
        );
    }

    document.getElementById("addSlotBtn").addEventListener("click", () => openModal());
    document.getElementById("scheduleDay").addEventListener("change", render);

    form.addEventListener("submit", event => {
        event.preventDefault();

        const id = document.getElementById("slotId").value;
        const data = {
            id: id ? Number(id) : Date.now(),
            day: document.getElementById("slotDay").value,
            start: document.getElementById("slotStart").value,
            end: document.getElementById("slotEnd").value,
            price: Number(document.getElementById("slotPrice").value),
            status: document.getElementById("slotStatus").value
        };

        if (data.start >= data.end) {
            showToast("Giờ kết thúc phải sau giờ bắt đầu.", "error");
            return;
        }

        if (data.price < 0) {
            showToast("Giá thuê không hợp lệ.", "error");
            return;
        }

        if (hasOverlap(data, id ? Number(id) : null)) {
            showToast("Khung giờ bị trùng với lịch đã thiết lập.", "error");
            return;
        }

        if (id) {
            slots = slots.map(s => s.id === Number(id) ? data : s);
            showToast("Đã cập nhật khung giờ.");
        } else {
            slots.push(data);
            showToast("Đã thêm khung giờ.");
        }

        modal.classList.remove("show");
        render();
    });

    body.addEventListener("click", event => {
        const button = event.target.closest("[data-action]");
        if (!button) return;

        const id = Number(button.dataset.id);
        const slot = slots.find(s => s.id === id);

        if (button.dataset.action === "edit") openModal(slot);

        if (button.dataset.action === "toggle") {
            slot.status = slot.status === "Mở" ? "Đóng" : "Mở";
            render();
            showToast("Đã cập nhật trạng thái khung giờ.");
        }

        if (button.dataset.action === "delete" && confirm("Bạn có chắc muốn xóa khung giờ này?")) {
            slots = slots.filter(s => s.id !== id);
            render();
            showToast("Đã xóa khung giờ.");
        }
    });

    document.querySelectorAll('[data-close-modal="slotModal"]').forEach(btn => {
        btn.addEventListener("click", () => modal.classList.remove("show"));
    });

    modal.addEventListener("click", event => {
        if (event.target === modal) modal.classList.remove("show");
    });

    render();
});
