# Responsive & Regression Test Report

Edge headless, frontend local cổng 5500, API Development cổng 5292.

| Viewport | Catalog / chi tiết với API live | Host / Admin shell bằng QA fixture |
| --- | --- | --- |
| 1440 px | PASS, không tràn ngang | PASS, không tràn ngang |
| 1024 px | PASS, không tràn ngang | PASS, không tràn ngang |
| 768 px | PASS, không tràn ngang | PASS, không tràn ngang |
| 390 px | PASS, không tràn ngang | PASS, không tràn ngang |
| 360 px | PASS, không tràn ngang | PASS, không tràn ngang |

- **Ảnh và link:** 20/20 ảnh bìa từ API tải HTTP 200 với content-type ảnh; 12 entry point HTML có đầy đủ đích cho các tham chiếu href/src tương đối tĩnh đã quét.
- **Bàn phím:** Tại 360 px đã đưa focus vào checkbox khung giờ, dùng Space để chọn và kiểm tra checkout nhận mã slot thật. Dùng Guest nên không gửi booking.
- **Account và Payment:** Guest checkout đưa về đăng nhập, trang quên mật khẩu có đúng trường email, trang kết quả thanh toán truy cập được. Chưa gửi email, tạo giao dịch Sandbox hay thử trạng thái sau callback.
- **Host và Admin:** Guest gate hoạt động và backend trả 401. Browser test dùng fixture rỗng có watermark `QA UI fixture` để kiểm bố cục sau khi qua gate. Fixture chỉ tồn tại trong tiến trình kiểm thử. Các bài này chưa xác minh quyền thật, bảng có nhiều dòng hoặc thao tác ghi của quản trị viên.
- **Accessibility:** Kiểm tra ngữ nghĩa và focus trên phần mới, gồm label, live region, breadcrumb, heading, keyboard slot. Chưa chạy audit WCAG tự động hoặc kiểm tra screen reader đầy đủ.
- **Smoke:** Không ghi nhận ngoại lệ JavaScript chưa xử lý trong lần chạy Edge. Node syntax check và git diff check đạt.

Ảnh local nằm trong thư mục tạm `sportgo-ui-review-kYOP6i`. Các ảnh có hậu tố `qa-fixture` mô tả layout với dữ liệu kiểm thử, còn catalog/booking mô tả dữ liệu venue thật từ API.
