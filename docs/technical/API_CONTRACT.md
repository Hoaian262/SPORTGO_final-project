# SportGo API

URL phát triển là `http://localhost:5292`. OpenAPI hiển thị tại `/swagger` trong Development.

| Phương thức và đường dẫn | Quyền | Kết quả |
| --- | --- | --- |
| GET /api/health | Công khai | Trạng thái API |
| GET /api/health/database | Công khai | 200 với số bảng public hoặc 503 |
| GET /api/catalog/sports | Công khai | Môn thể thao đang hoạt động |
| GET /api/catalog/venues | Công khai | Danh mục có phân trang. Khi có `date=YYYY-MM-DD`, sân con thỏa bộ lọc phải còn ít nhất một giờ trống chưa bắt đầu trong ngày theo giờ Việt Nam. Bỏ ngày để xem mọi địa điểm công khai có sân và môn đang hoạt động. |
| GET /api/catalog/venues/{id} | Công khai | Địa điểm, sân, tiện ích, ảnh, dịch vụ và tối đa 20 đánh giá gần nhất |
| GET /api/catalog/courts/{id}/slots?date=YYYY-MM-DD | Công khai | Slot trống theo ngày tại Việt Nam |
| POST /api/auth/register | Công khai | Nhận email, password, fullName. Trả phiên hoặc HTTP 202 nếu cần xác nhận |
| POST /api/auth/login | Công khai | Nhận email, password. Trả access_token, refresh_token, expires_in, token_type |
| POST /api/auth/refresh | Công khai | Nhận refreshToken và trả phiên cập nhật |
| POST /api/auth/recover | Công khai | Nhận email và kích hoạt quy trình khôi phục của Supabase |
| POST /api/auth/logout | Bearer | Kết thúc phiên refresh hiện tại |
| GET /api/auth/me | Bearer | Hồ sơ và role nghiệp vụ |
| PUT /api/auth/profile | Bearer | Nhận fullName, phone và avatarUrl HTTPS tùy chọn; liên kết ảnh được lưu vào hồ sơ |
| PUT /api/auth/password | Bearer | Nhận password mới |
| GET /api/bookings | Customer | Danh sách đơn của người gọi, hỗ trợ page và pageSize |
| GET /api/bookings/{id} | Customer | Chi tiết đơn, slot, dịch vụ, trạng thái thanh toán và `voucherCode` của mã đang giữ hoặc đã sử dụng (null nếu không có) |
| POST /api/bookings | Customer | Nhận venueId, slotIds, contactName, contactPhone, contactEmail và note. Trả 201; mã mới theo dạng `SG-YYYYMMDD-NNNN` (ngày tạo theo giờ Việt Nam, số thứ tự đệm tối thiểu 4 chữ số), mã cũ được giữ nguyên |
| DELETE /api/bookings/{id} | Customer | Xóa hẳn đơn `pending_payment` chưa tạo giao dịch, xóa dữ liệu liên quan và giải phóng các khung giờ; trả 204. Từ chối xóa nếu đơn đã có giao dịch thanh toán |
| PUT /api/bookings/{id}/checkout | Customer | Nhận services gồm serviceId và quantity, cùng voucherCode tùy chọn |
| POST /api/bookings/{id}/cancel | Customer | Nhận reason; đơn đã thanh toán hợp lệ sẽ chuyển `cancelled` và tạo refund `pending` để Admin xử lý |
| GET /api/customer/wishlist | Customer | Địa điểm yêu thích đang công khai |
| PUT, DELETE /api/customer/wishlist/{venueId} | Customer | Lưu hoặc bỏ lưu |
| POST /api/customer/reviews/{bookingId} | Customer | Nhận rating và comment. Chỉ dành cho đơn đã hoàn thành của người gọi |
| POST /api/payments/vnpay/{bookingId} | Customer | Khởi tạo hoặc tái sử dụng payment, trả URL Sandbox |
| GET /api/payments/vnpay/ipn | VNPay | Xác minh HMAC và xử lý IPN idempotent |
| GET /api/host/dashboard | Host | Thống kê tài nguyên thuộc chủ sân |
| GET /api/host/revenue | Host | Sáu tháng doanh thu của các địa điểm sở hữu |
| GET, POST /api/host/venues | Host | Liệt kê hoặc tạo địa điểm bản nháp |
| PUT /api/host/venues/{id} | Host | Sửa địa điểm draft hoặc rejected thuộc sở hữu |
| PUT /api/host/venues/{id}/status | Host | Tạm ngưng/mở lại địa điểm thuộc sở hữu; chỉ chuyển approved ↔ suspended |
| POST /api/host/venues/{id}/submit | Host | Gửi địa điểm thuộc sở hữu để xét duyệt |
| GET, POST /api/host/venues/{venueId}/courts | Host | Xem hoặc tạo sân thuộc địa điểm sở hữu |
| PUT /api/host/venues/{venueId}/courts/{courtId} | Host | Chỉnh sửa sân |
| GET /api/host/courts/{courtId}/schedules | Host | Lịch hoạt động |
| PUT /api/host/courts/{courtId}/schedules/{day} | Host | Lưu lịch cho ngày trong tuần, 0 là Chủ nhật |
| GET, POST /api/host/courts/{courtId}/slots | Host | Liệt kê theo ngày hoặc tạo slot không trùng |
| PUT /api/host/courts/{courtId}/slots/{id}/blocked | Host | Khóa hoặc mở slot khả dụng |
| GET, POST /api/host/venues/{venueId}/services | Host | Liệt kê hoặc thêm dịch vụ |
| PUT /api/host/venues/{venueId}/services/{id} | Host | Chỉnh sửa dịch vụ |
| GET, POST /api/host/courts/{courtId}/pricing | Host | Liệt kê hoặc thêm quy tắc giá |
| PUT /api/host/courts/{courtId}/pricing/{id} | Host | Chỉnh sửa quy tắc giá |
| GET /api/host/bookings?page=1.. | Host | Tối đa 30 đơn mỗi trang của địa điểm thuộc sở hữu; trạng thái được chuẩn hóa theo hạn thanh toán và thời gian kết thúc sân khi đọc |
| GET /api/host/services | Host | Dịch vụ của toàn bộ địa điểm thuộc sở hữu |
| DELETE /api/host/venues/{venueId}/services/{id} | Host | Xóa dịch vụ thuộc địa điểm sở hữu |
| GET /api/host/pricing | Host | Quy tắc giá của các sân thuộc sở hữu |
| DELETE /api/host/courts/{courtId}/pricing/{id} | Host | Xóa quy tắc giá của sân thuộc sở hữu |
| GET /api/host/calendar?from=...&to=... | Host | Lịch slot thực tế tối đa 31 ngày của các sân thuộc sở hữu |
| GET /api/host/notifications | Host | Thông báo phát sinh từ booking, review và trạng thái địa điểm sở hữu; nếu bảng thông báo lưu trữ chưa được migrate, vẫn trả booking/review |
| GET /api/host/reviews | Host | Đánh giá trên địa điểm thuộc sở hữu |
| PUT /api/host/reviews/{id}/reply | Host | Trả lời đánh giá đang hiển thị |
| GET /api/admin/dashboard | Admin | Thống kê toàn hệ thống |
| GET /api/admin/overview?days=7..30 | Admin | KPI theo ngày/tháng, xu hướng ngày, tỷ lệ đơn theo môn và danh sách đơn mới/hoàn tiền/duyệt sân/đánh giá cần xem xét |
| GET /api/admin/revenue | Admin | Sáu tháng doanh thu toàn hệ thống |
| GET /api/admin/reports?from=YYYY-MM-DD&to=YYYY-MM-DD&venueId=&sportId=&status=&voucherCode= | Admin | Đối soát giá trị đặt sân, voucher, hoàn tiền, thực nhận, hủy/hết hạn; xếp hạng doanh thu/lấp đầy, giờ cao điểm và hiệu quả voucher (khoảng tối đa 366 ngày) |
| GET /api/admin/venues | Admin | Danh sách chờ duyệt, tùy chọn pendingOnly và page |
| GET /api/admin/venues/{id}/review-details | Admin | Hồ sơ xét duyệt gồm thông tin địa điểm, chủ sân, ảnh, tiện ích, dịch vụ và toàn bộ sân con |
| POST /api/admin/venues/{id}/review | Admin | approve cần ít nhất một sân con và môn thể thao đang hoạt động; từ chối nhận reason bắt buộc để Host bổ sung |
| GET /api/admin/records/{resource} | Admin | Trang dữ liệu users, courts, sports, bookings, payments, reconciliation, vouchers, reviews hoặc refunds; bản ghi payments/reconciliation kèm `bookingCode` chính thức của booking liên kết |
| GET /api/admin/bookings/{id} | Admin | Chi tiết đơn gồm địa điểm, voucher, slot, dịch vụ, trạng thái thanh toán và yêu cầu hoàn tiền |
| POST /api/admin/bookings/{bookingId}/refunds/{refundId}/process | Admin | Gửi yêu cầu hoàn toàn bộ qua VNPay; chỉ responseCode=00 và transactionStatus=00 mới chuyển refund sang `success` và payment sang `refunded`; trạng thái đang xử lý trả 202 |
| PUT /api/admin/users/{id}/active | Admin | Bật hoặc tắt tài khoản Customer và Host |
| PUT /api/admin/reviews/{id}/visibility | Admin | Ẩn hoặc hiện đánh giá |
| GET, POST /api/host/vouchers | Host | Danh sách và tạo voucher của địa điểm sở hữu |
| PUT /api/host/vouchers/{id}/active | Host | Bật/tắt voucher của địa điểm sở hữu |
| GET, POST /api/admin/vouchers | Admin | Danh sách và tạo voucher toàn hệ thống hoặc theo địa điểm |
| PUT /api/admin/vouchers/{id}/active | Admin | Bật/tắt voucher |
| GET /WeatherForecast | Công khai | Endpoint mẫu từ template, Leader phụ trách |

