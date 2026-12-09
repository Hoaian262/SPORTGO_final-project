# Supabase
- Site URL dự kiến: https://sportgo-five.vercel.app. Service Render hiện xác minh được 23 bảng qua Session Pooler. Kết nối local xác nhận hostname pooler trả bản ghi IPv4 và role kết nối có BYPASSRLS.
- Project → Connect → Session pooler. Dùng đúng host pooler, username có project ref và port 5432 từ kết quả Connect. Dùng mật khẩu database đã cấp. Không dùng mật khẩu ứng dụng hoặc publishable key làm DB password.
- Project → Settings → API Keys lấy publishable key. Project URL lấy tại Connect hoặc Settings → Data API. URL có dạng https://PROJECT_REF.supabase.co. Không đưa service-role key xuống browser.
- Mẫu Npgsql: `Host=POOLER_HOST;Port=5432;Database=postgres;Username=POOLER_USER;Password="YOUR_DB_PASSWORD";SSL Mode=VerifyFull;`. Dùng giá trị DB nguyên bản. Nếu password có dấu ngoặc kép, nhân đôi ký tự đó trong giá trị đặt trong ngoặc kép. Chuỗi URI trong Connect chỉ dùng để lấy các trường, không dán trực tiếp vào ConnectionStrings__DefaultConnection.
- CA công khai prod-ca-2021.crt đã đóng gói. Database__RootCertificate chỉ là path tới CA thay thế trong container, thường bỏ trống. Npgsql dùng pooling mặc định và VerifyFull. Timeout mặc định Npgsql áp dụng khi chưa ghi đè.
- Authentication → URL Configuration đặt Site URL thành frontend HTTPS thực tế. Luồng hiện tại không truyền redirect endpoint riêng. Email recovery gửi yêu cầu tới Auth nhưng frontend chưa có bộ xử lý phiên recovery từ liên kết. Xác minh email confirmation riêng trước công bố.
- Hệ thống có 23 bảng public, RLS và RPC hiện hữu. Startup không migrate/seed. Migration booking/payment chờ review staging. Audit trước ghi nhận tài khoản kết nối có BYPASSRLS; cần duyệt và nghiệm thu role tối thiểu cho public production.
- Ảnh dùng asset tĩnh hoặc URL HTTPS. Chưa có integration upload Supabase Storage trong code, nên không có bucket hoặc storage policy bắt buộc cho bản này.

[Supabase kết nối DB](https://supabase.com/docs/guides/database/connecting-to-postgres) · [API keys](https://supabase.com/docs/guides/api/api-keys) · [Auth redirects](https://supabase.com/docs/guides/auth/redirect-urls)
