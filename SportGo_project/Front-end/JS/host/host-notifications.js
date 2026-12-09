document.addEventListener("DOMContentLoaded", async () => {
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
            article.innerHTML = `<div class="notification-icon"><i class="fa-solid fa-bell"></i></div><div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.message)}</p><small>${date}</small></div>`;
            return article;
        }));
    } catch (error) {
        list.innerHTML = `<div class="empty-state"><p>${escapeHtml(error.message)}</p></div>`;
    }

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        }[character]));
    }
});
