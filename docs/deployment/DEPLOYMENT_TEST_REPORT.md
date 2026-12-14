# Kiểm thử chuẩn bị Production

## Audit cloud — 09/12/2026

| Mục | Kết quả |
| --- | --- |
| Render health / database health | PASS, HTTP 200 healthy và connected với 23 bảng |
| Vercel / và /index.html | FAIL, HTTP 404 với x-vercel-error NOT_FOUND |
| GitHub main | d04754b trùng local HEAD; git tree hiện tại chưa có build.mjs và vercel.json |
| CORS cloud | FAIL, OPTIONS login 204 nhưng không có Access-Control-Allow-Origin; GET venue cũng thiếu header cho origin Vercel |
| Guest cloud | PASS, me, bookings, Host dashboard, Admin dashboard đều HTTP 401 |
| VNPay IPN cloud | BLOCKED, route trả HTTP 200 với RspCode 99 và Service unavailable khi gọi không tham số. Cấu hình Merchant chưa có hoặc chưa hợp lệ |
| Catalog cloud | PASS, filter sportId=1 trả 3 kết quả và chi tiết 200 |
| Production local với snapshot mới | PASS, 23 bảng, preflight cho origin chính thức, Swagger ẩn |
| Socket failure giả lập | PASS, 503 với response công khai chung; log phân loại SocketTransport và ConnectionRefused |
| Pooler | PASS local, DNS trả 3 bản ghi IPv4, PostgreSQL TLS xác minh qua CA tại cổng 5432; role có BYPASSRLS, không superuser |
| Build frontend với URL Render chính thức | PASS, dist/index.html và 12 trang, URL API đúng, đích link phân biệt hoa/thường, CSS URLs, module imports, JS syntax |
| Basic secret scan | PASS, 184 đường dẫn; giới hạn theo mẫu |
| GitHub Actions/Docker/Linux | Chưa chạy workflow trên GitHub; máy local thiếu Docker CLI |

404 hiện tại xảy ra trước khi API client được tải. Build local tạo index.html đúng. Cần push cấu hình build, kiểm tra Root Directory và tạo deployment mới từ SHA đó. Không có quyền kiểm tra Build Logs hay Root Directory Dashboard. Lỗi socket trước đó phù hợp với hostname sai người dùng đã sửa; log cũ không phân biệt DNS/TCP nên chưa kết luận chính xác cơ chế lỗi lịch sử. Health hiện tại xác nhận database đã kết nối.
| Test | Kết quả |
| --- | --- |
| Restore, Release build, publish | PASS, 0 lỗi/0 cảnh báo |
| Bản publish Production | PASS trên Windows và PORT 5392 |
| Health/DB/TLS | PASS, HTTP 200, 23 bảng, cấu hình VerifyFull; Swagger Production 404 |
| Catalog | PASS filter môn, danh sách và chi tiết live |
| Auth/CORS | PASS Guest 401 cho me/booking/Host/Admin; login giả 400; preflight 204 cho origin cấu hình, origin khác không có CORS |
| Frontend build | PASS 12 trang, tất cả asset hiện có, đích link nội bộ và JS syntax |
| Docker | BLOCKED, máy không có Docker CLI |
| Render/Vercel URL thật | NOT TESTED, chưa deploy |
| Register/login hợp lệ và role đầy đủ | NOT TESTED trong lượt này |
| Tạo booking, TC16 ghi demo, voucher, Host/Admin write | NOT TESTED trong lượt này. Xem báo cáo Foundation trước cho bằng chứng lịch sử |
| VNPay success/late/replay, email và upload | NOT TESTED. Merchant/email chưa được cấp quyền thử; upload chưa có integration |

Quét 173 file workspace trước khi thêm bộ tài liệu và 145 commit reachable theo mẫu credential, kèm đối chiếu giá trị local ở workspace, không có kết quả khớp. Kiểm tra xác nhận .env thật và dist được ignore. Kết luận chỉ áp dụng trong phạm vi mẫu đã quét.

API dùng JWT Bearer, role từ profile đang hoạt động và truy vấn Dapper có tham số. CORS dùng danh sách origin, không bật credentials. Portal dùng sessionStorage cho token nên cookie SameSite/Secure và cơ chế CSRF cookie không áp dụng. Các màn đang chạy dựng nội dung API qua textContent ở các thành phần chính. Chưa kiểm thử XSS/IDOR đầy đủ trên phiên đăng nhập Production. Tài khoản DB có BYPASSRLS theo audit trước và cần review trước public deployment.
