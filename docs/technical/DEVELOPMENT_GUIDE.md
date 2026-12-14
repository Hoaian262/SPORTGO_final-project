# Thiết lập phát triển

Sau khi Leader công bố nhánh tích hợp, clone nhánh đó, cài .NET SDK 10 và kiểm tra bằng `dotnet --version`. Từ thư mục repo, nối thông tin Supabase theo `SportGo_project/Back-end/.env.example` vào file `Back-end/.env` được ignore. Nhận cấu hình riêng qua kênh của nhóm. Dự án dùng Supabase hiện có, không cần cài PostgreSQL Server local. Node.js chỉ cần cho script QA.

```powershell
dotnet restore SportGo_project/Back-end/SportGo.Api
dotnet build SportGo_project/Back-end/SportGo.Api --no-restore
dotnet run --project SportGo_project/Back-end/SportGo.Api --launch-profile http
```

- Health và database health nằm dưới `http://localhost:5292/api/health`. Kết quả database dự kiến `connected` với 23 bảng public.
- Swagger ở `http://localhost:5292/swagger` trong Development. JSON ở `/swagger/v1/swagger.json`. Với route cần quyền, dùng công cụ HTTP và Bearer token của tài khoản test được cấp.
- Phục vụ `SportGo_project/Front-end` bằng Live Server hoặc HTTP static server cổng 5500. Các trang dùng ES modules nên cần HTTP. Mở `/index.html`, `/host/` hoặc `/admin/`.
- Đăng nhập qua `/profile.html` bằng tài khoản test được cấp. Dùng link trên profile đi tới portal để phiên vẫn nằm trong cùng tab và origin.
- Chạy `dotnet publish SportGo_project/Back-end/SportGo.Api -c Release` để kiểm build release. Kiểm tra CA dưới `publish/certs/`.
- Script `tests/test-concurrent-booking.js` có bước commit và cleanup fixture. Chỉ chạy trên DB test được duyệt. Kết quả chạy an toàn bằng rollback được ghi trong [Test Report](TEST_REPORT.md).
