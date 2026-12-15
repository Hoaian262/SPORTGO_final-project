document.addEventListener("DOMContentLoaded", async () => {
    if (window.hostReady && !(await window.hostReady)) return;

    const api = window.sportGoApi;
    const venueSelect = document.getElementById("scheduleVenue");
    const courtSelect = document.getElementById("scheduleCourt");
    const daySelect = document.getElementById("scheduleDay");
    const priceStatus = document.getElementById("scheduleStatus");
    const calendarStatus = document.getElementById("calendarStatus");
    const dateInput = document.getElementById("calendarDate");
    const tableHead = document.getElementById("scheduleTableHead");
    const tableBody = document.getElementById("scheduleTableBody");
    const calendarGrid = document.getElementById("calendarGrid");
    const addButton = document.getElementById("addSlotBtn");
    const slotModal = document.getElementById("slotModal");
    const slotForm = document.getElementById("slotForm");
    const detailModal = document.getElementById("calendarDetailModal");
    const detailContent = document.getElementById("calendarDetailContent");

    const days = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
    const dayNumbers = new Map(days.map((day, index) => [day, index]));
    dayNumbers.set("Mọi ngày", null);
    const labels = { available: "Còn trống", booked: "Đã đặt", held: "Đang giữ chỗ", blocked: "Bị khóa", not_open: "Chưa mở bán" };
    const shortLabels = { available: "Trống", booked: "Đã đặt", held: "Đang giữ", blocked: "Bị khóa", not_open: "Chưa mở" };
    const escapeHtml = value => String(value == null ? "" : value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const money = value => Number(value || 0).toLocaleString("vi-VN") + "đ";
    const dayLabel = value => value == null ? "Mọi ngày" : Number.isInteger(value) && value >= 0 && value <= 6 ? days[value] : "Không xác định (" + value + ")";

    let venues = [], courts = [], rules = [], events = [], schedules = [];
    let version = 0, courtVersion = 0;
    const detailByKey = new Map();

    function today() {
        return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    }
    function addDays(text, amount) {
        const parts = text.split("-").map(Number);
        const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + amount));
        return date.getUTCFullYear() + "-" + String(date.getUTCMonth() + 1).padStart(2, "0") + "-" + String(date.getUTCDate()).padStart(2, "0");
    }
    function monday(text) {
        const parts = text.split("-").map(Number);
        const offset = (new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay() + 6) % 7;
        return addDays(text, -offset);
    }
    function query(values) {
        const params = new URLSearchParams();
        Object.entries(values).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
        });
        return params.toString();
    }
    function filters() {
        return { venueId: venueSelect.value, courtId: courtSelect.value, dayOfWeek: daySelect.value,
            priceStatus: priceStatus.value, calendarStatus: calendarStatus.value };
    }
    function tableState(message, type) {
        tableBody.innerHTML = "";
        const row = document.createElement("tr"), cell = document.createElement("td"), state = document.createElement("div");
        cell.colSpan = courtSelect.value ? 6 : 7;
        state.className = "schedule-state " + (type || "empty");
        state.textContent = message;
        cell.append(state); row.append(cell); tableBody.append(row);
        document.getElementById("scheduleCount").textContent = "";
    }
    function calendarState(message, type) {
        calendarGrid.innerHTML = "";
        const state = document.createElement("div");
        state.className = "schedule-state " + (type || "empty");
        state.textContent = message;
        calendarGrid.append(state);
    }
    function clearData(message, type) {
        rules = []; events = []; schedules = []; detailByKey.clear();
        tableState(message, type); calendarState(message, type);
    }
    function setScope() {
        const venue = venues.find(item => item.id === venueSelect.value);
        const court = courts.find(item => item.id === courtSelect.value);
        document.getElementById("scheduleScope").textContent = !venue ? "Chọn sân chính để tải lịch."
            : court ? venue.name + " · " + court.name : venue.name + " · Tất cả " + courts.length + " sân con";
        addButton.disabled = !venue || !court;
    }
    async function loadVenues() {
        venueSelect.replaceChildren(new Option("Đang tải sân chính…", ""));
        try {
            venues = [];
            for (let page = 1; page <= 100; page++) {
                const batch = await api.request("host/venues?page=" + page, { auth: true });
                venues.push(...batch);
                if (batch.length < 30) break;
            }
            venueSelect.replaceChildren(new Option(venues.length ? "Chọn sân chính" : "Chưa có sân chính", ""),
                ...venues.map(item => new Option(item.name, item.id)));
            if (!venues.length) clearData("Tài khoản Host chưa có sân chính.");
        } catch (error) {
            venueSelect.replaceChildren(new Option("Không tải được sân chính", ""));
            clearData(error.message || "Không tải được danh sách sân chính.", "error");
        }
    }
    async function loadCourts(venueId) {
        const current = ++courtVersion;
        courtSelect.disabled = true;
        courtSelect.replaceChildren(new Option(venueId ? "Đang tải sân con…" : "Chọn sân chính trước", ""));
        courts = []; setScope();
        if (!venueId) return true;
        try {
            const items = await api.request("host/venues/" + encodeURIComponent(venueId) + "/courts", { auth: true });
            if (current !== courtVersion) return;
            courts = items;
            courtSelect.replaceChildren(new Option(courts.length ? "Tất cả sân con (" + courts.length + ")" : "Chưa có sân con", ""),
                ...courts.map(item => new Option(item.name, item.id)));
            courtSelect.disabled = !courts.length;
            setScope();
            return true;
        } catch (error) {
            if (current !== courtVersion) return;
            clearData(error.message || "Không tải được danh sách sân con.", "error");
            return false;
        }
    }
    function dataPaths() {
        const f = filters(), common = { venueId: f.venueId, courtId: f.courtId, dayOfWeek: f.dayOfWeek };
        const start = monday(dateInput.value || today()), end = addDays(start, 7);
        const from = new Date(start + "T00:00:00+07:00").toISOString();
        const to = new Date(end + "T00:00:00+07:00").toISOString();
        return {
            f, start,
            pricing: "host/pricing?" + query({ ...common, status: f.priceStatus }),
            calendar: "host/calendar?" + query({ ...common, from, to, status: f.calendarStatus }),
            schedule: "host/schedules?" + query(common)
        };
    }
    async function reload() {
        const current = ++version, f = filters();
        setScope();
        if (!f.venueId) { clearData("Chọn sân chính để xem khung giờ."); return; }
        if (!courts.length) { clearData("Sân chính này chưa có sân con."); return; }
        clearData("Đang tải dữ liệu…", "loading");
        const paths = dataPaths();
        const results = await Promise.allSettled([
            api.request(paths.pricing, { auth: true }),
            api.request(paths.calendar, { auth: true }),
            api.request(paths.schedule, { auth: true })
        ]);
        if (current !== version) return;
        if (results[0].status === "fulfilled") {
            rules = results[0].value.map(item => ({ ...item, day: dayLabel(item.dayOfWeek),
                startTime: String(item.startTime || "").slice(0, 5), endTime: String(item.endTime || "").slice(0, 5),
                price: Number(item.pricePerHour || 0) }));
            renderRules();
        } else tableState(results[0].reason.message || "Không tải được khung giờ.", "error");
        if (results[1].status === "fulfilled" && results[2].status === "fulfilled") {
            events = results[1].value; schedules = results[2].value;
            renderCalendar(paths.start, f);
        } else {
            const error = results[1].status === "rejected" ? results[1].reason : results[2].reason;
            calendarState(error.message || "Không tải được lịch sân.", "error");
        }
    }
    function renderRules() {
        const grouped = new Map();
        rules.forEach(rule => {
            if (!grouped.has(rule.courtId)) grouped.set(rule.courtId, []);
            grouped.get(rule.courtId).push(rule);
        });
        const showCourt = !courtSelect.value, columns = showCourt ? 7 : 6;
        tableHead.innerHTML = "<th>NGÀY ÁP DỤNG</th>" + (showCourt ? "<th>SÂN CON</th>" : "") +
            "<th>GIỜ BẮT ĐẦU</th><th>GIỜ KẾT THÚC</th><th>GIÁ THUÊ</th><th>TRẠNG THÁI</th><th>THAO TÁC</th>";
        const rows = [];
        courts.forEach(court => {
            const courtRules = grouped.get(court.id) || [];
            if (!showCourt && !courtRules.length) return;
            if (showCourt) rows.push('<tr class="schedule-group-row"><th colspan="' + columns + '">' + escapeHtml(court.name) + "</th></tr>");
            if (!courtRules.length) {
                rows.push('<tr><td colspan="' + columns + '"><div class="schedule-state">Sân con này chưa có khung giờ phù hợp.</div></td></tr>');
            }
            courtRules.forEach(rule => {
                rows.push("<tr><td>" + escapeHtml(rule.day) + "</td>" +
                    (showCourt ? "<td>" + escapeHtml(rule.court || court.name) + "</td>" : "") +
                    "<td>" + escapeHtml(rule.startTime || "—") + "</td><td>" + escapeHtml(rule.endTime || "—") +
                    '</td><td><strong>' + money(rule.price) + '</strong></td><td><span class="schedule-rule-status ' +
                    (rule.active ? "open" : "closed") + '">' + (rule.active ? "Đang mở" : "Tạm đóng") +
                    '</span></td><td><div class="action-group"><button class="icon-action" data-action="edit" data-id="' +
                    escapeHtml(rule.id) + '" title="Chỉnh sửa"><i class="fa-solid fa-pen"></i></button><button class="icon-action" data-action="toggle" data-id="' +
                    escapeHtml(rule.id) + '" title="Đổi trạng thái"><i class="fa-solid fa-power-off"></i></button><button class="icon-action delete" data-action="delete" data-id="' +
                    escapeHtml(rule.id) + '" title="Xóa"><i class="fa-solid fa-trash"></i></button></div></td></tr>');
            });
        });
        tableBody.innerHTML = rows.length ? rows.join("") : '<tr><td colspan="' + columns + '"><div class="schedule-state">Không có khung giờ phù hợp với bộ lọc.</div></td></tr>';
        document.getElementById("scheduleCount").textContent = rules.length + " quy tắc giá";
    }
    function dateLabel(text) {
        const p = text.split("-").map(Number);
        return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", weekday: "long", day: "2-digit", month: "2-digit" })
            .format(new Date(Date.UTC(p[0], p[1] - 1, p[2], 5)));
    }
    function minuteOf(value) {
        const m = String(value || "").match(/(\d{2}):(\d{2})/);
        return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
    }
    function eventMinute(value) {
        const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
            .format(new Date(value)).split(":").map(Number);
        return p[0] * 60 + p[1];
    }
    function eventDate(value) {
        return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" })
            .format(new Date(value));
    }
    function renderCalendar(weekStart, f) {
        detailByKey.clear(); calendarGrid.innerHTML = "";
        const venue = venues.find(item => item.id === f.venueId);
        const visibleCourts = courts.filter(item => !f.courtId || item.id === f.courtId);
        if (!venue || !visibleCourts.length) return calendarState("Không có sân con để hiển thị.");
        const group = document.createElement("section"); group.className = "schedule-venue-group";
        const title = document.createElement("h4"); title.className = "schedule-venue-title";
        title.innerHTML = '<i class="fa-solid fa-building"></i>' + escapeHtml(venue.name); group.append(title);
        visibleCourts.forEach(court => {
            const panel = document.createElement("article"); panel.className = "schedule-court-panel";
            panel.innerHTML = '<div class="schedule-court-heading"><div><span>SÂN CON</span><h5>' + escapeHtml(court.name) +
                '</h5></div><span>' + events.filter(item => item.courtId === court.id).length + " khung giờ thực tế</span></div>";
            const scroll = document.createElement("div"); scroll.className = "schedule-timeline-scroll";
            const ruler = document.createElement("div"); ruler.className = "schedule-timeline-row schedule-timeline-ruler";
            const rulerDay = document.createElement("div"); rulerDay.className = "schedule-timeline-day"; rulerDay.textContent = "Ngày / giờ"; ruler.append(rulerDay);
            const rulerTrack = document.createElement("div"); rulerTrack.className = "schedule-timeline-track";
            for (let hour = 0; hour < 24; hour++) {
                const label = document.createElement("span"); label.style.gridColumn = (hour * 2 + 1) + " / span 2";
                label.textContent = String(hour).padStart(2, "0") + ":00"; rulerTrack.append(label);
            }
            ruler.append(rulerTrack); scroll.append(ruler);
            let rowCount = 0;
            for (let offset = 0; offset < 7; offset++) {
                const date = addDays(weekStart, offset), weekday = new Date(date + "T00:00:00+07:00").getUTCDay();
                if (f.dayOfWeek !== "" && Number(f.dayOfWeek) !== weekday) continue;
                rowCount++;
                const schedule = schedules.find(item => item.courtId === court.id && item.dayOfWeek === weekday && item.active);
                const dayEvents = events.filter(item => item.courtId === court.id && eventDate(item.startAt) === date)
                    .map(item => ({ ...item, startMinute: eventMinute(item.startAt), endMinute: eventMinute(item.endAt) }))
                    .sort((a, b) => a.startMinute - b.startMinute);
                const row = document.createElement("div"); row.className = "schedule-timeline-row";
                const day = document.createElement("div"); day.className = "schedule-timeline-day";
                day.innerHTML = "<strong>" + escapeHtml(dateLabel(date)) + "</strong><span>" + date + "</span>"; row.append(day);
                const track = document.createElement("div"); track.className = "schedule-timeline-track";
                let tick = 0;
                while (tick < 48) {
                    const min = tick * 30, event = dayEvents.find(item => item.startMinute < min + 30 && item.endMinute > min);
                    const status = event ? event.status : "not_open";
                    let endTick = event ? Math.max(tick + 1, Math.ceil(event.endMinute / 30)) : tick + 1;
                    if (!event) while (endTick < 48 && !dayEvents.some(item => item.startMinute < endTick * 30 + 30 && item.endMinute > endTick * 30)) endTick++;
                    if (!f.calendarStatus || f.calendarStatus === status) {
                        const block = document.createElement("button"); block.type = "button";
                        block.className = "schedule-timeline-block " + status;
                        const startMin = event ? event.startMinute : min, endMin = event ? event.endMinute : endTick * 30;
                        block.style.gridColumn = (Math.max(0, Math.floor(startMin / 30)) + 1) + " / " + (Math.min(48, Math.ceil(endMin / 30)) + 1);
                        block.textContent = event ? (shortLabels[status] || status) + " · " + String(Math.floor(event.startMinute / 60)).padStart(2, "0") + ":" + String(event.startMinute % 60).padStart(2, "0")
                            : "Chưa mở bán";
                        const withinOpening = schedule && startMin >= minuteOf(schedule.openTime) && startMin < minuteOf(schedule.closeTime);
                        const notOpenReason = status === "not_open" ? (withinOpening ? " · chưa tạo khung bán" : " · ngoài giờ hoạt động") : "";
                        block.title = (labels[status] || status) + notOpenReason + " · " + date + " · " + String(Math.floor(startMin / 60)).padStart(2, "0") + ":" + String(startMin % 60).padStart(2, "0");
                        const key = court.id + "|" + date + "|" + tick + "|" + (event ? event.id : "empty");
                        detailByKey.set(key, event ? { ...event, _date: date, _court: court, _status: status }
                            : { _date: date, _court: court, _status: "not_open", startMinute: startMin, endMinute: endMin });
                        block.dataset.eventKey = key; track.append(block);
                    }
                    tick = Math.max(endTick, tick + 1);
                }
                row.append(track); scroll.append(row);
            }
            panel.append(scroll); group.append(panel);
            if (!rowCount) calendarState("Không có ngày phù hợp với bộ lọc.");
        });
        calendarGrid.append(group);
    }
    function openRule(rule) {
        slotForm.reset();
        document.getElementById("slotId").value = rule ? rule.id : "";
        document.getElementById("slotModalTitle").textContent = rule ? "Chỉnh sửa khung giờ" : "Thêm khung giờ";
        if (rule) {
            document.getElementById("slotDay").value = rule.day;
            document.getElementById("slotStart").value = rule.startTime;
            document.getElementById("slotEnd").value = rule.endTime;
            document.getElementById("slotPrice").value = rule.price;
            document.getElementById("slotStatus").value = rule.active ? "open" : "closed";
        }
        slotModal.classList.add("show");
    }
    function overlaps(candidate, ignoreId) {
        return rules.some(rule => {
            if (rule.id === ignoreId || rule.courtId !== candidate.courtId) return false;
            const sameDay = rule.day === "Mọi ngày" || candidate.day === "Mọi ngày" || rule.day === candidate.day;
            return sameDay && rule.startTime < candidate.end && candidate.start < rule.endTime;
        });
    }
    function showDetails(item) {
        const start = item.startMinute == null ? eventMinute(item.startAt) : item.startMinute;
        const end = item.endMinute == null ? eventMinute(item.endAt) : item.endMinute;
        const values = [["Sân chính", venues.find(v => v.id === venueSelect.value)?.name || "—"],
            ["Sân con", item._court?.name || item.court || "—"], ["Ngày", dateLabel(item._date)],
            ["Giờ", String(Math.floor(start / 60)).padStart(2, "0") + ":" + String(start % 60).padStart(2, "0") +
                " – " + String(Math.floor(end / 60)).padStart(2, "0") + ":" + String(end % 60).padStart(2, "0")],
            ["Trạng thái", labels[item._status] || "Không xác định"]];
        if (item.bookingCode) values.push(["Mã đơn", item.bookingCode]);
        if (item.bookingStatus) values.push(["Trạng thái đơn", item.bookingStatus]);
        if (item.customerName) values.push(["Khách hàng", item.customerName]);
        if (item.bookingAmount != null) values.push(["Giá trị đơn", money(item.bookingAmount)]);
        detailContent.innerHTML = values.map(pair => "<div><span>" + escapeHtml(pair[0]) + "</span><strong>" + escapeHtml(pair[1]) + "</strong></div>").join("");
        detailModal.classList.add("show");
    }

    venueSelect.addEventListener("change", async () => {
        courtSelect.value = ""; clearData("Đang tải sân con…", "loading");
        if (await loadCourts(venueSelect.value)) await reload();
    });
    [courtSelect, daySelect, priceStatus, calendarStatus, dateInput].forEach(control => control.addEventListener("change", reload));
    addButton.addEventListener("click", () => {
        if (!venueSelect.value || !courtSelect.value) return showToast("Chọn sân chính và một sân con trước khi thêm.", "error");
        openRule(null);
    });
    slotForm.addEventListener("submit", async event => {
        event.preventDefault();
        const id = document.getElementById("slotId").value, existing = rules.find(rule => rule.id === id);
        const data = { courtId: id ? existing?.courtId : courtSelect.value,
            day: document.getElementById("slotDay").value, start: document.getElementById("slotStart").value,
            end: document.getElementById("slotEnd").value, price: Number(document.getElementById("slotPrice").value),
            status: document.getElementById("slotStatus").value };
        if (!venueSelect.value || !data.courtId || (!id && !courtSelect.value)) return showToast("Chọn sân chính và sân con trước khi lưu.", "error");
        if (data.start >= data.end || data.price < 0 || !dayNumbers.has(data.day)) return showToast("Vui lòng kiểm tra ngày, giờ và giá thuê.", "error");
        if (overlaps({ ...data, courtId: data.courtId }, id)) return showToast("Khung giờ bị trùng với lịch đã thiết lập.", "error");
        try {
            const path = "host/courts/" + encodeURIComponent(data.courtId) + "/pricing" + (id ? "/" + encodeURIComponent(id) : "") +
                "?" + query({ venueId: venueSelect.value, courtId: data.courtId, dayOfWeek: dayNumbers.get(data.day) });
            await api.request(path, { method: id ? "PUT" : "POST", auth: true,
                body: { name: data.day + " " + data.start + "-" + data.end, dayOfWeek: dayNumbers.get(data.day),
                    starts: data.start, ends: data.end, price: data.price, priority: existing?.priority || 0,
                    effectiveFrom: existing?.effectiveFrom || null, effectiveTo: existing?.effectiveTo || null,
                    active: data.status === "open" } });
            slotModal.classList.remove("show"); showToast(id ? "Đã cập nhật khung giờ." : "Đã thêm khung giờ."); await reload();
        } catch (error) { showToast(error.message, "error"); }
    });
    tableBody.addEventListener("click", async event => {
        const button = event.target.closest("[data-action]"); if (!button) return;
        const rule = rules.find(item => item.id === button.dataset.id); if (!rule) return;
        if (button.dataset.action === "edit") return openRule(rule);
        if (button.dataset.action === "delete" && !confirm("Bạn có chắc muốn xóa khung giờ này?")) return;
        const path = "host/courts/" + encodeURIComponent(rule.courtId) + "/pricing/" + encodeURIComponent(rule.id) +
            "?" + query({ venueId: venueSelect.value, courtId: rule.courtId, dayOfWeek: dayNumbers.get(rule.day) });
        try {
            if (button.dataset.action === "delete") await api.request(path, { method: "DELETE", auth: true });
            else await api.request(path, { method: "PUT", auth: true, body: { name: rule.name,
                dayOfWeek: dayNumbers.get(rule.day), starts: rule.startTime, ends: rule.endTime, price: rule.price,
                priority: rule.priority || 0, effectiveFrom: rule.effectiveFrom || null,
                effectiveTo: rule.effectiveTo || null, active: !rule.active } });
            showToast(button.dataset.action === "delete" ? "Đã xóa khung giờ." : "Đã cập nhật trạng thái."); await reload();
        } catch (error) { showToast(error.message, "error"); }
    });
    calendarGrid.addEventListener("click", event => {
        const button = event.target.closest("[data-event-key]");
        const item = button && detailByKey.get(button.dataset.eventKey);
        if (item) showDetails(item);
    });
    document.querySelectorAll('[data-close-modal="slotModal"]').forEach(button => button.addEventListener("click", () => slotModal.classList.remove("show")));
    document.querySelectorAll('[data-close-modal="calendarDetailModal"]').forEach(button => button.addEventListener("click", () => detailModal.classList.remove("show")));
    [slotModal, detailModal].forEach(overlay => overlay.addEventListener("click", event => { if (event.target === overlay) overlay.classList.remove("show"); }));

    dateInput.value = today(); clearData("Chọn sân chính để xem khung giờ."); await loadVenues(); setScope();
});
