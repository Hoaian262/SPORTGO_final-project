const form = document.querySelector('#issue-form');
const status = document.querySelector('#issue-status');

form?.addEventListener('submit', event => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    const values = new FormData(form);
    const subject = `[SportGo] Báo cáo sự cố: ${values.get('category')}`;
    const body = [
        `Họ và tên: ${values.get('name')}`,
        `Email liên hệ: ${values.get('email')}`,
        `Loại sự cố: ${values.get('category')}`,
        `Mã booking: ${values.get('bookingCode') || 'Không có'}`,
        '',
        'Mô tả:',
        values.get('details')
    ].join('\n');
    const mailto = `mailto:support@sportgo.vn?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    const link = document.createElement('a');
    link.className = 'help-mail-link';
    link.href = mailto;
    link.textContent = 'Bấm vào đây để mở email báo cáo';
    status.replaceChildren(document.createTextNode('Thông tin đã được chuẩn bị. '), link,
        document.createTextNode('. Nội dung chỉ được gửi khi bạn bấm Gửi trong ứng dụng email.'));
});
