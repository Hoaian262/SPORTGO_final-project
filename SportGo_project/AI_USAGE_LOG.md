# Nhật ký sử dụng AI

## 12/12/2026 — Tinh gọn xuất báo cáo và bổ sung Cài đặt tài khoản Admin

- **Công cụ** Codex.
- **Yêu cầu** Chỉ giữ một nút xuất báo cáo mở lựa chọn định dạng; xây dựng màn cài đặt tài khoản theo mẫu quản trị thực tế.
- **Thay đổi** Đưa CSV/Excel/PDF vào menu Xuất dữ liệu ở đầu báo cáo. Thêm màn Admin gồm hồ sơ (tên/điện thoại/URL avatar HTTPS), email và vai trò chỉ đọc, đổi mật khẩu có xác nhận, trạng thái phiên hiện tại và đăng xuất; API lưu URL avatar vào `profiles.avatar_url`. Ghi chú rõ phiên khác và tùy chỉnh thông báo/giao diện chưa được API hỗ trợ.
- **Xác minh** `node --check` cho các module báo cáo, cài đặt Admin, Staff và portal layout thành công; API build thành công (cảnh báo NU1903 dependency đã tồn tại); chưa kiểm thử trình duyệt.

## 12/12/2026 — Xây dựng Báo cáo & đối soát Admin

- **Công cụ** Codex.
- **Yêu cầu** Báo cáo theo khoảng thời gian/cơ sở/môn/trạng thái/voucher, đối soát tài chính, bảng hiệu suất và xuất CSV/Excel/PDF.
- **Thay đổi** Thêm endpoint `admin/reports`, truy vấn tổng giá trị đơn/giảm giá/hoàn tiền/thực nhận/tỷ lệ hủy-hết hạn, top cơ sở theo doanh thu/lấp đầy, giờ đặt cao điểm và hiệu quả voucher. Tách giao diện báo cáo Admin với kỳ tùy chọn/tháng/quý và xuất CSV, Excel-compatible XLS, PDF qua hộp thoại in.
- **Xác minh** `node --check` cho module báo cáo và module Admin thành công; `dotnet build` thành công (còn cảnh báo NU1903 đã có trên dependency Microsoft.Bcl.Cryptography 10.0.2); chưa truy vấn trực tiếp dữ liệu database.

## 12/12/2026 — Điều chỉnh Tổng quan Admin thành dashboard vận hành

- **Công cụ** Codex.
- **Yêu cầu** Thêm KPI doanh thu/đơn/sân/người dùng/hàng đợi, xu hướng ngắn hạn, cơ cấu thể thao và danh sách việc cần xử lý.
- **Thay đổi** Bổ sung API `admin/overview` lấy số liệu thật từ bookings/payments/profiles/courts/refunds/venues/reviews; dashboard có KPI theo ngày/tháng, biểu đồ 7/14/30 ngày chuyển giữa doanh thu và đơn, tỷ lệ đơn theo môn, cùng danh sách đơn mới, hoàn tiền, sân chờ duyệt và đánh giá chưa hiển thị; nút mở các màn xử lý tương ứng.
- **Xác minh** Kiểm tra cú pháp JavaScript, build API và diff.

## 12/12/2026 — Hoàn thiện luồng Host đăng ký và Admin duyệt địa điểm

- **Công cụ** Codex.
- **Yêu cầu** Host gửi địa điểm mới để Admin xem đầy đủ hồ sơ, duyệt công khai hoặc gửi lý do yêu cầu bổ sung; Host chỉnh sửa và gửi lại.
- **Thay đổi** Bổ sung API hồ sơ duyệt gồm thông tin địa điểm/chủ sân/ảnh/tiện ích/dịch vụ/tất cả sân con; thông báo yêu cầu duyệt mới trên Tổng quan Admin và mở bộ lọc trạng thái chờ duyệt; yêu cầu Admin mở hồ sơ trước khi quyết định; chỉ duyệt khi có ít nhất một sân và môn thể thao đang hoạt động; sửa thứ tự ánh xạ Dapper của danh sách và dùng DTO đúng số trường cho API tạo/gửi duyệt/cập nhật để tránh lỗi 500; nút gửi yêu cầu bổ sung lưu lý do; Host nhận lý do trong thông báo/hồ sơ, chỉnh sửa tên/địa chỉ/mô tả/ảnh và gửi xét duyệt lại; địa điểm được duyệt tiếp tục hiển thị qua quy tắc danh mục công khai hiện có.
- **Xác minh** Kiểm tra cú pháp JavaScript, biên dịch API và rà soát diff.

