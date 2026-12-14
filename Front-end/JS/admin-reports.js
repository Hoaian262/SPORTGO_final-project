import { api, currency, secured, node, field, action, message, wire } from './live-pages.js';

export function adminReportPanel() {
    const panel = node('section', null, { id: 'revenue', class: 'sg-card sg-portal-section sg-admin-report' });
    const header = node('div', null, { class: 'sg-report-header' });
    header.append(node('h2', 'Báo cáo & đối soát'));
    const filters = node('form', null, { class: 'sg-live-form sg-report-filters' });
    const period = field(filters, 'Kiểu thời gian', 'period', {}, 'select');
    for (const [value, label] of [['custom', 'Khoảng ngày tùy chọn'], ['month', 'Theo tháng'], ['quarter', 'Theo quý']])
        period.append(node('option', label, { value }));
    const from = field(filters, 'Từ ngày', 'from', { type: 'date', required: '' });
    const to = field(filters, 'Đến ngày', 'to', { type: 'date', required: '' });
    const today = new Date();
    const localDate = date => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    to.value = localDate(today);
    const start = new Date(today); start.setDate(start.getDate() - 29); from.value = localDate(start);
    const monthInput = field(filters, 'Tháng', 'month', { type: 'month' });
    monthInput.value = localDate(today).slice(0, 7);
    monthInput.parentElement.hidden = true;
    const quarter = field(filters, 'Quý', 'quarter', {}, 'select');
    const currentYear = today.getFullYear();
    for (let year = currentYear - 4; year <= currentYear + 1; year++)
        for (let q = 1; q <= 4; q++) quarter.append(node('option', `Quý ${q}/${year}`, { value: `${year}-Q${q}` }));
    quarter.value = `${currentYear}-Q${Math.floor(today.getMonth() / 3) + 1}`;
    quarter.parentElement.hidden = true;
    const venue = field(filters, 'Cơ sở sân', 'venueId', {}, 'select');
    venue.append(node('option', 'Tất cả cơ sở', { value: '' }));
    const sport = field(filters, 'Môn thể thao', 'sportId', {}, 'select');
    sport.append(node('option', 'Tất cả môn', { value: '' }));
    const status = field(filters, 'Trạng thái đơn', 'status', {}, 'select');
    for (const [value, label] of [['', 'Tất cả trạng thái'], ['completed', 'Hoàn tất'], ['cancelled', 'Đã hủy'], ['expired', 'Hết hạn']])
        status.append(node('option', label, { value }));
    field(filters, 'Mã voucher', 'voucherCode', { maxlength: 80, placeholder: 'Nhập mã voucher' });
    filters.append(action('Xem báo cáo'));
    const updatePeriodFields = () => {
        monthInput.parentElement.hidden = period.value !== 'month';
        quarter.parentElement.hidden = period.value !== 'quarter';
    };
    const setMonthRange = () => {
        const [year, month] = monthInput.value.split('-').map(Number);
        if (!year || !month) return;
        from.value = `${year}-${String(month).padStart(2, '0')}-01`;
        to.value = localDate(new Date(year, month, 0));
    };
    const setQuarterRange = () => {
        const match = /^(\d{4})-Q([1-4])$/.exec(quarter.value);
        if (!match) return;
        const year = Number(match[1]);
        const firstMonth = (Number(match[2]) - 1) * 3;
        from.value = localDate(new Date(year, firstMonth, 1));
        to.value = localDate(new Date(year, firstMonth + 3, 0));
    };
    period.addEventListener('change', () => {
        updatePeriodFields();
        if (period.value === 'month') setMonthRange();
        if (period.value === 'quarter') setQuarterRange();
    });
    monthInput.addEventListener('change', setMonthRange);
    quarter.addEventListener('change', setQuarterRange);

    const messageBox = node('div', null, { class: 'sg-report-message', 'aria-live': 'polite' });
    const result = node('div', null, { class: 'sg-report-result' });
    const exports = node('details', null, { class: 'sg-report-export' });
    const exportOptions = node('div', null, { class: 'sg-report-export-options' });
    exports.append(node('summary', 'Xuất dữ liệu', { class: 'sg-report-export-trigger' }), exportOptions);
    const csv = action('Xuất CSV', 'button');
    const excel = action('Xuất Excel', 'button');
    const pdf = action('Xuất PDF', 'button');
    csv.disabled = excel.disabled = pdf.disabled = true;
    exportOptions.append(csv, excel, pdf);
    header.append(exports);
    panel.append(header, filters, messageBox, result);

    csv.addEventListener('click', () => { downloadCsv(result, 'sportgo-bao-cao.csv'); exports.open = false; });
    excel.addEventListener('click', () => { downloadExcel(result, 'sportgo-bao-cao.xls'); exports.open = false; });
    pdf.addEventListener('click', () => { printReport(result); exports.open = false; });
    wire(filters, messageBox, async values => {
        if (values.get('to') < values.get('from')) throw new Error('Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.');
        const params = new URLSearchParams({ from: values.get('from'), to: values.get('to') });
        for (const key of ['venueId', 'sportId', 'status', 'voucherCode']) {
            const value = String(values.get(key) || '').trim();
            if (value) params.set(key, value);
        }
        messageBox.textContent = 'Đang tổng hợp báo cáo…';
        const data = await api.request('admin/reports?' + params, secured);
        venue.replaceChildren(node('option', 'Tất cả cơ sở', { value: '' }));
        for (const item of data.venuesFilter || []) venue.append(node('option', item.name, { value: item.id }));
        sport.replaceChildren(node('option', 'Tất cả môn', { value: '' }));
        for (const item of data.sportsFilter || []) sport.append(node('option', item.name, { value: item.id }));
        venue.value = values.get('venueId'); sport.value = values.get('sportId'); status.value = values.get('status');
        renderReport(result, data);
        csv.disabled = excel.disabled = pdf.disabled = false;
        messageBox.textContent = `Báo cáo từ ${data.from} đến ${data.to}`;
    });
    return panel;
}

