# Triển khai SportGo

Với hai service hiện tại, chỉ cần cập nhật Render CORS, cấu hình lại Vercel trên snapshot mới rồi triển khai lại. Database health Render đã đạt 200 với 23 bảng. Xem [audit cloud](DEPLOYMENT_TEST_REPORT.md).
1. Trên Supabase mở project hiện tại → Connect → Session pooler. Lấy host, port, database và username. Lấy URL và publishable key theo hướng dẫn Supabase.
2. Đưa snapshot đã review lên nhánh main. Trên Render chọn New → Web Service → Git Provider → repo, hoặc New → Blueprint khi chưa có service. Điền [Render Settings](RENDER_SETTINGS.md) và ba biến bắt buộc trong Environment. Nhấn Deploy. Mở Logs nếu tiến trình không start.
3. Mở URL Render HTTPS, thử /api/health và /api/health/database. Database dự kiến connected và 23 bảng public. Chép origin Render.
4. Trên Vercel chọn Add New → Project → Import repo. Chọn root frontend, preset Other và Node 22.x. Thêm SPORTGO_API_URL trong Production trước khi nhấn Deploy. Xem [Vercel Settings](VERCEL_SETTINGS.md).
5. Chép origin Production Vercel vào Render → Environment → Cors__AllowedOrigins__0. Áp dụng và redeploy Render. Chờ health hoạt động rồi thử catalog và login.
6. Trong Supabase → Authentication → URL Configuration, đặt Site URL thành URL thật của frontend và rà soát redirect URLs/email templates của project. Kiểm thử xác nhận email theo quy trình QA đã duyệt.
7. Chỉ khi đã có Merchant Sandbox và được duyệt kiểm thử, cấu hình Return/IPN như bảng biến môi trường. Hoàn thành [checklist](DEPLOYMENT_CHECKLIST.md).

Dùng GitHub làm nguồn triển khai. Vercel đọc bản commit đã push và Render đọc nhánh đã chọn. Các file deployment mới trong workspace cần review trước khi xuất bản. [Render Blueprint](https://render.com/docs/blueprint-spec) · [Vercel build](https://vercel.com/docs/builds/configure-a-build) · [Supabase Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