## 11/12/2026 — Luồng hoàn tiền đơn đặt sân Admin

- **Công cụ** Codex.
- **Yêu cầu** Xây dựng luồng để Admin rà soát đơn đã hủy nhưng đã thanh toán, gửi hoàn tiền và chỉ chuyển trạng thái sang đã hoàn tiền khi gateway xác nhận.
- **Thay đổi** Bổ sung lời gọi VNPay Refund Sandbox có xác minh chữ ký response; API Admin chỉ cho xử lý đơn cancelled/payment success/provider VNPay, hoàn toàn bộ theo refund record; khi gateway báo đang xử lý giữ nguyên trạng thái, khi xác nhận thành công cập nhật refund/payment/booking; thêm thao tác xác nhận trong chi tiết đơn và cập nhật hợp đồng API.
- **Giới hạn** Chưa triển khai truy vấn tình trạng yêu cầu refund đang xử lý; cần cấu hình `VNP_API_URL` trỏ merchant transaction API VNPay Sandbox.
- **Xác minh** Biên dịch API và rà soát diff.

## 10/12/2026 — Duy trì phiên Admin trên header trang chủ

- **Công cụ** Codex.
- **Yêu cầu** Giữ trạng thái đăng nhập khi điều hướng về trang chủ và thêm lối vào Quản trị SportGo trong menu Tài khoản.
- **Thay đổi** Header trang chủ xác minh phiên hiện có và hiển thị menu tài khoản theo vai trò; menu xổ xuống của dashboard Admin có liên kết Quản trị SportGo.
- **Xác minh** Kiểm tra cú pháp JavaScript và `git diff --check`.

## 10/12/2026 — Bổ sung dữ liệu và cảnh báo Tổng quan Admin

- **Công cụ** Codex.
- **Yêu cầu** Hiển thị chủ sân cùng sân thể thao, bỏ mục chủ sân riêng, thêm biểu đồ doanh thu và lối tắt thông báo đơn hủy/yêu cầu hoàn tiền.
- **Thay đổi** Bổ sung tên chủ sân vào API danh sách địa điểm; thêm biểu đồ doanh thu sáu tháng và endpoint tổng hợp đơn hủy/yêu cầu hoàn tiền đang cần chú ý; các thông báo mở đúng danh sách Admin, đơn hủy mở chi tiết đơn.
- **Xác minh** Kiểm tra cú pháp JavaScript, build API và `git diff --check`.

## 10/12/2026 — Hoàn thiện dashboard Admin

- **Công cụ** Codex.
- **Yêu cầu** Gộp quản lý sân vào mục địa điểm, đổi tên thành “Sân thể thao”, bổ sung xem chi tiết đơn đặt sân và bỏ mục Thanh toán, Đối soát.
- **Thay đổi** Danh sách sân theo từng địa điểm có thể mở rộng; thêm API và hộp thoại chi tiết đơn gồm thông tin khách, khung giờ, dịch vụ, tổng tiền và giao dịch liên quan; gỡ Thanh toán và Đối soát khỏi menu và bộ chọn dữ liệu Admin.
- **Xác minh** Cú pháp các module JavaScript hợp lệ, `dotnet msbuild /t:Compile` thành công, `git diff --check` sạch trên các tệp của tác vụ.

## 08/12/2026 — Ổn định Foundation và bàn giao

- **Công cụ** Codex.
- **Thay đổi** Khôi phục OpenAPI, tách JavaScript theo chủ module, kiểm tra TLS, quyền DB, CORS, Release và chuẩn hóa tài liệu nhóm.
- **Xác minh** Xem `docs/TEST_REPORT.md`. Nhánh tích hợp, clean clone và deployment chờ Leader.

## 08/12/2026 — Backend và kiểm thử SportGo