Danh sách địa điểm hỗ trợ `search`, `sportId`, `district`, `minPrice`, `maxPrice`, `indoor`, `amenityId`, `sort`, `page` và `pageSize`. Các giá trị sort là `name`, `price-asc`, `price-desc`. Giá lọc theo sân khớp điều kiện, giá đặt theo slot trong database.

Auth dùng JWT Bearer của dự án Supabase và role từ profile đang hoạt động. Các API ghi booking trả JSON của RPC sau khi lọc lỗi đã biết thành Problem Details. API đọc booking chọn dữ liệu theo Customer ID từ token.

VNPay IPN trả `RspCode` và `Message` theo hợp đồng của gateway. Return URL trỏ về trang lịch sử đặt sân, nơi giao diện đọc trạng thái thực tế từ backend. [Đặc tả VNPay PAY](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html)

## Đầu vào và kết quả

Các route trên đều hiện diện trong source. OpenAPI JSON là nguồn kiểm tra schema request theo từng HTTP method. ID route là GUID trừ `day` và `resource`. Route quản lý danh sách hỗ trợ `page` khi được khai báo trong OpenAPI. Body JSON dùng camelCase. GET và các thao tác logout/submit/start payment không cần body.

| Nhóm · Owner | Request và response | Phụ thuộc DB |
| --- | --- | --- |
| Health · Leader | Health trả success/application/framework/status/timestamp; database health thêm database/totalTables, lỗi 503 | information_schema |
| Catalog · Member 2 | Query/filter theo mô tả trên. Sports/slots trả mảng; venue list trả items/total/page/pageSize; detail gộp courts/amenities/images/services/reviews | venues, courts, sports, court_slots, reviews và danh mục con |
| Booking · Member 3 | List trả items/page/pageSize. Create trả snapshot RPC và Location. Detail trả giá, slot, dịch vụ, trạng thái. Hủy nhận reason và trả kết quả RPC | bookings, booking_items, court_slots, booking_services; create_booking, cancel_booking |
| Payment · Member 4 | Checkout nhận services/voucherCode và trả JSON RPC. Start trả paymentUrl/transactionRef/expiresAt. IPN dùng query vnp_* đã ký, trả RspCode/Message | payments, bookings, vouchers, voucher_usages; update_booking_checkout, initiate_payment, confirm_booking_payment |
| Account · Member 5 | Auth theo bảng trên. Me/profile trả id/fullName/phone/avatarUrl/role/isActive. Wishlist trả mảng hoặc 204. Review nhận rating/comment, tạo trả id | Supabase Auth, profiles, wishlists, reviews, bookings |
| Host · Member 6 | Venue tạo nhận name/slug/address/district. Sửa nhận name/address/district/description/coverImage. Court nhận name/sportId/capacity/indoor/basePrice/active. Schedule nhận opens/closes/slotDuration/active. Slot nhận starts/ends/price hoặc blocked/reason. Pricing nhận name/dayOfWeek/starts/ends/price/priority/effectiveFrom/effectiveTo/active. Service nhận name/description/price/unit/active. Review reply nhận reply. Các thao tác tài nguyên con trả id; danh sách trả mảng | venues, courts, court_schedules, court_slots, pricing_rules, services, bookings, reviews |

