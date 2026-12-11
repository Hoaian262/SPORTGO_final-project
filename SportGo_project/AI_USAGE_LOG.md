# Nhật ký sử dụng AI

## 10/12/2026 — Duy trì phiên Admin trên header trang chủ

- **Công cụ** Codex.
- **Yêu cầu** Giữ trạng thái đăng nhập khi điều hướng về trang chủ và thêm lối vào Quản trị SportGo trong menu Tài khoản.
- **Thay đổi** Header trang chủ xác minh phiên hiện có và hiển thị menu tài khoản theo vai trò; menu xổ xuống của dashboard Admin có liên kết Quản trị SportGo.
- **Xác minh** Kiểm tra cú pháp JavaScript và `git diff --check`.

## 10/12/2026 — Bổ sung dữ liệu và cảnh báo Tổng quan Admin

- **Công cụ** Codex.
- **Yêu cầu** Hiển thị chủ sân cùng sân thể thao, bỏ mục chủ sân riêng, thêm biểu đồ doanh thu và lối tắt thông báo đơn hủy/yêu cầu hoàn tiền.
- **Thay đổi** Bổ sung tên chủ sân vào API danh sách địa điểm; thêm biểu đồ doanh thu sáu tháng và endpoint tổng hợp đơn hủy/yêu cầu hoàn tiền đang cần chú ý; các thông báo mở đúng danh sách Admin, đơn hủy mở chi tiết đơn.
- **Xác minh** Kiểm tra cú pháp JavaScript, build API và `git diff --check`.

## 10/12/2026 — Hoàn thiện dashboard Admin

- **Công cụ** Codex.
- **Yêu cầu** Gộp quản lý sân vào mục địa điểm, đổi tên thành “Sân thể thao”, bổ sung xem chi tiết đơn đặt sân và bỏ mục Thanh toán, Đối soát.
- **Thay đổi** Danh sách sân theo từng địa điểm có thể mở rộng; thêm API và hộp thoại chi tiết đơn gồm thông tin khách, khung giờ, dịch vụ, tổng tiền và giao dịch liên quan; gỡ Thanh toán và Đối soát khỏi menu và bộ chọn dữ liệu Admin.
- **Xác minh** Cú pháp các module JavaScript hợp lệ, `dotnet msbuild /t:Compile` thành công, `git diff --check` sạch trên các tệp của tác vụ.

## 08/12/2026 — Ổn định Foundation và bàn giao

- **Công cụ** Codex.
- **Thay đổi** Khôi phục OpenAPI, tách JavaScript theo chủ module, kiểm tra TLS, quyền DB, CORS, Release và chuẩn hóa tài liệu nhóm.
- **Xác minh** Xem `docs/TEST_REPORT.md`. Nhánh tích hợp, clean clone và deployment chờ Leader.

## 08/12/2026 — Backend và kiểm thử SportGo

- **Công cụ** Codex.
- **Thay đổi** Cấu hình Npgsql VerifyFull, TC16, Supabase Auth, danh mục và API Customer.
- **Xác minh** Kết quả build, health, concurrency, Auth và Catalog ghi trong `docs/TEST_REPORT.md`.

## 27/11/2026 — Tích hợp hero trang chủ

- **Công cụ** Codex.
- **Yêu cầu** Tích hợp bốn tệp hero do người dùng cung cấp vào SportGo.
- **Thay đổi** Gắn đoạn HTML vào trang chủ, thêm tài nguyên CSS và JavaScript, lấy số địa điểm và số môn từ dữ liệu sân mẫu.
- **Xác minh** Kiểm tra cú pháp JavaScript và vị trí nạp tài nguyên. Thành viên dự án xác nhận giao diện trước khi gộp.
## 10/12/2026 — Quản lý tài khoản Admin

- **Công cụ** Codex.
- **Yêu cầu** Bổ sung chức năng thêm và xóa tài khoản trong quản trị Admin.
- **Thay đổi** Thêm form tạo tài khoản khách hàng/chủ sân, nút xóa có xác nhận, endpoint Admin dùng Supabase Auth Admin API và ghi hồ sơ tương ứng; tài khoản quản trị bị bảo vệ, tài khoản còn liên kết dữ liệu được báo không thể xóa.
- **Xác minh** Kiểm tra cú pháp JavaScript, build API và diff sau khi hoàn tất.

