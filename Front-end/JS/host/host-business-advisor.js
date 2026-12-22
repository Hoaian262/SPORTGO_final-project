const initHostBusinessAdvisor = async () => {
    const section = document.getElementById('businessAdvisor');
    if (!section || !window.hostReady || !(await window.hostReady)) return;
    const api = window.sportGoApi;
    const status = document.getElementById('advisorStatus');
    const content = document.getElementById('advisorContent');
    const days = document.getElementById('advisorDays');
    const refresh = document.getElementById('advisorRefresh');
    const money = value => Number(value).toLocaleString('vi-VN') + ' đ';
    const percent = value => value == null ? 'Chưa có dữ liệu' : Number(value).toLocaleString('vi-VN') + '%';
    const date = value => value.split('-').reverse().join('/');
    const node = (tag, className, text) => {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text !== undefined) element.textContent = text;
        return element;
    };
    function metric(label, value, note, direction) {
        const card = node('div', 'advisor-metric');
        card.append(node('p', 'advisor-metric-label', label), node('strong', 'advisor-metric-value', value),
            node('p', 'advisor-metric-note ' + (direction || ''), note));
        return card;
    }
    function render(data) {
        const m = data.metrics;
        document.getElementById('advisorHost').textContent = data.hostName || 'Dữ liệu riêng của chủ sân';
        document.getElementById('advisorPeriod').textContent = `${date(data.period.start)} – ${date(data.period.end)} · So với ${data.days} ngày trước đó · Giờ Việt Nam`;
        const change = data.collectedChangePercent;
        const collectedNote = change == null ? 'Kỳ trước chưa có thanh toán thành công' : `${change > 0 ? '+' : ''}${percent(change)} so với kỳ trước`;
        document.getElementById('advisorMetrics').replaceChildren(
            metric('TIỀN THANH TOÁN THÀNH CÔNG', money(m.collectedAmount), collectedNote, change == null ? '' : change >= 0 ? 'up' : 'down'),
            metric('ĐƠN MỚI TRONG KỲ', String(m.bookings), `${m.previousBookings} đơn trong kỳ trước`),
            metric('TỶ LỆ ĐƠN ĐÃ HỦY', percent(data.cancelledPercent), `${m.cancelledBookings}/${m.bookings} đơn được tạo trong kỳ`),
            metric('KHUNG GIỜ ĐÃ ĐẶT', percent(data.bookedSlotPercent), `${m.bookedSlots}/${m.availableSlots} khung giờ mở bán`)
        );
        const recommendations = document.getElementById('advisorRecommendations');
        recommendations.replaceChildren(...data.advice.map((item, index) => {
            const card = node('article', 'advisor-recommendation ' + (item.priority === 'attention' ? 'attention' : ''));
            const body = node('div');
            body.append(node('h4', '', item.title), node('p', 'advisor-proof', item.evidence), node('p', 'advisor-action', item.action));
            const link = node('a', '', 'Xem dữ liệu liên quan →');
            link.href = ['venues.html', 'bookings.html', 'schedules.html'].includes(item.link) ? item.link : 'index.html';
            body.append(link);
            card.append(node('span', 'advisor-number', String(index + 1).padStart(2, '0')), body);
            return card;
        }));
        const bands = document.getElementById('advisorBands');
        bands.replaceChildren(node('h4', '', 'Khung giờ có trạng thái đã đặt'));
        if (!data.bands.length) bands.append(node('p', '', 'Chưa có khung giờ mở bán trong kỳ. Chưa thể đánh giá mức độ đặt sân.'));
        for (const band of data.bands) {
            const row = node('div', 'advisor-band');
            const line = node('div', 'advisor-band-line');
            line.append(node('span', '', band.name), node('strong', '', `${band.booked}/${band.total}`));
            const track = node('div', 'advisor-track');
            const fill = node('div', 'advisor-fill');
            fill.style.width = Math.max(0, Math.min(100, band.total ? band.booked / band.total * 100 : 0)) + '%';
            track.append(fill);row.append(line, track);bands.append(row);
        }
        const venues = document.getElementById('advisorVenues');
        venues.replaceChildren(node('h4', '', 'Địa điểm dẫn đầu về thanh toán'));
        if (!data.venues.length) venues.append(node('p', '', 'Chưa có thanh toán thành công trong kỳ.'));
        data.venues.forEach(venue => {
            const row = node('div', 'advisor-venue');
            row.append(node('strong', '', venue.name), node('span', '', `${money(venue.collectedAmount)} · ${venue.payments} giao dịch`));venues.append(row);
        });
        const time = new Date(data.generatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
        status.textContent = `Đã cập nhật lúc ${time} · Không có dữ liệu cá nhân khách hàng trong phân tích.`;
    }
    async function load() {
        content.hidden = true;
        document.getElementById('advisorHost').textContent = 'Dữ liệu riêng của chủ sân';
        document.getElementById('advisorPeriod').textContent = 'Đang tổng hợp các ngày đã kết thúc…';
        status.textContent = 'Đang đọc dữ liệu kinh doanh thực tế…';
        section.setAttribute('aria-busy', 'true');days.disabled = true;refresh.disabled = true;
        try {
            const data = await api.request('host/business-insights?days=' + encodeURIComponent(days.value), { auth: true });
            const metrics = data?.metrics || {};
            const hasData = Number(metrics.bookings || 0) > 0 || Number(metrics.collectedAmount || 0) > 0 || Number(metrics.availableSlots || 0) > 0 || (data?.bands?.length || 0) > 0 || (data?.venues?.length || 0) > 0;
            if (!hasData) {
                status.textContent = 'Chưa đủ dữ liệu để phân tích';
                content.hidden = true;
                return;
            }
            render(data);content.hidden = false;
        } catch (error) {
            status.textContent = error.status === 401 || error.status === 403 ? 'Phiên đăng nhập không còn quyền xem dữ liệu chủ sân. Vui lòng đăng nhập lại.' : 'Chưa đủ dữ liệu để phân tích';
        } finally {
            section.setAttribute('aria-busy', 'false');days.disabled = false;refresh.disabled = false;
        }
    }
    days.addEventListener('change', load);refresh.addEventListener('click', load);
    await load();
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initHostBusinessAdvisor, { once: true });
window.addEventListener('host:page-load', event => { if (event.detail?.script === 'host-business-advisor.js') initHostBusinessAdvisor(); });
