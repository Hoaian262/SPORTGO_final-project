const initHostNotifications = async () => {
    if (window.hostReady && !(await window.hostReady)) return;
    const list = document.getElementById("notificationList");
    const api = window.sportGoApi;
    if (!list) return;

    try {
        const notifications = await api.request("host/notifications", { auth: true });
        if (!notifications.length) {
            list.innerHTML = '<div class="empty-state"><i class="fa-regular fa-bell-slash"></i><p>Chưa có thông báo.</p></div>';
            return;
        }
        list.replaceChildren(...notifications.map(item => {
            const article = document.createElement("article");
            article.className = "notification-item";
            const date = item.createdAt ? new Date(item.createdAt).toLocaleString("vi-VN") : "";
                      const bookingLink = item.type === "booking"
                ? `/host/bookings.html?booking=${encodeURIComponent(item.id)}`
                : "";
            if (bookingLink) {
                article.classList.add("notification-item-link");
                article.tabIndex = 0;
                article.setAttribute("role", "link");
                article.addEventListener("click", () => {
                    if (window.hostNavigate) window.hostNavigate(bookingLink);
                    else window.location.assign(bookingLink);
                });
                article.addEventListener("keydown", event => {
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        if (window.hostNavigate) window.hostNavigate(bookingLink);
                        else window.location.assign(bookingLink);
                    }
                });
            }
            article.innerHTML = `<div class="notification-icon"><i class="fa-solid fa-bell"></i></div><div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.message)}</p><small>${date}</small></div>`;
            return article;
        }));
    } catch (error) {
        console.error("Host notifications could not be loaded", error);
        list.innerHTML = '<div class="empty-state"><i class="fa-solid fa-triangle-exclamation"></i><p>Không tải được thông báo. Vui lòng tải lại trang.</p></div>';
    }

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        }[character]));
    }
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initHostNotifications, { once: true });
window.addEventListener('host:page-load', event => { if (event.detail?.script === 'host-notifications.js') initHostNotifications(); });