### Bộ lọc trang Host · Giá & khung giờ

- `GET /api/host/venues?page=N` trả các sân chính thuộc Host; `GET /api/host/venues/{venueId}/courts` chỉ trả sân con của sân chính đó.
- `GET /api/host/pricing` yêu cầu `venueId`; nhận thêm `courtId`, `dayOfWeek` (0 Chủ nhật đến 6 Thứ 7) và `status` (`open` hoặc `closed`). Quy tắc `day_of_week IS NULL` áp dụng mọi ngày và vẫn được đưa vào kết quả khi lọc một thứ cụ thể.
- `GET /api/host/schedules` yêu cầu `venueId`; nhận thêm `courtId` và `dayOfWeek`, trả giờ mở cửa, `basePrice` và cờ `hasPricingRules` theo từng sân con. UI dùng lịch mở cửa/giá cơ sở để hiển thị sân chưa có quy tắc giá riêng; không ghi các dòng dự phòng này thành `pricing_rules`.
- `GET /api/host/calendar` yêu cầu `from`, `to`, `venueId`; nhận thêm `courtId`, `dayOfWeek` và `status` (`available`, `booked`, `held`, `blocked`, `not_open`). Response bao gồm `venueId`, `courtId`, giờ, giá, trạng thái, `bookingId`, `customerId`, tên khách và thông tin đơn tối thiểu khi có. `not_open` được dựng từ khoảng thời gian không có slot bán; giao diện gộp theo ô một giờ.
- POST/PUT/DELETE quy tắc giá tiếp tục nhận `courtId` trên route và `dayOfWeek` trong payload; `venueId` query tùy chọn giúp backend kiểm tra sân con thuộc đúng sân chính.
- Host UI không gọi danh sách giá hoặc lịch nếu chưa chọn sân chính. Khi chọn một sân con, API nhận `courtId` và chỉ trả dữ liệu sân đó.
| Admin · Member 7 | Review venue nhận approve/reason và trả venue; review details trả hồ sơ đầy đủ; active/visibility nhận active/visible và trả 204. Records trả mảng theo resource/page. Danh sách venue có pendingOnly/page | profiles, venues, courts, sports, amenities, venue_amenities, venue_images, services, bookings, payments, vouchers, reviews, refunds |
| Dashboard/revenue · Host/Admin | Dashboard trả venues/courts/bookings/successfulPayments; revenue trả mảng month/revenue/transactions | venues, courts, bookings, payments |
| Voucher · Host/Admin | Tạo nhận venueId/code/name/discountType/discountValue/startsAt/expiresAt/minOrderAmount/maxDiscount/usageLimit/perUserLimit, trả 201 và id. Toggle nhận active và trả 204 | vouchers, venues |

