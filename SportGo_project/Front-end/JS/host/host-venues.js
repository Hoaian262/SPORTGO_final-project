
document.addEventListener("DOMContentLoaded", () => {
    const body = document.getElementById("venueTableBody");
    if (!body) return;

    let venues = [
        {id:1, name:"Sân cầu lông A", sport:"Cầu lông", address:"Quận 1, TP.HCM", quantity:3, status:"Đang hoạt động"},
        {id:2, name:"Sân bóng đá B", sport:"Bóng đá", address:"Quận 7, TP.HCM", quantity:2, status:"Đang hoạt động"},
        {id:3, name:"Sân tennis C", sport:"Tennis", address:"Quận 3, TP.HCM", quantity:2, status:"Chờ kiểm duyệt"},
        {id:4, name:"Sân cầu lông D", sport:"Cầu lông", address:"TP. Thủ Đức, TP.HCM", quantity:4, status:"Tạm ngưng"}
    ];

    const modal = document.getElementById("venueModal");
    const form = document.getElementById("venueForm");

    function badge(status) {
        const cls = status === "Đang hoạt động" ? "success" :
                    status === "Chờ kiểm duyệt" ? "warning" : "neutral";
        return `<span class="status-badge ${cls}">${status}</span>`;
    }

    function updateStats() {
        document.getElementById("venueCount").textContent = venues.length;
        document.getElementById("venueActive").textContent = venues.filter(v => v.status === "Đang hoạt động").length;
        document.getElementById("venuePending").textContent = venues.filter(v => v.status === "Chờ kiểm duyệt").length;
        document.getElementById("venuePaused").textContent = venues.filter(v => v.status === "Tạm ngưng").length;
    }

    function render() {
        const keyword = document.getElementById("venueSearch").value.toLowerCase();
        const sport = document.getElementById("venueSportFilter").value;
        const status = document.getElementById("venueStatusFilter").value;

        const filtered = venues.filter(v =>
            v.name.toLowerCase().includes(keyword) &&
            (!sport || v.sport === sport) &&
            (!status || v.status === status)
        );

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

    form.addEventListener("submit", event => {
        event.preventDefault();

        const id = document.getElementById("venueId").value;
        const data = {
            id: id ? Number(id) : Date.now(),
            name: document.getElementById("venueName").value.trim(),
            sport: document.getElementById("venueSport").value,
            quantity: Number(document.getElementById("venueQuantity").value),
            address: document.getElementById("venueAddress").value.trim(),
            description: document.getElementById("venueDescription").value.trim(),
            image: document.getElementById("venueImage").value.trim(),
            status: "Chờ kiểm duyệt"
        };

        if (!data.name || !data.address || data.quantity < 1) return;

        if (id) {
            const old = venues.find(v => v.id === Number(id));
            data.status = old.status;
            venues = venues.map(v => v.id === Number(id) ? data : v);
            showToast("Đã cập nhật thông tin sân.");
        } else {
            venues.push(data);
            showToast("Đã thêm sân. Sân mới đang chờ kiểm duyệt.");
        }

        modal.classList.remove("show");
        render();
    });

    body.addEventListener("click", event => {
        const button = event.target.closest("[data-action]");
        if (!button) return;

        const id = Number(button.dataset.id);
        const venue = venues.find(v => v.id === id);

        if (button.dataset.action === "edit") {
            openModal(venue);
        }

        if (button.dataset.action === "delete") {
            if (confirm(`Bạn có chắc muốn xóa ${venue.name}?`)) {
                venues = venues.filter(v => v.id !== id);
                render();
                showToast("Đã xóa sân khỏi danh sách demo.");
            }
        }
    });

    document.getElementById("venueSearch").addEventListener("input", render);
    document.getElementById("venueSportFilter").addEventListener("change", render);
    document.getElementById("venueStatusFilter").addEventListener("change", render);

    document.querySelectorAll('[data-close-modal="venueModal"]').forEach(btn => {
        btn.addEventListener("click", () => modal.classList.remove("show"));
    });

    modal.addEventListener("click", event => {
        if (event.target === modal) modal.classList.remove("show");
    });

    render();
});