- **Công cụ** Codex.
- **Thay đổi** Cấu hình Npgsql VerifyFull, TC16, Supabase Auth, danh mục và API Customer.
- **Xác minh** Kết quả build, health, concurrency, Auth và Catalog ghi trong `docs/TEST_REPORT.md`.

## 27/11/2026 — Tích hợp hero trang chủ

- **Công cụ** Codex.
- **Yêu cầu** Tích hợp bốn tệp hero do người dùng cung cấp vào SportGo.
- **Thay đổi** Gắn đoạn HTML vào trang chủ, thêm tài nguyên CSS và JavaScript, lấy số địa điểm và số môn từ dữ liệu sân mẫu.
- **Xác minh** Kiểm tra cú pháp JavaScript và vị trí nạp tài nguyên. Thành viên dự án xác nhận giao diện trước khi gộp.
## 10/12/2026 — Quản lý tài khoản Admin

- **Công cụ** Codex.
- **Yêu cầu** Bổ sung chức năng thêm và xóa tài khoản trong quản trị Admin.
- **Thay đổi** Thêm form tạo tài khoản khách hàng/chủ sân, nút xóa có xác nhận, endpoint Admin dùng Supabase Auth Admin API và ghi hồ sơ tương ứng; tài khoản quản trị bị bảo vệ, tài khoản còn liên kết dữ liệu được báo không thể xóa.
- **Xác minh** Kiểm tra cú pháp JavaScript, build API và diff sau khi hoàn tất.

## 10/12/2026 — Điều chỉnh luồng thêm tài khoản

- **Công cụ** Codex.
- **Yêu cầu** Chỉ hiện nút Thêm tài khoản ở danh sách; mở giao diện nhập riêng và quay lại danh sách sau khi tạo thành công.
- **Thay đổi** Tách biểu mẫu khỏi danh sách, xếp các trường theo chiều dọc, thêm nút quay lại; sau khi tạo xong tải lại danh sách tài khoản.
- **Xác minh** Kiểm tra cú pháp JavaScript và `git diff --check`.

## 10/12/2026 — Bổ sung luồng thêm voucher Admin

- **Công cụ** Codex.
- **Yêu cầu** Thêm nút voucher, chỉ mở biểu mẫu khi Admin chọn thêm.
- **Thay đổi** Thêm nút Thêm voucher và biểu mẫu riêng theo chiều dọc, gồm phạm vi áp dụng, điều kiện giảm, giới hạn dùng và thời hạn; tạo xong tải lại danh sách.
- **Xác minh** Kiểm tra cú pháp JavaScript và `git diff --check`.

## 10/12/2026 — Rà soát lưu dữ liệu Admin

- **Công cụ** Codex.
- **Yêu cầu** Xác nhận dữ liệu tài khoản và voucher do Admin tạo được lưu bền vững vào cơ sở dữ liệu.
- **Thay đổi** Rà soát luồng ghi/đọc: hồ sơ tài khoản vào `public.profiles`, tài khoản xác thực vào Supabase Auth, voucher vào `public.vouchers`; ghi nhận môi trường local chưa cấu hình `SUPABASE_SERVICE_ROLE_KEY` nên tạo tài khoản cần biến này.
- **Xác minh** Rà soát endpoint và repository, biên dịch mã nguồn API thành công.

## 11/12/2026 — Cải tiến tác vụ đơn đặt sân Admin

- **Công cụ** Codex.
- **Yêu cầu** Hiển thị voucher/trạng thái giao dịch trong danh sách và chi tiết đơn; đưa tra cứu hủy/hoàn tiền về đơn đặt sân, bỏ mục Hoàn tiền bên trái.
- **Thay đổi** Bổ sung mã voucher và trạng thái thanh toán vào danh sách; chi tiết gồm thời điểm/lý do hủy, voucher, thanh toán và yêu cầu hoàn tiền; thông báo mở đúng đơn; gỡ mục Hoàn tiền khỏi menu. Giao diện nêu rõ API hiện chưa hỗ trợ thực hiện hoàn tiền/đối soát.
- **Xác minh** Kiểm tra cú pháp JavaScript, biên dịch API và `git diff --check`.
