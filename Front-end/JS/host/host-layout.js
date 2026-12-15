
document.addEventListener("DOMContentLoaded", () => {
    const api = window.sportGoApi;
    window.hostReady = authorizeHost();

    // Remember scroll position per history entry so Back restores the previous Host page.
    const scrollStateProperty = "sportGoHostScrollEntry";
    let scrollEntryId = history.state?.[scrollStateProperty];
    if (!scrollEntryId) {
        scrollEntryId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        try {
            const previousState = history.state && typeof history.state === "object" ? history.state : {};
            history.replaceState({ ...previousState, [scrollStateProperty]: scrollEntryId }, "");
        } catch {
            scrollEntryId = location.pathname + location.search;
        }
    }
    const scrollStorageKey = "sportGoHostScroll:" + scrollEntryId;
    let scrollSaveTimer;

    function saveHostScroll() {
        try {
            sessionStorage.setItem(scrollStorageKey, JSON.stringify({ x: window.scrollX, y: window.scrollY }));
        } catch { }
    }

    window.addEventListener("scroll", () => {
        clearTimeout(scrollSaveTimer);
        scrollSaveTimer = setTimeout(saveHostScroll, 100);
    }, { passive: true });
    window.addEventListener("pagehide", saveHostScroll);
    window.addEventListener("pageshow", event => {
        const navigation = performance.getEntriesByType?.("navigation")?.[0];
        if (!event.persisted && navigation?.type !== "back_forward") return;

        let position;
        try {
            position = JSON.parse(sessionStorage.getItem(scrollStorageKey) || "null");
        } catch { }
        if (!position || !Number.isFinite(position.y)) return;

        let attempts = 0;
        const restore = () => {
            const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
            if (maxY >= position.y || attempts >= 50) {
                window.scrollTo(position.x || 0, Math.min(position.y, maxY));
                try { sessionStorage.removeItem(scrollStorageKey); } catch { }
                return;
            }
            attempts++;
            setTimeout(restore, 100);
        };
        restore();
    });

    async function authorizeHost() {
        const returnTo = encodeURIComponent((location.pathname === "/host" ? "/host/" : location.pathname) + location.search);
        if (!api?.session()) {
            location.replace(`/profile.html?return=${returnTo}`);
            return false;
        }

        try {
            const profile = await api.request("auth/me", { auth: true });
            if (profile?.role !== "host" || profile?.isActive === false) {
                location.replace("../index.html");
                return false;
            }
            window.hostProfile = profile;
            document.querySelectorAll(".profile-info strong, .dropdown-user strong").forEach(el => { el.textContent = profile.fullName || "Chủ sân SportGo"; });
            document.querySelectorAll(".dropdown-user span").forEach(el => { el.textContent = profile.email || api.session()?.user?.email || "Tài khoản chủ sân"; });
            return true;
        } catch {
            api.save(null);
            location.replace(`/profile.html?return=${returnTo}`);
            return false;
        }
    }

    const sidebar = document.getElementById("sidebar");
    const mainArea = document.querySelector(".main-area");
    const sidebarToggle = document.getElementById("sidebarToggle");
    const mobileMenuBtn = document.getElementById("mobileMenuBtn");

    const profileWrapper = document.getElementById("profileWrapper");
    const profileTrigger = document.getElementById("profileTrigger");
    const profileDropdown = document.getElementById("profileDropdown");
    const logoutBtn = document.getElementById("logoutBtn");
    // Tạo vùng thông báo
    let toastContainer = document.querySelector(".toast-container");

    if (!toastContainer) {
        toastContainer = document.createElement("div");
        toastContainer.className = "toast-container";
        document.body.appendChild(toastContainer);
    }

    // Thông báo
    window.showToast = function(message, type = "success") {
        const toast = document.createElement("div");
        toast.className = "toast" + (type === "error" ? " error" : "");
        toast.textContent = message;
        toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.remove();
        }, 3000);
    };

    // Thu gọn Sidebar trên Desktop
    if (sidebarToggle && sidebar && mainArea) {
    sidebarToggle.addEventListener("click", () => {
        sidebar.classList.toggle("collapsed");
        mainArea.classList.toggle("expanded");
    });
}

    // Mở Sidebar trên Mobile
    if (mobileMenuBtn) {
        mobileMenuBtn.addEventListener("click", () => {
            sidebar.classList.toggle("mobile-open");
        });
    }

    // Đóng Sidebar khi nhấn ra ngoài trên Mobile
    document.addEventListener("click", (event) => {
        if (
            window.innerWidth <= 768 &&
            sidebar &&
            !sidebar.contains(event.target) &&
            mobileMenuBtn &&
            !mobileMenuBtn.contains(event.target)
        ) {
            sidebar.classList.remove("mobile-open");
        }
    });

    // Avatar Dropdown
    if (profileTrigger && profileDropdown) {
        profileTrigger.addEventListener("click", (event) => {
            event.stopPropagation();
            profileDropdown.classList.toggle("show");
        });

        // Hỗ trợ rê chuột trên Desktop
        if (window.matchMedia("(hover: hover)").matches) {
            profileWrapper.addEventListener("mouseenter", () => {
                profileDropdown.classList.add("show");
            });

            profileWrapper.addEventListener("mouseleave", () => {
                profileDropdown.classList.remove("show");
            });
        }

        document.addEventListener("click", (event) => {
            if (!profileWrapper.contains(event.target)) {
                profileDropdown.classList.remove("show");
            }
        });
    }

    document.querySelectorAll("[data-profile-action]").forEach(button => {
        button.addEventListener("click", event => {
            event.preventDefault();
            const action = button.dataset.profileAction;
            if (action === "profile") {
                if (window.hostNavigate) window.hostNavigate("/host/profile.html");
                else window.location.href = "/host/profile.html";
            } else if (action === "password") {
                if (window.hostNavigate) window.hostNavigate("/host/change-password.html");
                else window.location.href = "/host/change-password.html";
            }
            else profileDropdown?.classList.remove("show");
        });
    });

    // Thông báo
    const notificationBtn = document.getElementById("notificationBtn");

    if (notificationBtn) {
        notificationBtn.addEventListener("click", () => {
            if (window.hostNavigate) window.hostNavigate("/host/notifications.html");
            else window.location.href = "/host/notifications.html";
        });
    }

    // Đăng xuất
if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
        const confirmed = confirm("Bạn có chắc chắn muốn đăng xuất?");

        if (!confirmed) return;

        const api = window.sportGoApi;

        try {
            // Gọi API đăng xuất nếu đang có phiên đăng nhập
            if (api && api.session()) {
                await api.request("auth/logout", {
                    method: "POST",
                    auth: true
                });
            }
        } catch (error) {
            console.error("Lỗi khi gọi API đăng xuất:", error);
        } finally {
            window.hostNavigationCache?.clear?.();
            // Xóa phiên đăng nhập trên trình duyệt
            if (api) {
                api.save(null);
            } else {
                sessionStorage.removeItem("sportgoAuthSession");
            }

            // Trở về giao diện chính SportGo
            window.location.replace("../index.html");
        }
    });
}
});
