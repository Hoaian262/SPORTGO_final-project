# Báo cáo kiểm thử SportGo

## Foundation snapshot — 08/12/2026

| Test | Expected | Actual | Status |
| --- | --- | --- | --- |
| Restore/build/publish | net10.0 dựng được từ source hiện tại | Restore, build 0 lỗi/0 cảnh báo, publish Release có CA | PASS |
| Startup local / Production publish | Profile Development chạy, Production nhận PORT | Local 5292. Bản publish chạy với biến môi trường ở PORT 5392, Swagger ẩn trong Production | PASS trên Windows |
| Health / VerifyFull | 200 và 23 bảng | Hai endpoint 200, Npgsql kết nối qua VerifyFull, Production cũng đếm 23 | PASS |
| OpenAPI | JSON 200, DTO không trùng | 53 đường dẫn, có VenueReviewRequest và BookingReviewRequest | PASS |
| Catalog/API/CORS | Catalog công khai và đúng kiểm tra đầu vào/origin | Sports, list, detail 200, khoảng giá ngược 400, origin local được cấp, origin ngoài cấu hình bị bỏ header | PASS |
| Auth HTTP | Thiếu hoặc sai JWT trả 401 | Me, booking, wishlist, Host/Admin dashboard và route mới đều chặn Guest. Token sai trả 401 | PASS nhánh âm |
| HTTP 403/ownership với JWT hợp lệ | Customer/Host/Admin được phân tách | Bản trước đã PASS theo báo cáo bên dưới. Bản hiện tại chưa có token test hợp lệ được cấp cho lần chạy này | PENDING chạy lại |
| RLS rollback | Chủ booking nhìn thấy fixture, Customer khác không thấy, Host không sở hữu venue khác | Xác minh bằng role authenticated trong transaction. Host không có admin. Fixture biến mất sau rollback | PASS tầng DB |
| TC16 rollback | Hai PID, thời gian chồng lấn và bằng chứng lock wait | PID 27775 chờ 27773 trong `pg_blocking_pids`. Rollback A, B hoàn tất rồi rollback. 0 booking fixture tồn tại | PASS lock contention |
| Frontend regression | Module mới tải được qua HTTP, catalog vẫn gọi API | Edge 1440/768/390, home, venue, profile, checkout Guest, Host/Admin Guest. Không có ngoại lệ JS không được xử lý trong lần chạy | PASS phạm vi Guest |
| Secrets | Không có dấu hiệu credential trong file bàn giao | Quét văn bản workspace theo dấu hiệu private key, Supabase secret, PostgreSQL URI và đối chiếu giá trị local; quét mẫu trên 143 commit reachable. Không có match | PASS phạm vi quét |
| Docker/Linux / clean clone | Build container và clone snapshot trên máy riêng | Docker CLI không khả dụng. Snapshot đang chờ Leader đưa lên nhánh tích hợp | PENDING |

TC16 mới dùng rollback nên xác minh lock và release. Kịch bản A commit rồi B nhận SLOT_NOT_AVAILABLE đã có bằng chứng riêng ở lần kiểm thử trước bên dưới. Lần này không áp dụng migration hay thay quyền DB.

Ngày 08/12/2026. Các thử nghiệm API dùng Development và Supabase Session Pooler.