function renderReport(root, data) {
    root.replaceChildren();
    const summary = data.summary || {};
    const cards = node('dl', null, { class: 'sg-kpis sg-report-kpis' });
    const metrics = [
        ['Tổng giá trị đặt sân', currency.format(summary.gross || 0)],
        ['Giảm giá voucher', currency.format(summary.discounts || 0)],
        ['Tiền đã hoàn', currency.format(summary.refunded || 0)],
        ['Doanh thu thực nhận', currency.format(summary.net || 0)],
        ['Tỷ lệ hủy / hết hạn', `${Number(summary.cancelled_rate || 0).toFixed(1)}%`],
        ['Đơn hủy / hết hạn', `${summary.cancelled || 0} / ${summary.expired || 0}`]
    ];
    for (const [label, value] of metrics) {
        const card = node('div', null, { class: 'sg-card sg-report-kpi' });
        card.append(node('dt', label), node('dd', value)); cards.append(card);
    }
    root.append(cards);
    appendTable(root, 'Đối soát tổng hợp', ['Chỉ số', 'Giá trị'], [['Kỳ báo cáo', `${data.from} – ${data.to}`], ...metrics]);
    appendTable(root, 'Top cơ sở theo doanh thu thực nhận', ['Cơ sở sân', 'Đơn', 'Doanh thu', 'Tỷ lệ lấp đầy'],
        (data.venues || []).map(item => [item.venue, item.bookings, currency.format(item.revenue || 0), `${Number(item.fill_rate || 0).toFixed(1)}%`]));
    appendTable(root, 'Cơ sở có tỷ lệ lấp đầy cao', ['Cơ sở sân', 'Đơn', 'Doanh thu', 'Tỷ lệ lấp đầy'],
        (data.fillRates || []).map(item => [item.venue, item.bookings, currency.format(item.revenue || 0), `${Number(item.fill_rate || 0).toFixed(1)}%`]));
    appendTable(root, 'Khung giờ được đặt nhiều nhất', ['Khung giờ bắt đầu', 'Số đơn'],
        (data.peakHours || []).map(item => [`${String(item.hour).padStart(2, '0')}:00`, item.bookings]));
    appendTable(root, 'Hiệu quả sử dụng voucher', ['Mã voucher', 'Lượt dùng', 'Tiền giảm', 'Doanh thu thực nhận'],
        (data.vouchers || []).map(item => [item.code, item.bookings, currency.format(item.discount_amount || 0), currency.format(item.net_revenue || 0)]));
    if (!Number(summary.bookings)) root.prepend(message('Không có đơn phù hợp với bộ lọc đã chọn.'));
}

function appendTable(root, title, columns, rows) {
    const wrap = node('div', null, { class: 'sg-report-table-block' });
    const table = node('table', null, { class: 'sg-table' });
    table.createCaption().textContent = title;
    const head = table.createTHead().insertRow();
    for (const label of columns) head.append(node('th', label, { scope: 'col' }));
    const body = table.createTBody();
    for (const values of rows) {
        const row = body.insertRow();
        for (const value of values) row.append(node('td', value ?? '—'));
    }
    if (!rows.length) { const row = body.insertRow(); const cell = row.insertCell(); cell.colSpan = columns.length; cell.textContent = 'Không có dữ liệu'; }
    wrap.append(table); root.append(wrap);
}

function downloadCsv(root, filename) {
    const rows = [...root.querySelectorAll('table')].flatMap(table => {
        const title = table.caption?.textContent || '';
        const body = [...table.rows].map(row => [...row.cells].map(cell => cell.innerText.trim()));
        return [[title], ...body, ['']];
    });
    const quote = value => `"${String(value).replaceAll('"', '""')}"`;
    download('\ufeff' + rows.map(row => row.map(quote).join(',')).join('\r\n'), filename, 'text/csv;charset=utf-8');
}

function downloadExcel(root, filename) {
    const tables = [...root.querySelectorAll('table')].map(table => table.outerHTML).join('<br>');
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>${tables}</body></html>`;
    download('\ufeff' + html, filename, 'application/vnd.ms-excel;charset=utf-8');
}

function printReport(root) {
    const printWindow = window.open('', '_blank', 'width=1100,height=800');
    if (!printWindow) return;
    const styles = `body{font:14px Arial,sans-serif;color:#17231f;padding:24px}h1{font-size:22px}table{border-collapse:collapse;width:100%;margin:18px 0;page-break-inside:avoid}caption{text-align:left;font-weight:bold;padding:8px 0}th,td{border:1px solid #ccd5d1;padding:8px;text-align:left}th{background:#edf3ef}.sg-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.sg-report-kpi{border:1px solid #ccd5d1;padding:10px}.sg-report-kpi dt{font-size:12px}.sg-report-kpi dd{font-weight:bold;margin:6px 0}`;
    printWindow.document.write(`<!doctype html><html><head><title>Báo cáo SportGo</title><style>${styles}</style></head><body><h1>Báo cáo & đối soát SportGo</h1>${root.innerHTML}</body></html>`);
    printWindow.document.close();
    printWindow.addEventListener('load', () => { printWindow.focus(); printWindow.print(); }, { once: true });
}

function download(content, filename, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url; link.download = filename; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
