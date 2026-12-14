# Rà soát SportGo ngày 13/12/2026

Mốc so sánh là ab45a40, gồm main b22a24f và Docker Development. Phạm vi là tệp Git theo dõi, cấu hình build, route, import, tài sản, SQL và trạng thái tệp ngoài Git. Không đưa dữ liệu local vào Git. Kiểm tra tham chiếu tĩnh không chứng minh một URL ảnh chưa bao giờ được database sử dụng.

| Nhóm | Quyết định |
|---|---|
| KEEP | Giữ endpoint WeatherForecast vì API_CONTRACT.md còn công bố route. Giữ hai migration, script DB, chứng chỉ, CI, Dockerfile triển khai và bằng chứng học tập. |
| REFACTOR | Dùng API client chung cho lịch sân. Render tên sân bằng textContent và dataset, dùng một listener trên lưới, lập chỉ mục giờ một lần mỗi sân và bỏ qua phản hồi đã cũ. Tách việc ghi token mới khỏi đổi phiên. Dùng chung điều kiện chọn Mailpit và Brevo. |
| REMOVE | Gỡ 5 phụ thuộc trực tiếp không dùng trong kiểm thử Node. Gỡ modal host cũ vì hai hành động đã chuyển sang trang riêng. Gỡ hàm định dạng giá không có caller và biến, tham số thừa. |
| MOVE | Không đổi đường dẫn. Frontend build sao chép tài sản theo thư mục, Nginx phục vụ trực tiếp và nhiều trang còn dùng đường dẫn tương đối. |
| REVIEW | booking-history.js, court-search.js, courts-page.js, host-module.js chưa thấy entry point hiện hành. Giữ để nhóm đối chiếu lịch sử bài tập và luồng cũ. Hai ảnh tennis2.jpg và ảnh tên dài bắt đầu bằng 1729658811196 trùng byte. Kiểm tra dữ liệu đường dẫn ảnh trước khi gỡ. |

## Dữ liệu và vận hành

- Lịch đặt dùng khóa dòng trong create_booking, tác vụ thu hồi giữ chỗ dùng SKIP LOCKED. Hai khách tranh cùng một slot local nhận 201 và 409. Chưa đo tải đồng thời cao.
- customer/welcome-offer chỉ đọc. Checkout mới giữ lượt qua voucher_usages. Có chỉ mục đơn theo voucher và khách. Chỉ xem xét chỉ mục kết hợp sau khi có EXPLAIN ANALYZE trên dữ liệu tổng hợp đủ lớn.
- Trang chi tiết vẫn gọi một API lịch mỗi sân. Cân nhắc API theo địa điểm và ngày nếu số sân lớn. Phần giao diện đã bỏ việc định dạng lại giờ cho từng ô tìm kiếm.
- Xác nhận thanh toán có khóa dòng và kiểm tra trạng thái. Cần thử IPN có chữ ký hợp lệ, phát lại và sai số tiền trên Sandbox trước khi kết luận về idempotency. Không dùng redirect trình duyệt để xác nhận đã trả tiền.
- Script Back-end/tests đọc .env riêng. Không chạy chúng trên nguồn dữ liệu chưa xác minh. Dùng docker/smoke.mjs cho Docker. Không thay đổi migration hay cấu hình Render, Vercel.
- style.css và admin-module.js còn lớn. Nên tách theo màn hình sau khi có kiểm thử hình ảnh. Các liên kết production trong luồng email và VNPay cần thay đổi có phối hợp với cấu hình triển khai.
- Frontend chạy Chrome headless local ở chiều rộng 390 và 1366 px. Kiểm tra tràn ngang và tải trang không thay thế đối chiếu hình ảnh, animation hay kiểm thử toàn bộ chức năng từng vai trò.
