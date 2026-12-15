# SportGo – Kiểm tra bảo mật ngày 15/12/2026

Phạm vi gồm mã nguồn tại `dfe3b8f`, bản build frontend và Docker local. Đây là kết quả kiểm tra phòng thủ theo phạm vi bên dưới. Chưa xác nhận mức độ an toàn của hệ thống production.

## Kết quả thực thi

| Kiểm tra | Kết quả | Giới hạn |
|---|---|---|
| `node scripts/check-secrets.mjs` | 263 đường dẫn, không có cảnh báo theo mẫu | Không bao gồm lịch sử Git, bí mật của nhà cung cấp hay mọi định dạng khóa |
| `node --test docker/api-session.test.mjs` | 4/4 đạt | Kiểm tra đường dẫn API, dùng chung lần refresh, đăng xuất và chuyển tài khoản khi đang refresh với phản hồi giả lập |
| `node docker/smoke.mjs` | Đăng nhập Customer, Host, Admin, đăng ký và xác nhận qua Mailpit thành công | Tạo tài khoản thử, thư và các đơn đã hủy trong Docker |
| Phân quyền trong smoke test | Customer nhận 403 khi gọi dashboard Host và Admin | Chưa bao phủ toàn bộ thao tác và quyền trên từng đối tượng |
| Đặt sân trong smoke test | Checkout, giữ voucher, hủy và gửi thư thành công. Hai khách đồng thời nhận một 201 và một 409 | Một lần chạy trên dữ liệu mẫu, chưa kiểm thử tải |
| NuGet có tính cả phụ thuộc gián tiếp và npm audit --omit=dev trong Back-end | Không có cảnh báo đã biết tại thời điểm kiểm tra | Chưa bao gồm image Docker, runtime và các thư viện CDN |
| Build frontend và scripts/check-frontend.mjs | 27 trang đạt, không thấy phần mở rộng ngoài danh sách tài nguyên tĩnh trong dist | Kiểm tra cấu trúc và liên kết, chưa đánh giá toàn bộ hành vi trong trình duyệt |

## Các điểm cần ưu tiên

1. **Bảo vệ phiên đăng nhập.** Front-end/JS/api.js lưu phiên gồm token trong sessionStorage. JavaScript cùng origin đọc được dữ liệu này. Nếu có lỗi XSS, phiên có thể bị lộ. Chưa có bằng chứng XSS hay mất token. Đề nghị Leader đánh giá mô hình phiên phía máy chủ với cookie HttpOnly, Secure, chính sách SameSite phù hợp và bảo vệ CSRF. Cần kiểm tra lại luồng xác thực liên miền trước khi thay đổi. Tham khảo [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).
2. **Chính sách trình duyệt.** Phản hồi HEAD trang chủ Docker không có Content-Security-Policy, X-Content-Type-Options, Referrer-Policy hoặc X-Frame-Options. Front-end/vercel.json chưa khai báo header tương ứng. Cần xác minh phản hồi HTTPS thực tế trên production. Nên thử CSP ở chế độ Report-Only trên staging, kiểm tra script nội tuyến, CDN, đăng nhập và thanh toán trước khi áp dụng. Xem xét frame-ancestors, nosniff và chính sách referrer. Tham khảo [OWASP HTTP Headers](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html).
3. **Xác nhận giới hạn yêu cầu.** Chưa thấy middleware giới hạn tần suất trong Program.cs. Chưa xác minh chính sách tại nhà cung cấp danh tính và lớp proxy. Kiểm tra cấu hình đăng nhập, đăng ký, khôi phục mật khẩu và giám sát cảnh báo trước khi quyết định bổ sung. Tham khảo [OWASP Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html).

## Kiểm soát ghi nhận từ mã nguồn

- SupabaseAuthentication.cs cấu hình kiểm tra chữ ký, thuật toán, issuer, audience, thời hạn và hồ sơ đang hoạt động. Vai trò được kiểm tra qua policy.
- Program.cs dùng danh sách origin cho CORS và chỉ bật Swagger trong Development. Cần đối chiếu danh sách origin thực tế trên Render.
- DatabaseConfiguration.cs dùng VerifyFull ngoài chế độ Docker development. VnPayService.cs dùng FixedTimeEquals khi so sánh chữ ký. Chưa chạy giao dịch thật.

## Phần chưa xác minh

Cần đối chiếu cấu hình thực tế của Vercel, Render, Supabase, chính sách RLS, quyền dữ liệu giữa các tài khoản cùng vai trò, sao lưu và khôi phục, nhật ký truy cập, thu hồi phiên phía máy chủ và luồng callback thanh toán trên môi trường thử nghiệm. Không thực hiện kiểm thử xâm nhập hoặc gửi tải tới production.
