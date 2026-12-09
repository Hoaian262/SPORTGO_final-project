
document.addEventListener("DOMContentLoaded", () => {
    const body = document.getElementById("serviceTableBody");
    if (!body) return;

    let services = [
        {id:1, name:"Thuê vợt", category:"Thiết bị thể thao", venue:"Sân cầu lông A", price:20000, description:"Thuê vợt cầu lông", status:"Đang cung cấp"},
        {id:2, name:"Nước suối", category:"Đồ uống", venue:"Tất cả sân", price:10000, description:"Nước uống đóng chai", status:"Đang cung cấp"},
        {id:3, name:"Thuê bóng", category:"Thiết bị thể thao", venue:"Sân bóng đá B", price:30000, description:"Thuê bóng thi đấu", status:"Đang cung cấp"},
        {id:4, name:"Khăn lạnh", category:"Tiện ích", venue:"Tất cả sân", price:10000, description:"Khăn lạnh sử dụng một lần", status:"Tạm ngưng"},
        {id:5, name:"Thuê giày", category:"Thiết bị thể thao", venue:"Sân bóng đá B", price:40000, description:"Giày thi đấu", status:"Đang cung cấp"}
    ];

    const modal = document.getElementById("serviceModal");
    const form = document.getElementById("serviceForm");

    function escapeHTML(value) {
        return String(value).replace(/[&<>"']/g, char => ({
            "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
        }[char]));
    }

    function updateStats() {
        document.getElementById("serviceCount").textContent = services.length;
        document.getElementById("serviceActive").textContent = services.filter(s => s.status === "Đang cung cấp").length;
        document.getElementById("servicePaused").textContent = services.filter(s => s.status === "Tạm ngưng").length;
        document.getElementById("serviceTypes").textContent = new Set(services.map(s => s.category)).size;
    }

    function render() {
        const keyword = document.getElementById("serviceSearch").value.toLowerCase();
        const status = document.getElementById("serviceStatusFilter").value;

        const filtered = services.filter(s =>
            s.name.toLowerCase().includes(keyword) &&
            (!status || s.status === status)
        );

        body.innerHTML = filtered.length ? filtered.map(s => `
            <tr>
                <td><strong>${escapeHTML(s.name)}</strong></td>
                <td>${escapeHTML(s.category)}</td>
                <td>${escapeHTML(s.venue)}</td>
                <td><strong>${s.price.toLocaleString("vi-VN")}đ</strong></td>
                <td>${escapeHTML(s.description || "")}</td>
                <td><span class="status-badge ${s.status === "Đang cung cấp" ? "success" : "neutral"}">${s.status}</span></td>
                <td>
                    <div class="action-group">
                        <button class="icon-action" data-action="edit" data-id="${s.id}" title="Chỉnh sửa"><i class="fa-solid fa-pen"></i></button>
                        <button class="icon-action" data-action="toggle" data-id="${s.id}" title="Bật/tắt"><i class="fa-solid fa-power-off"></i></button>
                        <button class="icon-action delete" data-action="delete" data-id="${s.id}" title="Xóa"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </td>
            </tr>
        `).join("") : `<tr><td colspan="7"><div class="empty-state"><i class="fa-solid fa-concierge-bell"></i><p>Không tìm thấy dịch vụ.</p></div></td></tr>`;

        updateStats();
    }

    function openModal(service = null) {
        form.reset();
        document.getElementById("serviceId").value = service ? service.id : "";
        document.getElementById("serviceModalTitle").textContent = service ? "Chỉnh sửa dịch vụ" : "Thêm dịch vụ";

        if (service) {
            document.getElementById("serviceName").value = service.name;
            document.getElementById("serviceCategory").value = service.category;
            document.getElementById("serviceVenue").value = service.venue;
            document.getElementById("servicePrice").value = service.price;
            document.getElementById("serviceDescription").value = service.description;
            document.getElementById("serviceStatus").value = service.status;
        }

        modal.classList.add("show");
    }

    document.getElementById("addServiceBtn").addEventListener("click", () => openModal());

    form.addEventListener("submit", event => {
        event.preventDefault();

        const id = document.getElementById("serviceId").value;
        const data = {
            id: id ? Number(id) : Date.now(),
            name: document.getElementById("serviceName").value.trim(),
            category: document.getElementById("serviceCategory").value,
            venue: document.getElementById("serviceVenue").value,
            price: Number(document.getElementById("servicePrice").value),
            description: document.getElementById("serviceDescription").value.trim(),
            status: document.getElementById("serviceStatus").value
        };

        if (!data.name || data.price < 0) return;

        if (id) {
            services = services.map(s => s.id === Number(id) ? data : s);
            showToast("Đã cập nhật dịch vụ.");
        } else {
            services.push(data);
            showToast("Đã thêm dịch vụ mới.");
        }

        modal.classList.remove("show");
        render();
    });

    body.addEventListener("click", event => {
        const button = event.target.closest("[data-action]");
        if (!button) return;

        const id = Number(button.dataset.id);
        const service = services.find(s => s.id === id);

        if (button.dataset.action === "edit") openModal(service);

        if (button.dataset.action === "toggle") {
            service.status = service.status === "Đang cung cấp" ? "Tạm ngưng" : "Đang cung cấp";
            render();
            showToast("Đã cập nhật trạng thái dịch vụ.");
        }

        if (button.dataset.action === "delete" && confirm("Bạn có chắc muốn xóa dịch vụ này?")) {
            services = services.filter(s => s.id !== id);
            render();
            showToast("Đã xóa dịch vụ.");
        }
    });

    document.getElementById("serviceSearch").addEventListener("input", render);
    document.getElementById("serviceStatusFilter").addEventListener("change", render);

    document.querySelectorAll('[data-close-modal="serviceModal"]').forEach(btn => {
        btn.addEventListener("click", () => modal.classList.remove("show"));
    });

    modal.addEventListener("click", event => {
        if (event.target === modal) modal.classList.remove("show");
    });

    render();
});
