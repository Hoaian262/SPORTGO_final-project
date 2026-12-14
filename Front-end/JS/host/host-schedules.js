
document.addEventListener("DOMContentLoaded", async () => {
    if (window.hostReady && !(await window.hostReady)) return;
    const body = document.getElementById("scheduleTableBody");
    if (!body) return;

    const api = window.sportGoApi;
    let slots = [];
    // Keep the Host API/database contract: Sunday = 0, Monday = 1, ..., Saturday = 6.
    const everyDay = "Mọi ngày";
    const days = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
    const dayNumbers = new Map(days.map((day, dayOfWeek) => [day, dayOfWeek]));
    dayNumbers.set(everyDay, null);
    const getDayLabel = dayOfWeek => dayOfWeek == null
        ? everyDay
        : Number.isInteger(dayOfWeek) && dayOfWeek >= 0 && dayOfWeek < days.length
            ? days[dayOfWeek]
            : `Không xác định (${dayOfWeek})`;

    async function load() {
        const [pricing, venues] = await Promise.all([
            api.request("host/pricing", { auth: true }),
            api.request("host/venues?page=1", { auth: true })
        ]);
        const courts = (await Promise.all(venues.map(venue =>
            api.request("host/venues/" + venue.id + "/courts", { auth: true })
                .then(items => items.map(court => ({ ...court, venue: venue.name })))
        ))).flat();
        const courtSelect = document.getElementById("scheduleVenue");
        courtSelect.replaceChildren(...(courts.length
            ? courts.map(court => new Option(`${court.venue} - ${court.name}`, court.id))
            : [new Option("Chưa có dữ liệu", "")]));
        slots = pricing.map(item => ({
            ...item,
            day: getDayLabel(item.dayOfWeek),
            start: String(item.startTime).slice(0, 5),
            end: String(item.endTime).slice(0, 5),
            price: Number(item.pricePerHour),
            status: item.active ? "Mở" : "Đóng"
        }));
        render();
        await renderCalendar(document.getElementById("calendarDate").value || new Date().toISOString().slice(0, 10));
    }

    async function renderCalendar(selectedDate) {
        const grid = document.getElementById("calendarGrid");
        if (!grid) return;
        const start = new Date(`${selectedDate}T00:00:00`);
        start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
        const end = new Date(start);
        end.setDate(end.getDate() + 7);
        const query = new URLSearchParams({ from: start.toISOString(), to: end.toISOString() });
        const calendar = await api.request("host/calendar?" + query, { auth: true });
        const groups = new Map();
        for (const item of calendar) {
            const key = item.startAt.slice(0, 10);
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(item);
        }
        const columns = [];
        for (let offset = 0; offset < 7; offset++) {
            const date = new Date(start);
            date.setDate(start.getDate() + offset);
            const key = date.toISOString().slice(0, 10);
            const column = document.createElement("div");
            column.className = "host-calendar-day";
            column.innerHTML = `<h4>${date.toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" })}</h4>`;
            for (const item of groups.get(key) || []) {
                const slot = document.createElement("div");
                slot.className = `calendar-slot ${item.status}`;
                slot.textContent = `${item.court} · ${new Date(item.startAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`;
                slot.title = `${item.venue} · ${item.status}`;
                column.append(slot);
            }
            if (!column.querySelector(".calendar-slot")) column.insertAdjacentHTML("beforeend", '<p class="calendar-empty">Trống</p>');
            columns.push(column);
        }
        grid.replaceChildren(...columns);
    }

    const modal = document.getElementById("slotModal");
    const form = document.getElementById("slotForm");

    function render() {
        const day = document.getElementById("scheduleDay").value;
        const filtered = slots.filter(s => day === "Tất cả" || s.day === day || s.day === everyDay);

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
        if (!slot && document.getElementById("scheduleVenue").value) {
            document.getElementById("scheduleVenue").value = document.getElementById("scheduleVenue").value;
        }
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
            s.courtId === candidate.courtId &&
            s.day === candidate.day &&
            s.start < end &&
            start < s.end
        );
    }

    document.getElementById("addSlotBtn").addEventListener("click", () => openModal());
    document.getElementById("scheduleDay").addEventListener("change", render);
    document.getElementById("calendarDate")?.addEventListener("change", event => {
        renderCalendar(event.target.value).catch(error => showToast(error.message, "error"));
    });

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const id = document.getElementById("slotId").value;
        const data = {
            id: id || null,
            courtId: id ? slots.find(s => s.id === id)?.courtId : document.getElementById("scheduleVenue").value,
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

        if (hasOverlap(data, id || null)) {
            showToast("Khung giờ bị trùng với lịch đã thiết lập.", "error");
            return;
        }

        if (!data.courtId) {
            showToast("Hãy chọn sân trước khi lưu.", "error");
            return;
        }

        try {
            const path = "host/courts/" + encodeURIComponent(data.courtId) + "/pricing" + (id ? "/" + encodeURIComponent(id) : "");
            await api.request(path, {
                method: id ? "PUT" : "POST", auth: true,
                body: { name: `${data.day} ${data.start}-${data.end}`, dayOfWeek: dayNumbers.get(data.day),
                    starts: data.start, ends: data.end, price: data.price, priority: 0,
                    effectiveFrom: null, effectiveTo: null, active: data.status === "Mở" }
            });
            modal.classList.remove("show");
            showToast(id ? "Đã cập nhật khung giờ." : "Đã thêm khung giờ.");
            await load();
        } catch (error) {
            showToast(error.message, "error");
        }
    });

    body.addEventListener("click", event => {
        const button = event.target.closest("[data-action]");
        if (!button) return;

        const id = button.dataset.id;
        const slot = slots.find(s => s.id === id);

        if (button.dataset.action === "edit") openModal(slot);

        if (button.dataset.action === "toggle") {
            if (!dayNumbers.has(slot.day)) {
                showToast("Không thể cập nhật khung giờ vì ngày áp dụng không hợp lệ.", "error");
                return;
            }
            api.request("host/courts/" + encodeURIComponent(slot.courtId) + "/pricing/" + encodeURIComponent(id), {
                method: "PUT", auth: true,
                body: { name: slot.name, dayOfWeek: dayNumbers.get(slot.day), starts: slot.start,
                    ends: slot.end, price: slot.price, priority: slot.priority || 0,
                    effectiveFrom: slot.effectiveFrom || null, effectiveTo: slot.effectiveTo || null,
                    active: !slot.active }
            }).then(load).then(() => showToast("Đã cập nhật trạng thái khung giờ."))
                .catch(error => showToast(error.message, "error"));
        }

        if (button.dataset.action === "delete" && confirm("Bạn có chắc muốn xóa khung giờ này?")) {
            api.request("host/courts/" + encodeURIComponent(slot.courtId) + "/pricing/" + encodeURIComponent(id), { method: "DELETE", auth: true })
                .then(load).then(() => showToast("Đã xóa khung giờ."))
                .catch(error => showToast(error.message, "error"));
        }
    });

    document.querySelectorAll('[data-close-modal="slotModal"]').forEach(btn => {
        btn.addEventListener("click", () => modal.classList.remove("show"));
    });

    modal.addEventListener("click", event => {
        if (event.target === modal) modal.classList.remove("show");
    });

    load().catch(error => showToast(error.message, "error"));
});
