# Bảo mật SportGo

Audit Foundation xác nhận tài khoản kết nối hiện tại có `rolbypassrls=true`, `rolsuper=false`. Dùng quyền hiện tại cho QA theo phạm vi được duyệt. Trước public deployment, chuẩn bị một LOGIN role riêng có `NOBYPASSRLS`, không sở hữu bảng, chỉ có CONNECT/USAGE và quyền trên bảng/cột và RPC đã kiểm kê. Kiểm thử sandbox PostgreSQL trên staging trước, vì bật role tối thiểu cần chính sách cho đúng principal hoặc RPC được bọc với search_path cố định để endpoint tiếp tục hoạt động. Rà soát mọi grant và thử lại 401/403/ownership trước khi chuyển cấu hình. Audit không tạo role hay cấp quyền.

Kiểm tra rollback đã chứng minh Customer khác không đọc booking fixture qua RLS và Host không sở hữu venue của Host khác. `authenticated` không có quyền UPDATE cột `role` hoặc `is_active`. Audit đọc source API xác nhận dùng tham số Dapper và kiểm tra ownership ở các route đã rà soát. Điều này không thay thế kiểm thử HTTP với JWT hợp lệ trên bản cuối.

- PostgreSQL sử dụng `VerifyFull`, CA Supabase và Session Pooler. Cấu hình TLS xác minh hostname và chuỗi tin cậy.
- JWT kiểm tra issuer, audience, signature ES256 và thời hạn. Role được đọc từ profile đang hoạt động. Profile API chỉ cập nhật họ tên và điện thoại.
- Dapper nhận tham số cho mọi dữ liệu từ request. Backend áp dụng phạm vi sở hữu dù tài khoản kết nối có thể bỏ qua RLS.
- Auth và nghiệp vụ có phản hồi lỗi theo HTTP status. Không trả thông tin exception hoặc connection string qua endpoint health.
- IPN chỉ nhận chữ ký hợp lệ cho Merchant đã cấu hình. RPC kiểm tra số tiền, xử lý callback trùng và đưa thanh toán muộn sang trạng thái cần đối soát.
- CORS lấy origin từ cấu hình. Các origin localhost ở cổng 5500 được dùng mặc định trong Development.
- Giữ các secrets trong cấu hình môi trường hoặc User Secrets. Access token còn hiệu lực đến hết hạn dù refresh token đã được thu hồi khi logout.
- Các hạng mục cần xác minh trước khi chạy công khai gồm quyền DB tối thiểu, rate limiting Auth, kiểm tra accessibility, theo dõi IPN và đối soát.
