# Biến môi trường
| Host | Key | Giá trị / nguồn | Required | Secret |
| --- | --- | --- | --- | --- |
| Render | ConnectionStrings__DefaultConnection | Chuỗi Npgsql từ Session pooler và mật khẩu DB, xem Supabase Settings | Trước deploy | Có |
| Render | Supabase__Url | https://PROJECT_REF.supabase.co từ Connect hoặc Data API | Trước deploy | Không |
| Render | Supabase__PublishableKey | Publishable key từ Settings → API Keys | Trước deploy | Public |
| Render | ASPNETCORE_ENVIRONMENT | Production, mặc định từ Dockerfile | Đã đặt | Không |
| Render | PORT | Render cấp | Tự động | Không |
| Render | Database__RootCertificate | Đường dẫn CA thay thế trong image; mặc định dùng CA đóng gói | Optional | Không |
| Render | Cors__AllowedOrigins__0 | https://sportgo-five.vercel.app | Cần cập nhật service hiện có | Public |
| Render | VnPay__TmnCode | Mã Merchant Sandbox | Khi bật VNPay | Theo chính sách merchant |
| Render | VnPay__HashSecret | Secret từ Merchant Sandbox | Khi bật VNPay | Có |
| Render | VnPay__Url | https://sandbox.vnpayment.vn/paymentv2/vpcpay.html | Khi bật VNPay | Không |
| Render | VnPay__ReturnUrl | https://sportgo-five.vercel.app/booking-history.html | Khi bật VNPay | Không |
| Vercel | SPORTGO_API_URL | https://sportgo-final-project.onrender.com | Production; Preview tùy cấu hình | Public |

Đăng ký IPN với VNPay theo URL https://sportgo-final-project.onrender.com/api/payments/vnpay/ipn. Return phục vụ giao diện, IPN xác minh chữ ký và gọi RPC cập nhật payment. Khi thiếu Merchant, luồng khởi tạo trả 503. Thiết lập Development ở Back-end/.env hoặc User Secrets. DATABASE_URL là fallback URI; Production ưu tiên ConnectionStrings__DefaultConnection. App xác minh JWT từ Supabase JWKS, không dùng Jwt__Secret hoặc Supabase service key. Không có Email__, Storage__, Maps hoặc AI runtime options. [Đặc tả VNPay](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html)