| ID | Bước và điều kiện | Kỳ vọng | Thực tế | Trạng thái |
| --- | --- | --- | --- | --- |
| BUILD-01 | Chạy dotnet restore và dotnet build | Build net10.0 | 0 lỗi, 0 cảnh báo sau khi dừng phiên API cũ đang khóa apphost | PASS |
| DB-SSL-01 | So sánh kho CA mặc định và prod-ca-2021.crt, sau đó gọi database health bằng Npgsql | VerifyFull kết nối được | Node mặc định SELF_SIGNED_CERT_IN_CHAIN. CA đúng xác minh chain do Supabase Intermediate 2021 CA cấp. Npgsql HTTP 200, 23 bảng | PASS |
| API-01 | GET health và Swagger JSON qua cổng 5292 | HTTP 200 | Hai endpoint trả 200 | PASS |
| TC16 | Tạo slot riêng, hai Customer test, hai kết nối. B gọi create_booking trong khi A giữ slot | PostgreSQL chứng minh B chờ, A commit, B bị từ chối, đúng một đơn, dọn fixture | pg_blocking_pids(22591) chứa 22577. B nhận SLOT_NOT_AVAILABLE. Một booking pending_payment. Cleanup commit | PASS |
| AUTH-01 | GET /api/auth/me thiếu token và dùng chuỗi token sai | HTTP 401 | Cả hai trả 401 | PASS |
| AUTH-02 | Gửi thông tin đăng nhập tổng hợp sai | Từ chối đăng nhập | HTTP 400 | PASS |
| CATALOG-01 | GET môn thể thao, danh mục, lọc môn và giá giảm dần, chi tiết, lịch trống ngày 09/12/2026 | Dữ liệu thật và phân trang | 5 môn, 20 địa điểm, trang đầu 3 mục, trang lọc 2 mục, chi tiết có sân, 18 slot | PASS |
| CATALOG-02 | Truy vấn minPrice lớn hơn maxPrice | HTTP 400 | HTTP 400 | PASS |
| CUSTOMER-HTTP-01 | Hai tài khoản tạm, một slot test. Login, profile, create, checkout, list, cancel, refresh, logout | Luồng chính hoạt động và tài khoản khác bị từ chối | Create 201, voucher sai 422, đọc/hủy chéo 404, đơn chuyển cancelled. Refresh và logout hoạt động. Fixture đã dọn | PASS |
| AUTHZ-01 | Tài khoản tạm Host A, Host B và Admin. A tạo địa điểm, B thử truy cập, Admin xét duyệt | Host chỉ có quyền trên địa điểm của mình. Admin duyệt được | Host B không thấy địa điểm và submit nhận 404. Hai role gọi sai dashboard nhận 403. Địa điểm xuất hiện trong Catalog sau khi Admin duyệt. Fixture đã dọn | PASS |
| PAY-LOCAL-01 | Merchant tổng hợp, khởi tạo hai lần, gửi IPN chữ ký sai, số tiền sai và giao dịch thất bại | Tái sử dụng mã, trả 97/04/00 tương ứng và ghi failed | Các điều kiện đều đạt. Fixture đã dọn | PASS |
| UI-01 | Edge headless ở 1440, 768 và 390 px. Duyệt danh mục, chi tiết, tài khoản và checkout khi chưa đăng nhập | Danh mục tải và vừa viewport, điều hướng đúng | Ba kích thước đạt, các trang tải và không có ngoại lệ JavaScript chưa xử lý trong lần chạy | PASS |
| RELEASE-01 | dotnet publish -c Release | Có bản publish và CA đi kèm | Publish thành công | PASS |
| CUSTOMER-HTTP-02 | Hai Customer dùng wishlist và thử đánh giá booking thuộc người khác, chưa hoàn thành, đã hoàn thành và trùng lặp | Phạm vi theo Customer và một review mỗi đơn đã hoàn thành | Wishlist tách theo tài khoản, review hợp lệ trả 201, các trường hợp bị cấm trả 409. Fixture đã dọn | PASS |
| HOST-HTTP-01 | Host A tạo/sửa sân, lịch, giá, dịch vụ, slot. Host B thử ghi chéo. Tạo slot trùng, khóa và mở lại | Chỉ ghi dữ liệu sở hữu, slot trùng bị từ chối | Ghi chéo 404, slot trùng 409, đọc thấy thay đổi hợp lệ. Fixture đã dọn | PASS |
| ADMIN-HTTP-01 | Admin đọc chín bộ dữ liệu và khóa/mở lại tài khoản Host tạm | Các danh sách truy cập đúng role và tài khoản bị khóa nhận 401 | Host gọi danh sách Admin nhận 403, token Host bị vô hiệu hóa nhận 401. Fixture đã dọn | PASS |
| UI-02 | Mở trang chủ và Host Portal trong Edge headless | Trang chủ có thẻ dùng UUID thật, Portal khách yêu cầu đăng nhập | Trang chủ tải sáu địa điểm, số lượng tổng 20, link dùng UUID. Host Portal yêu cầu đăng nhập | PASS |

TC16 có thể chạy lại bằng `node SportGo_project/Back-end/tests/test-concurrent-booking.js` từ thư mục repo. Cần DATABASE_URL trong `Back-end/.env`, hai khách hàng seed đang hoạt động và quyền chạy RPC/tạo fixture. Script gắn UUID vào dữ liệu test và dọn theo marker.

## Kiểm thử còn lại

- Đăng ký/xác nhận email, khôi phục mật khẩu và token hết hạn.
- Host trả lời review, Admin ẩn review, booking sát giờ bắt đầu sau migration, late payment, duplicate callback thành công, đối soát và hoàn tiền.
- E2E VNPay Sandbox, luồng truy cập bàn phím, kiểm tra ảnh toàn bộ trang, accessibility, performance và deployment.
