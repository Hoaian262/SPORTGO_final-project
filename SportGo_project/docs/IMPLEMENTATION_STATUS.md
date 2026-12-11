# Trạng thái triển khai SportGo

## Foundation handover

**READY FOR LEADER REVIEW**. Source hiện tại build và publish thành công, health 200, OpenAPI JSON 200 với 53 đường dẫn, mô-đun frontend đã tách theo chủ sở hữu. TC16 chạy lại trong transaction rollback xác minh hai PID chồng lấn. Phê duyệt Git, clean clone, kiểm thử Docker/Linux và HTTP phân quyền bằng token QA hợp lệ trên snapshot cuối vẫn chờ. [Bàn giao nhóm](TEAM_HANDOVER.md) · [Kết quả test](TEST_REPORT.md)

## Audit ngày 08/12/2026

- ASP.NET Core nhắm `net10.0`, đã có Dapper, Npgsql, Swagger và hai endpoint health. `dotnet restore` thành công. Backend đang là thay đổi chưa được Git theo dõi và `SportGo_project/.gitignore` có thay đổi sẵn.
- Frontend đã có tám trang HTML gồm trang checkout. Danh mục dùng dữ liệu mẫu, luồng đặt sân dùng bộ nhớ trình duyệt. Tích hợp API, Auth, Host Portal và Admin Portal còn thiếu.
- Node.js có script kiểm tra PostgreSQL. Bản kiểm tra chỉ đọc với CA đi kèm xác minh Session Pooler và đếm được 23 bảng public. Chứng chỉ có hiệu lực đến 26/04/2031. Kho tin cậy mặc định trả `SELF_SIGNED_CERT_IN_CHAIN`.
- Tài liệu MVP cũ tập trung vào người đặt sân và thanh toán mô phỏng. Yêu cầu triển khai mới bao gồm Host, Admin và VNPay Sandbox. Chưa tìm thấy rubric riêng trong workspace.

## Thứ tự triển khai và tiêu chí nghiệm thu

| Ưu tiên | Hạng mục | Tiêu chí |
| --- | --- | --- |
| 1 | Npgsql và TLS | Build thành công, hai endpoint health trả HTTP 200, database health đếm 23 bảng qua VerifyFull |
| 2 | TC16 và rà soát SQL | Hai session độc lập, bằng chứng block trên PostgreSQL, chỉ một booking hợp lệ, dọn dữ liệu test |
| 3 | Auth và nghiệp vụ | Xác minh signing key, role và ownership. Tích hợp các chức năng theo chữ ký SQL thực tế |
| 4 | Frontend và VNPay | Luồng Customer, Host và Admin sử dụng API. Xác minh IPN Sandbox và kiểm tra giao diện |
| 5 | Triển khai và bàn giao | Xác minh URL Render/Vercel, E2E và tài liệu theo hệ thống thực tế |

## Rủi ro

- Kết nối đặc quyền có thể bỏ qua RLS. API cần kiểm tra quyền sở hữu và role từ nguồn tin cậy.
- VNPay Sandbox và triển khai cần xác minh cấu hình dịch vụ và quyền truy cập tương ứng.

## Kết quả triển khai

- API local xác minh TLS bằng Npgsql VerifyFull và CA đi kèm. Database health trả HTTP 200 với 23 bảng. Development đọc DATABASE_URL từ `Back-end/.env`, bỏ bước truyền connection string có đường dẫn chứa khoảng trắng qua đối số PowerShell. User Secrets vẫn dùng được khi không có cấu hình local tương ứng.
- TC16 đã chạy với hai Customer test và hai PostgreSQL backend độc lập. Sau commit chỉ có một booking hợp lệ và fixture đã được dọn.
- Đã thêm Auth và các policy customer, host, admin. JWKS của dự án công bố ES256. Đã kiểm tra các phản hồi từ chối. Kiểm tra các role và phiên hợp lệ cần tài khoản test.
- Danh mục đọc Supabase, có tìm kiếm, sáu bộ lọc, phân trang, sắp xếp và lịch trống. API Customer có tạo đơn, checkout, lịch sử, chi tiết, hủy, wishlist và đánh giá. Luồng đặt sân chính qua HTTP đã được kiểm thử với tài khoản tạm.
- Frontend Customer gọi REST API. Edge xác nhận danh mục ở 1440, 768 và 390 px, trang sân, tài khoản và luồng yêu cầu đăng nhập ở checkout.
- Host có dashboard, tạo và gửi duyệt địa điểm, tạo/sửa sân, lịch, quy tắc giá, dịch vụ, khung giờ và quyền xem booking của mình. Có API và giao diện trả lời đánh giá.
- Admin có dashboard, xét duyệt địa điểm, danh sách tài khoản/sân/môn/booking/payment/voucher/review; chi tiết booking hiển thị mã voucher, thanh toán, hủy và yêu cầu hoàn tiền. Hoàn tiền qua gateway và xác nhận đối soát chưa được hỗ trợ.
- Còn thiếu quản lý ảnh và tiện ích, sửa hồ sơ địa điểm, quản lý voucher, quản lý chi tiết môn/sân từ Admin, hoàn tiền qua gateway, báo cáo doanh thu theo kỳ và job tạo slot tự động từ lịch/quy tắc giá.
- API VNPay đã kiểm thử local các nhánh khởi tạo, tái sử dụng mã, chữ ký sai, sai số tiền và callback thất bại. Sandbox Merchant, đối soát và deployment công khai còn chờ xác minh.

## Rà soát SQL

- `create_booking` khóa slot theo ID và kiểm tra giờ bắt đầu sau khi khóa. Hạn giữ được tính bằng thời gian hiện tại cộng 10 phút, nên có thể muộn hơn giờ bắt đầu slot.
- `initiate_payment` kiểm tra booking và hạn thanh toán. Nhánh tái sử dụng bỏ các trường `booking_id` và `vnp_amount`. Hàm chưa kiểm tra slot vẫn được giữ trước khi trả về giao dịch.
- `confirm_booking_payment` kiểm tra số tiền trước xử lý idempotency, trả `failed` cho callback thất bại và đưa thanh toán muộn sang `requires_review`. Các nhánh này cần kiểm thử tích hợp.
- Không có quyền UPDATE cột role hoặc is_active cho `authenticated`. Quyền EXECUTE `create_booking` dành cho postgres và service_role. Các kiểm tra này dùng metadata PostgreSQL.
- Đã thấy dữ liệu slot tương lai. Cần xác định nguồn và lịch chạy của cơ chế tạo slot. Hàm checkout hiện từ chối dịch vụ có giới hạn tồn kho.
- Migration `2026120801_booking_hold_and_payment.sql` đề xuất chặn hạn giữ vượt giờ bắt đầu, xác minh slot khi khởi tạo payment và đồng nhất trường trả về khi tái sử dụng. Migration chưa chạy trên Supabase. Khi xác minh ở staging, kiểm tra quyền EXECUTE giữ nguyên, booking sát giờ bắt đầu, slot mất giữ, tái sử dụng mã, TC16 và thanh toán muộn.
