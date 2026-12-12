
document.addEventListener("DOMContentLoaded", () => {
    const api = window.sportGoApi;
    window.hostReady = authorizeHost();

    async function authorizeHost() {
        const returnTo = encodeURIComponent("host/" + location.pathname.split("/").pop() + location.search);
        if (!api?.session()) {
            location.replace(`../profile.html?return=${returnTo}`);
            return false;
        }

        try {
            const profile = await api.request("auth/me", { auth: true });
            if (profile?.role !== "host" || profile?.isActive === false) {
                location.replace("../index.html");
                return false;
            }
            window.hostProfile = profile;
            return true;
        } catch {
            api.save(null);
            location.replace(`../profile.html?return=${returnTo}`);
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

   // Các thao tác tài khoản
document.querySelectorAll("[data-profile-action]").forEach(button => {
    button.addEventListener("click", (event) => {
        event.preventDefault();

        const action = button.dataset.profileAction;

            if (action === "profile") {
                window.location.href = "../profile.html";
                return;
            }

            if (action === "password") {
                window.location.href = "../change-password.html";
                return;
            }

        if (action === "profile") {
            window.location.href = "../profile.html";
        }

        if (action === "password") {
            window.location.href = "../change-password.html";
        }

        // Đóng menu avatar sau khi chọn
        if (profileDropdown) {
            profileDropdown.classList.remove("show");
        }
    });
});

    // Tạo modal tài khoản
    function openAccountModal(title, content) {
        let modal = document.getElementById("accountModal");

        if (!modal) {
            modal = document.createElement("div");
            modal.id = "accountModal";
            modal.className = "modal-overlay";
            document.body.appendChild(modal);
        }

        modal.innerHTML = `
            <div class="modal">
                <div class="modal-header">
                    <h3>${title}</h3>
                    <button class="modal-close" type="button" id="accountModalClose">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>
                ${content}
            </div>
        `;

        modal.classList.add("show");

        document.getElementById("accountModalClose").addEventListener("click", closeAccountModal);

        modal.addEventListener("click", event => {
            if (event.target === modal) closeAccountModal();
        });
    }

    function closeAccountModal() {
        const modal = document.getElementById("accountModal");
        if (modal) modal.classList.remove("show");
    }

    // Thông báo
    const notificationBtn = document.getElementById("notificationBtn");

    if (notificationBtn) {
        notificationBtn.addEventListener("click", () => {
            window.location.href = "notifications.html";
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