Status chung cho route bảo vệ là 401 khi thiếu hoặc sai token và 403 khi sai role. Validation trả 400. Tài nguyên không thấy hoặc ngoài phạm vi thường trả 404 hoặc mảng rỗng cho danh sách. Xung đột slot, mã trùng và booking hết hạn có thể trả 409. Voucher không hợp lệ khi checkout trả 422. Lỗi RPC nghiệp vụ đã ánh xạ dùng mã trong `ProblemDetails.title`, ví dụ `SLOT_NOT_AVAILABLE`, `BOOKING_EXPIRED` và `INVALID_VOUCHER`. IPN dùng mã riêng của VNPay.

Refund toàn bộ qua VNPay Sandbox dùng endpoint Admin ở trên. Hủy đơn đã thanh toán giữ booking ở trạng thái `cancelled`; refund chỉ chuyển `pending` sang `success` và payment sang `refunded` khi phản hồi có chữ ký hợp lệ, `responseCode=00` và `transactionStatus=00`. Trạng thái đang xử lý không được coi là hoàn tất. Cần cấu hình `VNP_API_URL` thành `https://sandbox.vnpayment.vn/merchant_webapi/api/transaction`. Hoàn từng phần và truy vấn trạng thái refund đang xử lý chưa được triển khai. [Module Ownership](MODULE_OWNERSHIP.md)

