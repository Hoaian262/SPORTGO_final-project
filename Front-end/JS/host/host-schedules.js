const initHostSchedules = async () => {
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
    const courtScheduleModal = document.getElementById("courtScheduleModal");
    const courtScheduleForm = document.getElementById("courtScheduleForm");

    const days = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
    const dayNumbers = new Map(days.map((day, index) => [day, index]));
    dayNumbers.set("Mọi ngày", null);
    const labels = { available: "Còn trống", booked: "Đã đặt", held: "Đang giữ chỗ", blocked: "Bị khóa", not_open: "Chưa mở bán" };
    const shortLabels = { available: "Trống", booked: "Đã đặt", held: "Đang giữ", blocked: "Bị khóa", not_open: "Chưa mở" };
    const escapeHtml = value => String(value == null ? "" : value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const money = value => Number(value || 0).toLocaleString("vi-VN") + "đ";
    const dayLabel = value => value == null ? "Mọi ngày" : Number.isInteger(value) && value >= 0 && value <= 6 ? days[value] : "Không xác định (" + value + ")";

    let venues = [], courts = [], rules = [], events = [], schedules = [], presetCourtId = null;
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
        if (!courts.length) { clearData("Dữ liệu sân chính này hiện chưa có bản ghi sân con."); return; }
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
        } else tableState(results[0].reason.message || "Không tải được khung giờ.", "error");
        if (results[2].status === "fulfilled") schedules = results[2].value;
        else schedules = [];
        if (results[0].status === "fulfilled" && (results[2].status === "fulfilled" || rules.length)) renderRules();
        else if (results[0].status === "fulfilled") tableState(results[2].reason.message || "Không tải được lịch hoạt động để hiển thị sân này.", "error");
        if (results[1].status === "fulfilled" && results[2].status === "fulfilled") {
            events = results[1].value;
            renderCalendar(paths.start, f);
        } else {
            const error = results[1].status === "rejected" ? results[1].reason : results[2].reason;
            calendarState(error.message || "Không tải được lịch sân.", "error");
        }
    }
    function renderRules() {
        const grouped = new Map();
        const activeFilter = filters().priceStatus;
        const fallbackRules = schedules.filter(item => !item.hasPricingRules &&
            (!activeFilter || (activeFilter === "open" ? item.active : !item.active))).map(item => ({
            ...item, id: null, source: "schedule", day: dayLabel(item.dayOfWeek),
            startTime: String(item.openTime || "").slice(0, 5), endTime: String(item.closeTime || "").slice(0, 5),
            price: Number(item.basePrice || 0), active: item.active
        }));
        const displayRules = rules.concat(fallbackRules);
        displayRules.forEach(rule => {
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
                const hasSchedule = schedules.some(item => item.courtId === court.id);
                const message = hasSchedule ? "Chưa có khung giá phù hợp với bộ lọc." : "Sân con chưa được thiết lập lịch hoạt động.";
                const action = hasSchedule ? "" : '<button type="button" class="btn btn-outline schedule-setup-button" data-action="setup-schedule" data-court-id="' + escapeHtml(court.id) + '">Thiết lập lịch hoạt động</button>';
                rows.push('<tr><td colspan="' + columns + '"><div class="schedule-state">' + message + action + '</div></td></tr>');
            }
            courtRules.forEach(rule => {
                if (rule.source === "schedule") {
                    rows.push("<tr><td>" + escapeHtml(rule.day) + "<small class=\"schedule-source-label\">Lịch mở cửa</small></td>" +
                        (showCourt ? "<td>" + escapeHtml(rule.court || court.name) + "</td>" : "") +
                        "<td>" + escapeHtml(rule.startTime || "—") + "</td><td>" + escapeHtml(rule.endTime || "—") +
                        "</td><td><strong>" + money(rule.price) + "</strong><small class=\"schedule-source-label\">Giá cơ sở</small></td>" +
                        '<td><span class="schedule-rule-status ' + (rule.active ? "open" : "closed") +">" +
                        (rule.active ? "Đang mở" : "Tạm đóng") +
                        '</span></td><td><button class="icon-action" data-action="create-rule" data-court-id="' +
                        escapeHtml(rule.courtId) + '" data-day-of-week="' + escapeHtml(rule.dayOfWeek) + '" title="Thiết lập giá riêng"><i class="fa-solid fa-sliders"></i></button></td></tr>');
                    return;
                }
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
        document.getElementById("scheduleCount").textContent = rules.length + " quy tắc giá" + (fallbackRules.length ? " · " + fallbackRules.length + " lịch sân chưa có giá riêng" : "");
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
                const label = document.createElement("span"); label.style.gridColumn = String(hour + 1);
                label.textContent = String(hour).padStart(2, "0") + ":00"; rulerTrack.append(label);
            }
            ruler.append(rulerTrack); scroll.append(ruler);
            let rowCount = 0;
            for (let offset = 0; offset < 7; offset++) {
                const date = addDays(weekStart, offset), weekday = new Date(date + "T00:00:00+07:00").getUTCDay();
                if (f.dayOfWeek !== "" && Number(f.dayOfWeek) !== weekday) continue;
                rowCount++;
                const daySchedule = schedules.find(item => item.courtId === court.id && item.dayOfWeek === weekday);
                const schedule = daySchedule?.active ? daySchedule : null;
                const dayEvents = events.filter(item => item.courtId === court.id && eventDate(item.startAt) === date)
                    .map(item => ({ ...item, startMinute: eventMinute(item.startAt), endMinute: eventMinute(item.endAt) }))
                    .sort((a, b) => a.startMinute - b.startMinute);
                const row = document.createElement("div"); row.className = "schedule-timeline-row";
                const day = document.createElement("div"); day.className = "schedule-timeline-day";
                day.innerHTML = "<strong>" + escapeHtml(dateLabel(date)) + "</strong><span>" + date + "</span>"; row.append(day);
                const track = document.createElement("div"); track.className = "schedule-timeline-track";
                for (let hour = 0; hour < 24; hour++) {
                    const startMin = hour * 60, endMin = startMin + 60;
                    const hourEvents = dayEvents.filter(item => item.startMinute < endMin && item.endMinute > startMin);
                    const priority = { booked: 5, held: 4, blocked: 3, available: 2 };
                    const hourEvent = hourEvents.slice().sort((a, b) => (priority[b.status] || 0) - (priority[a.status] || 0))[0];
                    const status = hourEvent ? hourEvent.status : "not_open";
                    if (!f.calendarStatus || f.calendarStatus === status) {
                        const block = document.createElement("button"); block.type = "button";
                        block.className = "schedule-timeline-block " + status;
                        block.style.gridColumn = String(hour + 1);
                        block.textContent = hourEvent
                            ? (shortLabels[status] || status) + (hourEvents.length > 1 ? " (" + hourEvents.length + ")" : "")
                            : !daySchedule ? "Chưa có lịch" : !daySchedule.active ? "Tạm đóng" : "Chưa mở bán";
                        const withinOpening = schedule && startMin >= minuteOf(schedule.openTime) && startMin < minuteOf(schedule.closeTime);
                        const notOpenReason = status !== "not_open" ? "" : !daySchedule ? " · chưa thiết lập lịch hoạt động"
                            : !daySchedule.active ? " · lịch ngày này đang tạm đóng"
                            : withinOpening ? " · chưa tạo khung bán" : " · ngoài giờ hoạt động";
                        block.title = (labels[status] || status) + notOpenReason + " · " + date + " · " +
                            String(hour).padStart(2, "0") + ":00–" + String(hour + 1).padStart(2, "0") + ":00";
                        const key = court.id + "|" + date + "|" + hour;
                        detailByKey.set(key, { _date: date, _court: court, _status: status, _schedule: daySchedule,
                            _hourStart: startMin, _hourEnd: endMin, _events: hourEvents });
                        block.dataset.eventKey = key; track.append(block);
                    }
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
        presetCourtId = rule?.courtId || null;
        document.getElementById("slotId").value = rule?.id || "";
        document.getElementById("slotModalTitle").textContent = rule?.id ? "Chỉnh sửa khung giờ" : "Thêm khung giờ";
        if (rule) {
            document.getElementById("slotDay").value = rule.day;
            document.getElementById("slotStart").value = rule.startTime;
            document.getElementById("slotEnd").value = rule.endTime;
            document.getElementById("slotPrice").value = rule.price;
            document.getElementById("slotStatus").value = rule.active ? "open" : "closed";
        }
        slotModal.classList.add("show");
    }
    function openCourtSchedule(courtId, dayOfWeek) {
        const court = courts.find(item => item.id === courtId);
        if (!venueSelect.value || !court) return showToast("Không tìm thấy sân con để thiết lập lịch.", "error");
        courtScheduleForm.reset();
        document.getElementById("courtScheduleCourtId").value = court.id;
        document.getElementById("courtScheduleTitle").textContent = "Lịch hoạt động · " + court.name;
        document.getElementById("courtScheduleDay").value = dayOfWeek == null ? "" : (days[dayOfWeek] || "");
        document.getElementById("courtScheduleDuration").value = "60";
        document.getElementById("courtScheduleActive").checked = true;
        courtScheduleModal.classList.add("show");
    }
    function overlaps(candidate, ignoreId) {
        return rules.some(rule => {
            if (rule.id === ignoreId || rule.courtId !== candidate.courtId) return false;
            const sameDay = rule.day === "Mọi ngày" || candidate.day === "Mọi ngày" || rule.day === candidate.day;
            return sameDay && rule.startTime < candidate.end && candidate.start < rule.endTime;
        });
    }
    function showDetails(item) {
        const start = item._hourStart, end = item._hourEnd;
        const values = [["Sân chính", venues.find(v => v.id === venueSelect.value)?.name || "—"],
            ["Sân con", item._court?.name || "—"], ["Ngày", dateLabel(item._date)],
            ["Giờ", String(Math.floor(start / 60)).padStart(2, "0") + ":00 – " + String(Math.floor(end / 60)).padStart(2, "0") + ":00"],
            ["Trạng thái", labels[item._status] || "Không xác định"]];
        let html = values.map(pair => "<div><span>" + escapeHtml(pair[0]) + "</span><strong>" + escapeHtml(pair[1]) + "</strong></div>").join("");
        const hourEvents = item._events || [];
        if (!hourEvents.length && item._status === "not_open") {
            const explanation = !item._schedule ? "Sân con chưa được thiết lập lịch hoạt động cho ngày này."
                : !item._schedule.active ? "Lịch hoạt động ngày này đang tạm đóng."
                : "Trong ô một giờ này chưa có khung bán.";
            html += '<p class="schedule-no-booking">' + escapeHtml(explanation) + "</p>";
        }
        for (const booking of hourEvents) {
            const actualStart = eventMinute(booking.startAt), actualEnd = eventMinute(booking.endAt);
            html += '<section class="schedule-booking-detail"><strong>' + escapeHtml(labels[booking.status] || booking.status) +
                " · " + String(Math.floor(actualStart / 60)).padStart(2, "0") + ":" + String(actualStart % 60).padStart(2, "0") +
                "–" + String(Math.floor(actualEnd / 60)).padStart(2, "0") + ":" + String(actualEnd % 60).padStart(2, "0") + "</strong>";
            if (booking.bookingCode) html += '<span>Mã đơn: #' + escapeHtml(booking.bookingCode) + "</span>";
            if (booking.bookingStatus) html += '<div class="schedule-booking-status"><span>Trạng thái đơn:</span>' +
                window.hostBookingStatus.badge(booking.bookingStatus) + "</div>";
            if (booking.customerName) html += '<span>Khách hàng: ' + escapeHtml(booking.customerName) + "</span>";
            if (booking.bookingAmount != null) html += '<span>Giá trị đơn: ' + escapeHtml(money(booking.bookingAmount)) + "</span>";
            if (booking.bookingId) html += '<a class="schedule-booking-link" href="/host/bookings.html?booking=' +
                encodeURIComponent(booking.bookingId) + '">Mở đơn đặt và khách hàng</a>';
            html += "</section>";
        }
        detailContent.innerHTML = html;
        detailModal.classList.add("show");
    }

    venueSelect.addEventListener("change", async () => {
        courtSelect.value = ""; clearData("Đang tải sân con…", "loading");
        if (await loadCourts(venueSelect.value)) await reload();
    });
    [courtSelect, daySelect, priceStatus, calendarStatus, dateInput].forEach(control => control.addEventListener("change", reload));
    tableBody.addEventListener("click", event => {
        const button = event.target.closest('[data-action="setup-schedule"]');
        if (!button) return;
        openCourtSchedule(button.dataset.courtId, daySelect.value === "" ? null : Number(daySelect.value));
    });
    courtScheduleForm.addEventListener("submit", async event => {
        event.preventDefault();
        const courtId = document.getElementById("courtScheduleCourtId").value;
        const day = dayNumbers.get(document.getElementById("courtScheduleDay").value);
        const opens = document.getElementById("courtScheduleOpen").value;
        const closes = document.getElementById("courtScheduleClose").value;
        const slotDuration = Number(document.getElementById("courtScheduleDuration").value);
        const active = document.getElementById("courtScheduleActive").checked;
        if (!venueSelect.value || !courtId || !Number.isInteger(day) || !opens || !closes || opens >= closes) {
            return showToast("Kiểm tra sân, ngày và khoảng giờ hoạt động.", "error");
        }
        try {
            await api.request("host/courts/" + encodeURIComponent(courtId) + "/schedules/" + day +
                "?" + query({ venueId: venueSelect.value, courtId, dayOfWeek: day }), {
                    method: "PUT", auth: true, body: { opens, closes, slotDuration, active }
                });
            courtScheduleModal.classList.remove("show");
            showToast("Đã lưu lịch hoạt động cho sân con.", "success");
            await reload();
        } catch (error) {
            showToast(error.message || "Không lưu được lịch hoạt động.", "error");
        }
    });
    addButton.addEventListener("click", () => {
        if (!venueSelect.value || !courtSelect.value) return showToast("Chọn sân chính và một sân con trước khi thêm.", "error");
        openRule(null);
    });
    slotForm.addEventListener("submit", async event => {
        event.preventDefault();
        const id = document.getElementById("slotId").value, existing = rules.find(rule => rule.id === id);
        const data = { courtId: id ? existing?.courtId : (presetCourtId || courtSelect.value),
            day: document.getElementById("slotDay").value, start: document.getElementById("slotStart").value,
            end: document.getElementById("slotEnd").value, price: Number(document.getElementById("slotPrice").value),
            status: document.getElementById("slotStatus").value };
        if (!venueSelect.value || !data.courtId || (!id && !courtSelect.value && !presetCourtId)) return showToast("Chọn sân chính và sân con trước khi lưu.", "error");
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
            slotModal.classList.remove("show"); presetCourtId = null;
            showToast(id ? "Đã cập nhật khung giờ." : "Đã thêm khung giờ."); await reload();
        } catch (error) { showToast(error.message, "error"); }
    });
    tableBody.addEventListener("click", async event => {
        const button = event.target.closest("[data-action]"); if (!button) return;
        if (button.dataset.action === "create-rule") {
            const schedule = schedules.find(item => item.courtId === button.dataset.courtId &&
                item.dayOfWeek === Number(button.dataset.dayOfWeek));
            if (schedule) openRule({ courtId: schedule.courtId, day: dayLabel(schedule.dayOfWeek),
                startTime: String(schedule.openTime).slice(0, 5), endTime: String(schedule.closeTime).slice(0, 5),
                price: Number(schedule.basePrice || 0), active: schedule.active });
            return;
        }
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
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initHostSchedules, { once: true });
window.addEventListener('host:page-load', event => { if (event.detail?.script === 'host-schedules.js') initHostSchedules(); });
