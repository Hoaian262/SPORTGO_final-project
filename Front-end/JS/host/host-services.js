import { searchRows } from '../search.js';

const initHostServices = async () => {
    if (window.hostReady && !(await window.hostReady)) return;
    const body = document.getElementById("serviceTableBody");
    if (!body) return;

    let services = [];
    const categoryNames = { equipment: "Dụng cụ thể thao", drinks: "Đồ uống", amenities: "Tiện ích", other: "Khác", unclassified: "Chưa phân nhóm" };
    const categoryLabel = value => categoryNames[value] || categoryNames.unclassified;
    const api = window.sportGoApi;

    function statusLabel(active) {
        return active ? "Đang cung cấp" : "Tạm ngưng";
    }

    async function load() {
        const [serviceRows, venues] = await Promise.all([
            api.request("host/services", { auth: true }),
            api.request("host/venues?page=1", { auth: true })
        ]);
        services = serviceRows.map(service => ({
            ...service,
            category: service.category || "unclassified",
            status: statusLabel(service.active)
        }));
        const venueSelect = document.getElementById("serviceVenue");
        venueSelect.replaceChildren(...(venues.length
            ? venues.map(venue => new Option(venue.name, venue.id))
            : [new Option("Chưa có dữ liệu", "")]));
        const params = new URLSearchParams(window.location.search);
        const requestedStatus = ({ active: "Đang cung cấp", paused: "Tạm ngưng" })[params.get("status")];
        if (requestedStatus) document.getElementById("serviceStatusFilter").value = requestedStatus;
        const category = params.get("category") || "";
        if ([...document.getElementById("serviceCategoryFilter").options].some(option => option.value === category)) {
            document.getElementById("serviceCategoryFilter").value = category;
        }
        render();
        if (params.get("focus") === "category") document.getElementById("serviceCategoryFilter").focus({ preventScroll: true });
    }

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
        document.getElementById("serviceTypes").textContent = new Set(services.filter(s => s.category !== "unclassified" && categoryNames[s.category]).map(s => s.category)).size;
    }

    function render() {
        const searchInput = document.getElementById("serviceSearch");
        const status = document.getElementById("serviceStatusFilter").value;
        const category = document.getElementById("serviceCategoryFilter").value;

        const eligible = services.filter(s =>
            (!status || s.status === status) &&
            (!category || s.category === category)
        );
        const filtered = searchRows(eligible, searchInput, s => ({ name: s.name }));

        body.innerHTML = filtered.length ? filtered.map(s => `
            <tr>
                <td><strong>${escapeHTML(s.name)}</strong></td>
                <td>${escapeHTML(categoryLabel(s.category))}</td>
                <td>${escapeHTML(s.unit || "Chưa có đơn vị")}</td>
                <td>${escapeHTML(s.venue)}</td>
                <td><strong>${s.price.toLocaleString("vi-VN")}đ${s.unit ? "/" + escapeHTML(s.unit) : ""}</strong></td>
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
        `).join("") : `<tr><td colspan="8"><div class="empty-state"><i class="fa-solid fa-concierge-bell"></i><p>Không tìm thấy dịch vụ.</p></div></td></tr>`;

        updateStats();
    }

    function openModal(service = null) {
        form.reset();
        document.getElementById("serviceId").value = service ? service.id : "";
        document.getElementById("serviceModalTitle").textContent = service ? "Chỉnh sửa dịch vụ" : "Thêm dịch vụ";

        if (service) {
            document.getElementById("serviceName").value = service.name;
            document.getElementById("serviceCategory").value = service.category || "unclassified";
            document.getElementById("serviceUnit").value = service.unit || "";
            document.getElementById("serviceVenue").value = service.venueId;
            document.getElementById("servicePrice").value = service.price;
            document.getElementById("serviceDescription").value = service.description;
            document.getElementById("serviceStatus").value = service.status;
        }

        modal.classList.add("show");
    }

    document.getElementById("addServiceBtn").addEventListener("click", () => openModal());

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const id = document.getElementById("serviceId").value;
        const data = {
            id: id || null,
            name: document.getElementById("serviceName").value.trim(),
            venueId: document.getElementById("serviceVenue").value,
            price: Number(document.getElementById("servicePrice").value),
            description: document.getElementById("serviceDescription").value.trim(),
            active: document.getElementById("serviceStatus").value === "Đang cung cấp"
        };

        if (!data.name || !Number.isFinite(data.price) || data.price < 0 || !document.getElementById("serviceUnit").value.trim()) return;

        try {
            const path = "host/venues/" + encodeURIComponent(data.venueId) + "/services" + (id ? "/" + encodeURIComponent(id) : "");
            await api.request(path, {
                method: id ? "PUT" : "POST", auth: true,
                body: { name: data.name, description: data.description || null,
                    price: data.price, category: document.getElementById("serviceCategory").value, unit: document.getElementById("serviceUnit").value.trim(),
                    active: data.active }
            });
            modal.classList.remove("show");
            showToast(id ? "Đã cập nhật dịch vụ." : "Đã thêm dịch vụ.");
            await load();
        } catch (error) {
            showToast(error.message, "error");
        }
    });

    body.addEventListener("click", event => {
        const button = event.target.closest("[data-action]");
        if (!button) return;

        const id = button.dataset.id;
        const service = services.find(s => s.id === id);

        if (button.dataset.action === "edit") openModal(service);

        if (button.dataset.action === "toggle") {
            api.request("host/venues/" + encodeURIComponent(service.venueId) + "/services/" + encodeURIComponent(id), {
                method: "PUT", auth: true,
                body: { name: service.name, description: service.description || null,
                    price: service.price, unit: service.unit || null, category: service.category || "unclassified", active: !service.active }
            }).then(load).then(() => showToast("Đã cập nhật trạng thái dịch vụ."))
                .catch(error => showToast(error.message, "error"));
        }

        if (button.dataset.action === "delete" && confirm("Bạn có chắc muốn xóa dịch vụ này?")) {
            api.request("host/venues/" + encodeURIComponent(service.venueId) + "/services/" + encodeURIComponent(id), { method: "DELETE", auth: true })
                .then(load).then(() => showToast("Đã xóa dịch vụ."))
                .catch(error => showToast(error.message, "error"));
        }
    });

    document.getElementById("serviceSearch").addEventListener("input", render);
    document.getElementById("serviceStatusFilter").addEventListener("change", render);
    document.getElementById("serviceCategoryFilter").addEventListener("change", render);

    document.querySelectorAll('[data-close-modal="serviceModal"]').forEach(btn => {
        btn.addEventListener("click", () => modal.classList.remove("show"));
    });

    modal.addEventListener("click", event => {
        if (event.target === modal) modal.classList.remove("show");
    });

    load().catch(error => showToast(error.message, "error"));
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initHostServices, { once: true });
window.addEventListener('host:page-load', event => { if (event.detail?.script === 'host-services.js') initHostServices(); });