### Gợi ý trang chủ

`GET /api/recommendations` nhận Bearer token tùy chọn, trả `{ items, total }` với tối đa 6 VenueSummary và tổng số địa điểm công khai có sân con và môn hoạt động. Phản hồi không lưu cache. Token không hợp lệ trả 401 để client làm mới phiên.

- Chỉ tính đơn `confirmed` và `completed`. Chỉ dùng đánh giá công khai. Thứ tự theo đánh giá là điểm trung bình giảm dần, sau đó số lượt đánh giá giảm dần, sân chưa có đánh giá xếp cuối nhóm.
- Guest và tài khoản không có đơn hợp lệ lẫn sân yêu thích xếp theo đánh giá, sau đó theo tổng số đơn hợp lệ toàn hệ thống giảm dần.
- Khách có sân yêu thích nhưng chưa có đơn hợp lệ xem sân yêu thích trước, sau đó là sân phổ biến theo tổng số đơn hợp lệ giảm dần rồi theo đánh giá.
- Khách có đơn hợp lệ xem địa điểm đã đặt trước, theo số đơn cá nhân giảm dần rồi thời điểm tạo đơn mới nhất. Tiếp theo là sân yêu thích, sân cùng môn từng đặt, cuối cùng là các sân còn lại theo đánh giá.
- Trong nhóm yêu thích của chính khách, ưu tiên lần lưu mới nhất rồi xét đánh giá. Trong nhóm cùng môn, đếm mỗi đơn một lần cho từng môn của sân con đã đặt. Ưu tiên môn có nhiều đơn hơn, rồi lần đặt mới nhất, rồi ID môn tăng dần. Các sân cùng mức ưu tiên môn xếp theo đánh giá.
- Mỗi địa điểm chỉ xuất hiện một lần ở nhóm ưu tiên cao nhất. Nếu vẫn hòa thì xếp theo ID địa điểm tăng dần. Trả đủ 6 địa điểm khi có đủ sân hợp lệ.

Chạy `node Back-end/tests/recommendations.mjs` với Docker để kiểm tra truy vấn bằng PostgreSQL 17 độc lập.

### Tổng lượt đặt theo địa điểm

Các API recommendations, catalog/venues, catalog/venues/{id} và customer/wishlist trả bookingCount cho từng địa điểm. Tổng này tính mỗi đơn confirmed hoặc completed một lần, gồm mọi khách hàng và toàn bộ thời gian, độc lập với bộ lọc tìm sân và số khung giờ.
