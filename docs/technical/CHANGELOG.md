# Nhật ký thay đổi

## 15/12/2026 — Chuyển nút thu gọn sidebar Admin

- Đặt nút menu ba gạch bên trái logo trong sidebar Admin; giữ căn giữa ở trạng thái thu gọn và cập nhật cache version stylesheet.

## 15/12/2026 — Chuyển nút thu gọn sidebar Host

- Đảo vị trí hai phần tử trong đầu sidebar Host để nút menu ba gạch nằm bên trái logo; giữ bố cục sidebar thu gọn và tăng phiên bản cache stylesheet trên các trang Host.

## 15/12/2026 — Ghi nhận hủy ngay và chờ hoàn tiền

- Khi khách gửi yêu cầu hủy hợp lệ, lưu lý do vào yêu cầu và booking, chuyển booking sang `cancelled_refund_pending`, mở lại slot và tạo refund pending trong một transaction. Admin xử lý hoặc từ chối yêu cầu hoàn tiền.
- Tăng phiên bản import module checkout để trình duyệt tải thay đổi mới thay vì dùng JS đã cache.
- Thêm phản hồi lỗi migration chưa áp dụng, nhãn trạng thái hủy/hoàn tiền và mẫu email cho lúc đơn hủy và lúc hoàn tiền thành công.
- Thêm migrations `2026121602` cho email/thông báo hoàn tiền và `2026121603` để ghi nhận trạng thái hủy ngay khi khách gửi yêu cầu. Chưa áp dụng trên DB: môi trường không có Docker, `psql`, `docker/.env` hoặc cấu hình kết nối database.

## 08/12/2026

- Sửa xác minh TLS Npgsql bằng CA Supabase và tự động đọc DATABASE_URL ở môi trường local.
- Kiểm chứng TC16 với hai PostgreSQL session, bằng chứng khóa và dọn fixture.
- Bổ sung Supabase Auth, Catalog, booking Customer, wishlist, reviews và API VNPay Sandbox.
- Nối các trang Customer với API thật. Bổ sung dashboard và xét duyệt địa điểm cho Host và Admin.
- Tạo Dockerfile, hướng dẫn Render/Vercel và migration đề xuất cho hạn giữ slot.
