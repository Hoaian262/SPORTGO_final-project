# Kiến trúc SportGo

Mỗi trang đã tích hợp nạp `JS/api.js` rồi module của trang. `live-pages.js` giữ tiện ích và context dùng chung. Host/Admin tách handler riêng, dùng chung logic dashboard, voucher và danh sách địa điểm qua `staff-module.js`. Các controller và hợp đồng HTTP giữ nguyên ngoài đổi tên schema DTO review để Swagger dựng lại được.

```mermaid
flowchart LR
  Browser[Frontend HTML CSS JavaScript] -->|REST và JWT| Api[ASP.NET Core 10]
  Api -->|Auth API và JWKS| Auth[Supabase Auth]
  Api -->|Npgsql VerifyFull và Dapper| Db[Supabase PostgreSQL]
  Browser -->|URL thanh toán có chữ ký| Pay[VNPay Sandbox]
  Pay -->|IPN có chữ ký| Api
  Pay -->|Return URL| Browser
```

- Controller xử lý HTTP và xác thực đầu vào. Service chuyển đổi hợp đồng nghiệp vụ hoặc gọi nhà cung cấp. Repository dùng truy vấn tham số và kết nối riêng theo thao tác từ pool.
- PostgreSQL khóa slot khi tạo booking. Checkout và hủy gọi các RPC gốc. IPN xác minh chữ ký rồi gửi giao dịch và số tiền vào RPC xác nhận.
- API xác thực ES256 theo JWKS, đọc role và trạng thái profile từ database. Customer truy cập booking từ định danh token. Host chỉ quản lý địa điểm sở hữu. Admin xử lý xét duyệt.
- Website lưu token theo tab và tải lại dữ liệu đặt sân từ API. Tình trạng triển khai và giới hạn ghi trong [Implementation Status](IMPLEMENTATION_STATUS.md).