## 10/12/2026 — Điều chỉnh luồng thêm tài khoản

- **Công cụ** Codex.
- **Yêu cầu** Chỉ hiện nút Thêm tài khoản ở danh sách; mở giao diện nhập riêng và quay lại danh sách sau khi tạo thành công.
- **Thay đổi** Tách biểu mẫu khỏi danh sách, xếp các trường theo chiều dọc, thêm nút quay lại; sau khi tạo xong tải lại danh sách tài khoản.
- **Xác minh** Kiểm tra cú pháp JavaScript và `git diff --check`.

## 10/12/2026 — Bổ sung luồng thêm voucher Admin

- **Công cụ** Codex.
- **Yêu cầu** Thêm nút voucher, chỉ mở biểu mẫu khi Admin chọn thêm.
- **Thay đổi** Thêm nút Thêm voucher và biểu mẫu riêng theo chiều dọc, gồm phạm vi áp dụng, điều kiện giảm, giới hạn dùng và thời hạn; tạo xong tải lại danh sách.
- **Xác minh** Kiểm tra cú pháp JavaScript và `git diff --check`.

## 10/12/2026 — Rà soát lưu dữ liệu Admin

- **Công cụ** Codex.
- **Yêu cầu** Xác nhận dữ liệu tài khoản và voucher do Admin tạo được lưu bền vững vào cơ sở dữ liệu.
- **Thay đổi** Rà soát luồng ghi/đọc: hồ sơ tài khoản vào `public.profiles`, tài khoản xác thực vào Supabase Auth, voucher vào `public.vouchers`; ghi nhận môi trường local chưa cấu hình `SUPABASE_SERVICE_ROLE_KEY` nên tạo tài khoản cần biến này.
- **Xác minh** Rà soát endpoint và repository, biên dịch mã nguồn API thành công.

## 11/12/2026 — Sửa đóng gói và đường dẫn đăng nhập Host

- **Công cụ** Codex.
- **Yêu cầu** Rà soát lỗi đăng nhập và truy cập giao diện Host.
- **Thay đổi** Sao chép tài nguyên trong các thư mục con khi build frontend. Tạo đường dẫn quay về Host tương đối với thư mục frontend.
- **Xác minh** Bản Production trả 404 cho JS/host/host-layout.js. API health trả 200, CORS preflight cho origin Production trả 204 với origin đúng. Build sửa chứa đủ bảy file JS Host. Chrome với API mô phỏng đi qua trang đăng nhập và trở về host/bookings.html?status=paid ở cả root và đường dẫn thư mục con. Kiểm tra cú pháp và git diff --check đạt.
- **Giới hạn** Đã đăng nhập tài khoản Host thật thành công trên cloud browser. Chưa triển khai bản sửa đóng gói.

### Kiểm thử tài khoản thật trên cloud browser

- Đã đăng nhập thành công bằng tài khoản Host kiểm thử được nhóm cấp.
- Trang hồ sơ hiển thị SportGo Host 01 và liên kết Quản lý chủ sân.
- Đã chuyển đến /host/ sau đăng nhập. Dashboard hiện tại vẫn cần bản sửa đóng gói để tải các tệp logic Host.
- Không ghi mật khẩu, khóa API hoặc token vào nhật ký.

## 11/12/2026 — Khắc phục lỗi kiểm tra triển khai

- **Công cụ** Codex.
- **Yêu cầu** Kiểm tra lỗi triển khai trên PR sửa đăng nhập Host.
- **Thay đổi** Loại bin/obj khỏi Docker context để kết quả build trên runner không ghi đè tệp restore trong image. Đóng gói CSS/JS đặt cạnh trang Host/Admin. Kiểm tra tài nguyên CSS và JavaScript đệ quy để bao phủ thư mục con.
- **Xác minh** Tái hiện lỗi thiếu admin/admin.css trước khi sửa. Sau sửa, build frontend và kiểm tra 12 trang, liên kết tài nguyên, cú pháp JavaScript, quét thông tin bí mật và git diff --check đều đạt trên máy. Cần GitHub Actions xác minh Docker do máy chưa có Docker.
- **Giới hạn** Nhật ký Vercel yêu cầu đăng nhập và quyền dự án; chưa xác nhận nguyên nhân lỗi riêng của Vercel. Không thay đổi quyền truy cập hoặc cấu hình Production.
