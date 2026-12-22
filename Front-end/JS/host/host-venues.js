import { searchRows } from '../search.js';

const initHostVenues = async () => {
    if (window.hostReady && !(await window.hostReady)) return;
    const body = document.getElementById("venueTableBody");
    if (!body) return;

    let venues = [];

    const api = window.sportGoApi;

    function statusLabel(status) {
        return ({ approved: "Đang hoạt động", suspended: "Tạm ngưng", pending: "Chờ kiểm duyệt", rejected: "Bị từ chối", draft: "Bản nháp" })[status] || status;
    }

    function slugify(value) {
        return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
            .toLowerCase().replace(/đ/g, "d").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    }

    async function load() {
        venues = (await api.request("host/venues?page=1", { auth: true })).map(venue => ({
            ...venue,
            rawStatus: venue.status,
            sport: "Địa điểm",
            quantity: venue.courtCount ?? 0,
            status: statusLabel(venue.status)
        }));
        const requestedStatus = new URLSearchParams(window.location.search).get("status");
        const statusLabels = { approved: "Đang hoạt động", pending: "Chờ kiểm duyệt", suspended: "Tạm ngưng", rejected: "Bị từ chối", draft: "Bản nháp" };
        if (statusLabels[requestedStatus]) document.getElementById("venueStatusFilter").value = statusLabels[requestedStatus];
        render();
    }

    const modal = document.getElementById("venueModal");
    const form = document.getElementById("venueForm");

    function badge(status) {
        const cls = status === "Đang hoạt động" ? "success" : status === "Chờ kiểm duyệt" ? "warning" :
                    status === "Bị từ chối" ? "danger" : "neutral";
        return `<span class="status-badge ${cls}">${status}</span>`;
    }

    function updateStats() {
        document.getElementById("venueCount").textContent = venues.length;
        document.getElementById("venueActive").textContent = venues.filter(v => v.status === "Đang hoạt động").length;
        document.getElementById("venuePending").textContent = venues.filter(v => v.status === "Chờ kiểm duyệt").length;
        document.getElementById("venuePaused").textContent = venues.filter(v => v.rawStatus === "suspended").length;
    }

    function render() {
        const searchInput = document.getElementById("venueSearch");
        const status = document.getElementById("venueStatusFilter").value;

        const eligible = venues.filter(v =>
            (!status || v.status === status)
        );
        const filtered = searchRows(eligible, searchInput);

        body.innerHTML = filtered.length ? filtered.map(v => `
            <tr>
                <td><strong>${escapeHTML(v.name)}</strong></td>
                <td>${escapeHTML(v.sport)}</td>
                <td>${escapeHTML(v.address)}</td>
                <td>${v.quantity}</td>
                <td>${badge(v.status)}</td>
                <td>
                    <div class="action-group">
                        <button class="icon-action" data-action="edit" data-id="${v.id}" title="Chỉnh sửa"><i class="fa-solid fa-pen"></i></button>
                        ${["approved", "suspended"].includes(v.rawStatus) ? `<button class="icon-action" data-action="toggle-status" data-id="${v.id}" title="${v.rawStatus === "approved" ? "Tạm ngưng sân" : "Mở lại sân"}" aria-label="${v.rawStatus === "approved" ? "Tạm ngưng sân" : "Mở lại sân"}"><i class="fa-solid fa-power-off"></i></button>` : ""}
                        <button class="icon-action delete" data-action="delete" data-id="${v.id}" title="Xóa"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </td>
            </tr>
        `).join("") : `<tr><td colspan="6"><div class="empty-state"><i class="fa-solid fa-building"></i><p>Không tìm thấy sân phù hợp.</p></div></td></tr>`;

        updateStats();
    }

    function escapeHTML(value) {
        return String(value).replace(/[&<>"']/g, char => ({
            "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
        }[char]));
    }

    function openModal(venue = null) {
        form.reset();
        document.getElementById("venueId").value = venue ? venue.id : "";
        document.getElementById("venueModalTitle").textContent = venue ? "Chỉnh sửa sân" : "Thêm sân mới";

        if (venue) {
            document.getElementById("venueName").value = venue.name;
            document.getElementById("venueSport").value = venue.sport;
            document.getElementById("venueQuantity").value = venue.quantity;
            document.getElementById("venueAddress").value = venue.address;
            document.getElementById("venueDescription").value = venue.description || "";
            document.getElementById("venueImage").value = venue.image || "";
        }

        modal.classList.add("show");
    }

    document.getElementById("addVenueBtn").addEventListener("click", () => openModal());

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const id = document.getElementById("venueId").value;
        const currentVenue = venues.find(item => String(item.id) === String(id));
        const data = {
            id: id || null,
            name: document.getElementById("venueName").value.trim(),
            quantity: Number(document.getElementById("venueQuantity").value),
            address: document.getElementById("venueAddress").value.trim(),
            description: document.getElementById("venueDescription").value.trim(),
            image: document.getElementById("venueImage").value.trim(),
        };

        if (!data.name || !data.address || data.quantity < 1) return;

        try {
            if (id) {
                await api.request("host/venues/" + encodeURIComponent(id), {
                    method: "PUT", auth: true,
                    body: { name: data.name, address: data.address, district: null,
                        description: data.description || null, coverImage: data.image || null }
                });
                if (["draft", "rejected"].includes(currentVenue?.rawStatus)) {
                    await api.request("host/venues/" + encodeURIComponent(id) + "/submit", {
                        method: "POST", auth: true
                    });
                    showToast("Đã cập nhật và gửi lại địa điểm chờ Admin duyệt.");
                } else {
                    showToast("Đã cập nhật thông tin địa điểm.");
                }
            } else {
                const created = await api.request("host/venues", {
                    method: "POST", auth: true,
                    body: { name: data.name, slug: slugify(data.name) + "-" + Date.now(), address: data.address, district: null }
                });
                await api.request("host/venues/" + encodeURIComponent(created.id) + "/submit", {
                    method: "POST", auth: true
                });
                showToast("Đã thêm địa điểm và gửi Admin chờ duyệt.");
            }
            modal.classList.remove("show");
            await load();
        } catch (error) {
            showToast(error.message, "error");
        }
    });

    body.addEventListener("click", event => {
        const button = event.target.closest("[data-action]");
        if (!button) return;

        const id = button.dataset.id;
        const venue = venues.find(v => v.id === id);

        if (button.dataset.action === "edit") {
            openModal(venue);
        }

        if (button.dataset.action === "toggle-status") {
            const active = venue.rawStatus === "suspended";
            const action = active ? "mở lại" : "tạm ngưng";
            if (!confirm(`Bạn có chắc muốn ${action} ${venue.name}? ${active ? "Sân sẽ xuất hiện lại với khách hàng." : "Khách hàng sẽ không thể tìm và đặt sân này mới."}`)) return;
            button.disabled = true;
            api.request("host/venues/" + encodeURIComponent(id) + "/status", {
                method: "PUT", auth: true, body: { active }
            }).then(async () => {
                await load();
                showToast(active ? "Đã mở lại địa điểm." : "Đã tạm ngưng địa điểm.");
            }).catch(error => {
                button.disabled = false;
                showToast(error.message, "error");
            });
        }

        if (button.dataset.action === "delete") {
            if (confirm(`Bạn có chắc muốn xóa ${venue.name}?`)) {
                api.request("host/venues/" + encodeURIComponent(id), { method: "DELETE", auth: true })
                    .then(() => load())
                    .then(() => showToast("Đã xóa địa điểm."))
                    .catch(error => showToast(error.message, "error"));
            }
        }
    });

    document.getElementById("venueSearch").addEventListener("input", render);
    document.getElementById("venueStatusFilter").addEventListener("change", render);

    document.querySelectorAll('[data-close-modal="venueModal"]').forEach(btn => {
        btn.addEventListener("click", () => modal.classList.remove("show"));
    });

    modal.addEventListener("click", event => {
        if (event.target === modal) modal.classList.remove("show");
    });

    load().catch(error => showToast(error.message, "error"));
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initHostVenues, { once: true });
window.addEventListener('host:page-load', event => { if (event.detail?.script === 'host-venues.js') initHostVenues(); });
