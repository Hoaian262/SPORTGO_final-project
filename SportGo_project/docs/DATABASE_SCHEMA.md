# Lược đồ Supabase PostgreSQL

Đã xác minh 23 bảng public qua Session Pooler. Sơ đồ mô tả quan hệ nghiệp vụ của các bảng. Khóa chính dùng UUID cho các bảng giao dịch. Danh mục sport và amenity dùng ID số.

Audit catalog 08/12/2026 thấy 23/23 bảng public bật RLS, 39 khóa ngoại, 76 index, 27 policy và 14 trigger không nội bộ trong hai schema public/auth. Các RPC tạo đơn, cập nhật checkout, khởi tạo và xác nhận payment, hủy và giải phóng hết hạn đều không được anon/authenticated gọi trực tiếp.

`create_booking` khóa slot và đặt hạn 10 phút. `initiate_payment` hiện không kiểm tra điều kiện hold trong DB và nhánh tái sử dụng trả thiếu trường so với nhánh tạo mới. Backend hiện kiểm tra hold trong transaction trước khi gọi. `confirm_booking_payment` có nhánh số tiền sai, xử lý trùng và late reconciliation. `cancel_booking` có đường tạo refund record. `release_expired_bookings` dùng SKIP LOCKED. Migration `2026120801_booking_hold_and_payment.sql` đề xuất sửa giới hạn expiry và thống nhất payment initiation, chờ duyệt và kiểm thử staging.

```mermaid
erDiagram
    PROFILES ||--o{ VENUES : hosts
    SPORTS ||--o{ COURTS : classifies
    VENUES ||--o{ COURTS : contains
    VENUES ||--o{ VENUE_IMAGES : displays
    VENUES ||--o{ VENUE_AMENITIES : offers
    AMENITIES ||--o{ VENUE_AMENITIES : identifies
    COURTS ||--o{ COURT_SCHEDULES : opens
    COURTS ||--o{ PRICING_RULES : prices
    COURTS ||--o{ COURT_SLOTS : schedules
    VENUES ||--o{ SERVICES : offers
    PROFILES ||--o{ CARTS : owns
    CARTS ||--o{ CART_ITEMS : holds
    CARTS ||--o{ CART_SERVICES : selects
    COURT_SLOTS ||--o{ CART_ITEMS : references
    SERVICES ||--o{ CART_SERVICES : references
    PROFILES ||--o{ BOOKINGS : places
    VENUES ||--o{ BOOKINGS : serves
    BOOKINGS ||--o{ BOOKING_ITEMS : records
    COURT_SLOTS ||--o{ BOOKING_ITEMS : references
    BOOKINGS ||--o{ BOOKING_SERVICES : records
    SERVICES ||--o{ BOOKING_SERVICES : references
    BOOKINGS ||--o{ PAYMENTS : receives
    VOUCHERS ||--o{ VOUCHER_USAGES : tracks
    BOOKINGS ||--o{ VOUCHER_USAGES : reserves
    BOOKINGS ||--o| REVIEWS : receives
    PROFILES ||--o{ WISHLISTS : saves
    VENUES ||--o{ WISHLISTS : references
    BOOKINGS ||--o{ REFUNDS : requests
    PAYMENTS ||--o{ REFUNDS : references
```

`court_slots` có exclusion constraint cho khoảng thời gian cùng một sân, và ràng buộc giá trị held_by/held_until phù hợp với trạng thái. `booking_items` giữ snapshot giờ và giá. `reviews` có unique constraint theo booking. `wishlists` có khóa ghép customer_id và venue_id.

Các RPC tạo, cập nhật checkout, hủy và thanh toán hiện nhận UUID actor từ backend. Quyền thực thi RPC được giới hạn cho postgres và service_role. Chỉ áp dụng migration sau khi đã kiểm tra trên staging và được chấp thuận.
