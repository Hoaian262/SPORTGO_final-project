# SportGo trên Docker Desktop

Chạy độc lập với Supabase Production trên máy x86-64 với Docker Compose v2.17 trở lên. Các lệnh dưới đây dùng PowerShell từ thư mục gốc Git. Node.js 22 trở lên chỉ cần cho bài kiểm thử tự động.

## Lần đầu

```powershell
Set-Location docker
powershell -NoProfile -ExecutionPolicy Bypass -File .\init.ps1
docker compose up -d --build --wait --wait-timeout 180
docker compose ps -a
```

Chạy init.ps1 một lần. Script sinh mật khẩu và khóa JWT ngẫu nhiên từ .env.example vào docker/.env. Giữ tệp này trên máy, không đưa lên Git hay gửi ảnh chụp. Trên Linux/macOS có thể dùng pwsh ./init.ps1 hoặc tự điền bốn trường đầu bằng chuỗi hex ngẫu nhiên riêng biệt, mỗi chuỗi 64 ký tự. Không sao chép .env của backend hoặc khóa Production.

Sáu dịch vụ phải healthy. Tác vụ init chạy một lần và kết thúc với mã 0. Nếu lỗi, xem `docker compose logs --tail=30 init` rồi kiểm tra trạng thái db và auth. Che thông tin nhạy cảm trước khi chia sẻ log. Không chạy đồng thời nhiều bộ Compose trên cùng cổng.

## Truy cập

| Dịch vụ | Địa chỉ |
|---|---|
| Web | http://localhost:18080 |
| Đăng nhập | http://localhost:18080/profile.html |
| Swagger | http://localhost:15292/swagger |
| Mailpit | http://localhost:18025 |
| pgAdmin | http://localhost:15050 |
| PostgreSQL từ máy cá nhân | 127.0.0.1 cổng 55432 |

Nginx chỉ mở cổng trên loopback. Frontend gọi /api cùng origin. Các dịch vụ khác chỉ tham gia mạng nội bộ, gồm GoTrue để xác thực, PostgreSQL, API, Mailpit và pgAdmin. GoTrue và worker giao dịch gửi SMTP đến mailpit cổng 1025. Mailpit không có relay. Chỉ dùng dữ liệu giả. Không mở các cổng này ra Internet.

## Tài khoản

Đăng nhập SportGo bằng mật khẩu DEV_DEMO_PASSWORD trong docker/.env.

| Vai trò | Email |
|---|---|
| Customer | customer@sportgo.test |
| Host | host@sportgo.test |
| Admin | admin@sportgo.test |

Đăng nhập pgAdmin với admin@sportgo.localhost.com và DEV_PGADMIN_PASSWORD. Chọn Servers → SportGo Local → Databases → sportgo. Khi pgAdmin hỏi mật khẩu PostgreSQL, nhập DEV_DB_PASSWORD. Nếu cần thêm server thủ công, dùng host db, port 5432, database sportgo, user postgres và SSL disable. Từ ứng dụng ngoài Docker dùng 127.0.0.1 cổng 55432.

Trong Query Tool kiểm tra dữ liệu mẫu bằng câu lệnh chỉ đọc sau.

```sql
SELECT role, count(*) FROM public.profiles GROUP BY role;
SELECT code, discount_value FROM public.vouchers WHERE code = 'SPORTGO10';
```

## Khởi tạo và lưu dữ liệu

1. Khi volume dbdata trống, bootstrap.sql tạo schema auth và các phần mở rộng. GoTrue tự tạo bảng xác thực.
2. init.sql nạp schema.sql gồm DDL nghiệp vụ public, các hàm đặt sân và thanh toán đã có trong bản chụp cấu trúc. Không chạy lại migration 2026120801. Trigger on_auth_user_created tạo profile khi đăng ký.
3. Nếu chưa có outbox, init chạy 2026121301_transactional_mail.sql. Ưu đãi SPORTGO10 sử dụng API customer/welcome-offer của main. Không dùng migration 1302.
4. seed.sql tạo ba tài khoản, sân cầu lông, giờ đặt trong 60 ngày và voucher 10%. Bảng dev_seed ngăn chèn lặp. Không có dữ liệu khách hàng thật. Đổi mật khẩu trong .env sau khi seed sẽ không cập nhật tài khoản đã tạo.
5. PostgreSQL, pgAdmin và Mailpit có volume riêng. Khi cần cập nhật schema đã khởi tạo, thêm migration có kiểm tra phiên bản. Sửa schema.sql chỉ có tác dụng trên database mới.

## Kiểm thử

Từ docker, khi toàn bộ dịch vụ đã sẵn sàng, chạy các lệnh sau.

```powershell
node --test api-session.test.mjs
node check-pgadmin.mjs
node smoke.mjs
```

Bài kiểm thử pgAdmin dùng server mặc định có ID 1. Smoke test tạo một tài khoản QA, đọc thư Mailpit, xác nhận email, đặt một giờ sân, áp voucher và hủy đơn. Bài kiểm thử để lại dữ liệu QA trong database local. Có thể thao tác thủ công bằng email mới thuộc miền sportgo.test, mở Mailpit và nhấn liên kết xác nhận. Nếu đăng ký liên tiếp gặp giới hạn tốc độ, chờ rồi thử lại.

Kiểm thử phiên mô phỏng nhiều phản hồi 401, chuyển tài khoản và đăng xuất trong lúc làm mới token. Smoke test còn kiểm tra quyền truy cập dashboard và hai khách đặt cùng khung giờ. Một yêu cầu phải thành công, yêu cầu còn lại nhận HTTP 409.

## VNPay Sandbox

Mặc định không có thông tin merchant. Chỉ điền DEV_VNP_TMN và DEV_VNP_SECRET của Sandbox nếu có quyền. Chạy lại docker compose up -d. URL thanh toán trỏ tới sandbox.vnpayment.vn. Trình duyệt quay về /api/payments/vnpay/return qua Nginx. VNPay không thể gửi IPN từ Internet vào localhost. Chuyển hướng trình duyệt không xác nhận thanh toán. Không dùng thẻ thật và không công khai dịch vụ local.

## Dừng và chạy lại

```powershell
docker compose stop
docker compose up -d --build --wait
```

Khi cần khởi động lại PostgreSQL, dùng `docker compose restart db` rồi `docker compose up -d --wait`. Compose khởi động lại auth và backend để bỏ kết nối cũ. Lệnh restart trực tiếp trên riêng container db không thực hiện bước này.

Không dùng down -v hay volume prune. Để thử cài mới mà vẫn giữ dữ liệu chính, dừng bộ hiện tại, chọn một project name chưa dùng rồi chạy như sau.

```powershell
docker compose stop
docker compose -p sportgo-check01 up -d --build --wait --wait-timeout 180
node check-pgadmin.mjs
node smoke.mjs
docker compose -p sportgo-check01 down
docker compose up -d --wait
```

Lệnh down trên giữ lại các volume thử nghiệm. Chọn tên khác cho lần thử sạch tiếp theo. Khi frontend đang dừng, các cổng truy cập qua Nginx cũng tạm dừng.
