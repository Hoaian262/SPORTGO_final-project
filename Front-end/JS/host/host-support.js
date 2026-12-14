document.addEventListener('DOMContentLoaded', () => {
    const sidebarTrigger = document.querySelector('.sidebar-footer');
    let trigger = sidebarTrigger;

    if (!trigger) {
        trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'host-support-floating';
        trigger.innerHTML = '<i class="fa-solid fa-headset" aria-hidden="true"></i><span>Cần hỗ trợ?</span>';
        document.body.append(trigger);
    }

    trigger.setAttribute('role', 'button');
    trigger.setAttribute('tabindex', '0');
    trigger.setAttribute('aria-label', 'Mở thông tin liên hệ SportGo');
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');

    const overlay = document.createElement('div');
    overlay.className = 'support-contact-overlay';
    overlay.hidden = true;
    overlay.innerHTML = `
        <section class="support-contact-dialog" role="dialog" aria-modal="true" aria-labelledby="supportContactTitle">
            <button class="support-contact-close" type="button" aria-label="Đóng cửa sổ liên hệ"><i class="fa-solid fa-xmark"></i></button>
            <div class="support-contact-heading"><span class="support-contact-mark"><i class="fa-solid fa-headset"></i></span><div><p>SPORTGO SUPPORT</p><h2 id="supportContactTitle">Liên hệ SportGo</h2></div></div>
            <p class="support-contact-intro">Đội ngũ SportGo sẵn sàng hỗ trợ bạn.</p>
            <a class="support-contact-item" href="mailto:support@sportgo.vn"><span class="support-contact-icon"><i class="fa-regular fa-envelope"></i></span><span><small>Email</small><strong>support@sportgo.vn</strong></span><i class="fa-solid fa-arrow-up-right-from-square support-contact-arrow"></i></a>
            <a class="support-contact-item" href="tel:0123456789"><span class="support-contact-icon"><i class="fa-solid fa-phone"></i></span><span><small>Số điện thoại</small><strong>0123 456 789</strong></span><i class="fa-solid fa-arrow-up-right-from-square support-contact-arrow"></i></a>
            <div class="support-social-section"><h3><i class="fa-solid fa-share-nodes"></i> Mạng xã hội</h3><div class="support-social-list"><span><i class="fa-brands fa-facebook-f"></i> Facebook</span><span><i class="fa-brands fa-youtube"></i> YouTube</span><span><i class="fa-brands fa-instagram"></i> Instagram</span><span><i class="fa-brands fa-tiktok"></i> TikTok</span></div><p>Đường dẫn tài khoản mạng xã hội sẽ được cập nhật.</p></div>
        </section>`;
    document.body.append(overlay);

    const closeButton = overlay.querySelector('.support-contact-close');
    const close = () => {
        overlay.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
        trigger.focus();
    };
    const open = () => {
        overlay.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        closeButton.focus();
    };

    trigger.addEventListener('click', open);
    if (sidebarTrigger) {
        trigger.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                open();
            }
        });
    }
    closeButton.addEventListener('click', close);
    overlay.addEventListener('click', event => {
        if (event.target === overlay) close();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !overlay.hidden) close();
    });
});
