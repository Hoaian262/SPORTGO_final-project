# UI Inventory

Audit ban đầu thấy tám HTML Customer, một entry point Host và một Admin. Logo, font khai báo, hero và bộ ảnh địa điểm có sẵn. Các portal dùng bố cục nội dung đơn giản và phần chi tiết mới lọc bỏ đường dẫn ảnh tương đối từ API. Một số liên kết đăng nhập/đăng ký trỏ tới file không tồn tại.

| Vai trò / trang | Hiện trạng UI | API | Kiểm thử |
| --- | --- | --- | --- |
| Customer · Homepage | UI Complete | Catalog API Integrated | Smoke API trên trình duyệt |
| Customer · Catalog & Search | UI Complete | API Integrated | 5 viewport và ảnh API thật |
| Customer · Details / Time Slots | UI Complete | API Integrated | 5 viewport, ảnh thật và chọn giờ trước checkout |
| Customer · Cart / Checkout | UI Complete cho giỏ khung giờ và giữ chỗ | API Integrated | Guest gate; chưa chạy giao dịch đăng nhập |
| Customer · Payment Result | UI Complete | Đọc booking API Integrated | Guest state; chưa chạy VNPay |
| Customer · Login / Register / Forgot Password | UI Complete cho form và yêu cầu email | API Integrated | Đã mở form quên mật khẩu; chưa gửi email |
| Customer · Profile / Wishlist / Change Password | UI Complete | API Integrated | Chưa chạy thao tác ghi trên bản UI này |
| Customer · Booking History / Details | UI Complete | API Integrated | Chưa chạy luồng đơn đăng nhập trên bản UI này |
| Customer · About / Contact & Support | UI Complete | Trang nội dung, liên hệ qua email | Link local được rà soát |
| Host · Dashboard / Venue List / Create / Submit / Venue Summary | UI Complete | API Integrated, summary dùng các trường danh sách | Shell 5 viewport bằng QA fixture, Guest thật |
| Host · Edit Venue | UI Skeleton | API Integration Pending cho dữ liệu đọc đủ trường để sửa an toàn | Chưa chạy |
| Host · Courts / Calendar / Pricing / Services | UI Complete cho quản lý theo sân và ngày | API Integrated | Chưa kiểm thử luồng ghi trên bản UI này |
| Host · Booking List | UI Complete | API Integrated | Chưa kiểm thử với tài khoản thật |
| Host · Booking Details | UI Skeleton | API Integration Pending | Chưa chạy |
| Host · Voucher / Review / Revenue / Settings | UI Complete cho thao tác hiện có | API Integrated | Shell QA fixture; chưa kiểm thử chức năng ghi |
| Admin · Dashboard / Users / Hosts / Approval / Venues | UI Complete cho phạm vi hiện có | API Integrated; Host lọc theo trang tài khoản | Shell QA fixture và Guest thật |
| Admin · Sports / Booking / Payment / Refund | UI Complete cho xem danh sách | API Integrated đọc; sửa môn, hoàn tiền qua gateway và xử lý reconciliation đang chờ | Chưa xác minh với tài khoản thật |
| Admin · Voucher / Moderation / Reports / Settings | UI Complete cho thao tác hiện có | API Integrated | Shell QA fixture; chưa kiểm thử chức năng ghi |

UI Complete chỉ mô tả giao diện trong phạm vi nghiệp vụ đã nêu. Functionally Tested yêu cầu bằng chứng thao tác trên phiên bản này và được ghi trong báo cáo responsive/regression.
