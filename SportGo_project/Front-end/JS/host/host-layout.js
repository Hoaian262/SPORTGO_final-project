
document.addEventListener("DOMContentLoaded", () => {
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
    if (sidebarToggle) {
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
                openAccountModal("Thông tin cá nhân", `
                    <div class="form-grid">
                        <div class="form-group">
                            <label>Họ và tên</label>
                            <input class="form-control" value="Host SportGo">
                        </div>
                        <div class="form-group">
                            <label>Email</label>
                            <input class="form-control" type="email" value="host@sportgo.vn">
                        </div>
                        <div class="form-group">
                            <label>Số điện thoại</label>
                            <input class="form-control" value="0900000000">
                        </div>
                        <div class="form-group">
                            <label>Vai trò</label>
                            <input class="form-control" value="Host" disabled>
                        </div>
                    </div>
                    <div class="form-actions">
                        <button type="button" class="btn btn-primary" id="saveAccountInfo">
                            Lưu thay đổi
                        </button>
                    </div>
                `);

                document.getElementById("saveAccountInfo").addEventListener("click", () => {
                    showToast("Đã lưu thông tin mẫu.");
                    closeAccountModal();
                });
            }

            if (action === "password") {
                openAccountModal("Đổi mật khẩu", `
                    <form id="passwordForm">
                        <div class="form-group">
                            <label>Mật khẩu hiện tại</label>
                            <input class="form-control" type="password" required>
                        </div>
                        <br>
                        <div class="form-group">
                            <label>Mật khẩu mới</label>
                            <input class="form-control" type="password" minlength="8" required>
                        </div>
                        <br>
                        <div class="form-group">
                            <label>Xác nhận mật khẩu mới</label>
                            <input class="form-control" type="password" minlength="8" required>
                        </div>
                        <div class="form-actions">
                            <button class="btn btn-primary" type="submit">Cập nhật mật khẩu</button>
                        </div>
                    </form>
                `);

                document.getElementById("passwordForm").addEventListener("submit", event => {
                    event.preventDefault();
                    showToast("Đây là giao diện demo. Cần Backend để đổi mật khẩu thật.");
                    closeAccountModal();
                });
            }

            if (profileDropdown) profileDropdown.classList.remove("show");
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
            showToast("Bạn không có thông báo mới.");
        });
    }

    // Đăng xuất demo
    if (logoutBtn) {
        logoutBtn.addEventListener("click", () => {
            const confirmed = confirm("Bạn có chắc chắn muốn đăng xuất?");

            if (confirmed) {
                showToast("Đăng xuất demo. Khi tích hợp hệ thống, cần gọi API đăng xuất.");
            }
        });
    }
});
