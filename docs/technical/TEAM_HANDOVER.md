# Bàn giao Shared Backend Foundation

**READY FOR LEADER REVIEW** ngày 08/12/2026. [Thiết lập local](DEVELOPMENT_GUIDE.md) · [API](API_CONTRACT.md) · [Kiểm thử](TEST_REPORT.md) · [Phân module](MODULE_OWNERSHIP.md) · [Render](DEPLOYMENT_GUIDE.md)

## Inventory portal

| Vai trò | Trang và URL local | UI/API | Cần hoàn thành |
| --- | --- | --- | --- |
| Host | `Front-end/host/index.html`, `http://localhost:5500/host/`; `host-module.js`, `staff-module.js`, `api.js`, `live-pages.js`, style/live-pages CSS | **API INTEGRATED**. Dashboard số venue, court, booking, payment lấy DB thật. Có draft/submit, courts, schedules, slots, pricing, services, bookings, reviews/reply và voucher. Guest redirect link **TESTED** trên Edge 390 px. | Revenue và sửa venue là **API-only**. Ảnh/tiện ích, dashboard biểu đồ và kiểm thử toàn bộ UI có đăng nhập chưa hoàn tất. |
| Admin | `Front-end/admin/index.html`, `http://localhost:5500/admin/`; `admin-module.js`, cùng shared JS và CSS | **API INTEGRATED**. Dashboard DB thật, hàng chờ duyệt, records, khóa/mở tài khoản, ẩn/hiện review và voucher. Guest redirect link **TESTED** trên Edge 390 px. | Revenue là **API-only**. Quản trị chi tiết môn/sân và thao tác refund/đối soát gateway còn thiếu. Responsive của dashboard đăng nhập chưa xác minh. |

Hai portal dùng form và danh sách hiện có. Đăng nhập ở `/profile.html` bằng tài khoản kiểm thử Host hoặc Admin đã được Leader cấp, sau đó nhấn link portal trên profile. Trang Guest có link về profile. UI của phiên đăng nhập không được đánh dấu TESTED từ ảnh Guest.

## Quyết định và bước bàn giao

1. Leader duyệt staging list, tạo nhánh tích hợp và đưa snapshot lên GitHub theo [Git Workflow](GIT_WORKFLOW.md).
2. Clean clone nhánh đó ở thư mục riêng, cấp cấu hình local, chạy lại restore/build/publish, health, Swagger và các bài hồi quy.
3. Cấp tài khoản QA qua kênh nội bộ để kiểm thử live HTTP 403, ownership và dashboard đăng nhập trên bản cuối. Duyệt riêng staging DB, role DB tối thiểu và migration.
4. Leader chọn cấu hình Render theo bảng trong [Deployment Guide](DEPLOYMENT_GUIDE.md). Docker/Linux và public hosting cần chạy ở môi trường hỗ trợ.
5. Giao các nhánh module theo ownership. Chuyển sang READY FOR HANDOVER khi clean clone và điều kiện nghiệm thu còn thiếu đã hoàn tất.
