# Nhật ký sử dụng AI

## 22/12/2026 — Đồng bộ giao diện tài khoản Host

- **Công cụ** Codex.
- **Yêu cầu** Đồng bộ trang thông tin cá nhân Host với theme Host vì giao diện hiện tại dùng chung kiểu trình bày customer.
- **Thay đổi** Chuyển trang thông tin cá nhân và đổi mật khẩu sang sidebar, header, breadcrumb và content card của dashboard Host; bỏ stylesheet customer trên hai trang; giữ nguyên luồng cập nhật hồ sơ và mật khẩu.
- **Xác minh** Chưa chạy test theo yêu cầu mặc định; đã rà soát cấu trúc trang và diff.

## 21/12/2026 — Đồng bộ font heading trang chủ

- **Công cụ** Codex.
- **Yêu cầu** Chỉnh font các heading trên trang chủ theo màn hình đăng nhập/đăng ký.
- **Thay đổi** Nạp font Anton và áp dụng cho heading trang chủ, điều chỉnh cỡ chữ; dàn đều button danh mục trên desktop, thêm nền panel và trạng thái hover/focus, chuyển thanh danh mục nền nhạt sang trang danh sách sân, tinh gọn heading, cập nhật số liệu “24/7”, thêm panel cho hướng dẫn đặt sân và tách banner CTA ra section riêng, thay ảnh bằng thiết kế CSS dùng font Anton.
- **Xác minh** Chưa chạy test; đã rà soát selector chỉ nhắm các heading trang chủ.

## 15/12/2026 — Xem thông tin chi tiết voucher

- **Công cụ** Codex.
- **Yêu cầu** Thêm thao tác xem đầy đủ thông tin từng voucher trong trang quản lý Admin.
- **Thay đổi** Thêm nút Chi tiết mở modal với toàn bộ trường voucher hiện có trong API; giữ thao tác bật/tắt độc lập và tăng cache version.
- **Xác minh** Chưa chạy test; đã rà soát diff.

## 15/12/2026 — Hiển thị toàn bộ voucher khả dụng ở checkout

- **Công cụ** Codex.
- **Yêu cầu** Hiển thị mọi voucher Admin bật để khách có thể chọn áp dụng khi thanh toán.
- **Thay đổi** Theo xác nhận Leader, thêm `GET /api/customer/vouchers/available`; API trả tất cả voucher toàn hệ thống đang bật kèm lý do nếu chưa áp dụng được. Checkout hiển thị từng voucher riêng, khóa nút theo trạng thái/thời hạn/hạn mức và tăng cache version.
- **Xác minh** `dotnet build --no-restore -p:OutputPath=obj\voucher-validation\`, `node --check` cho checkout scripts và `git diff --check` đạt. Build xuất vào thư mục validation vì API đang chạy và khóa file trong `bin`; chưa chạy kiểm thử tích hợp database.

## 15/12/2026 — Đổi vị trí nút menu Admin

- **Công cụ** Codex.
- **Yêu cầu** Đặt nút ba gạch bên trái logo, tương tự giao diện Host.
- **Thay đổi** Đảo hướng flex phần đầu sidebar Admin và tăng cache version stylesheet; trạng thái sidebar thu gọn tiếp tục căn nút giữa.
- **Xác minh** Chưa chạy test; đã rà soát CSS và diff.

## 15/12/2026 — Đổi vị trí nút menu Host

- **Công cụ** Codex.
- **Yêu cầu** Chuyển nút ba gạch sang bên trái logo trên giao diện Host.
- **Thay đổi** Đảo hướng flex của phần đầu sidebar Host, giữ riêng kiểu xếp dọc khi sidebar thu gọn và tăng cache version CSS trên các trang Host dùng sidebar.
- **Xác minh** Chưa chạy test; đã rà soát các trang Host tham chiếu `host.css` và diff.

## 15/12/2026 — Ghi nhận hủy đơn và chờ hoàn tiền

- **Công cụ** Codex.
- **Yêu cầu** Khách gửi yêu cầu hủy phải được ghi nhận lý do và trạng thái `cancelled_refund_pending` ngay, sau đó Admin xử lý hoàn tiền.
- **Thay đổi** Cập nhật function DB để lưu yêu cầu, đổi trạng thái booking, mở lại slot và tạo refund pending trong transaction; cập nhật checkout/Admin, email, thông báo, cache frontend và phản hồi lỗi migration.
- **Xác minh** `dotnet build --no-restore`, `node --check` và `git diff --check` đạt. Thêm migrations `2026121602` và `2026121603`; chưa áp dụng DB do môi trường không có Docker, `psql`, `docker/.env` hoặc cấu hình kết nối database. Chưa kiểm thử tay VNPay/email.

## 15/12/2026 — Tạo link bản đồ theo đúng sân đang mở

- **Công cụ** Codex.
- **Yêu cầu** Nút xem bản đồ của PooC đang mở vị trí sân Phong Vũ.
- **Thay đổi** Bỏ link Google Maps cố định của Phong Vũ; trang chi tiết tạo link bản đồ từ tọa độ của venue API, hoặc tìm theo tên/địa chỉ venue nếu chưa có tọa độ.
- **Xác minh** Chưa chạy test; rà soát thay đổi và kiểm tra whitespace.

## 15/12/2026 — Chỉ cho đánh giá sau khi khung giờ đặt sân kết thúc

- **Công cụ** Codex.
- **Yêu cầu** Khách chỉ được đánh giá sau ngày/giờ đã đặt, không phải ngay khi thanh toán.
- **Thay đổi** Lịch sử chỉ hiện nút đánh giá khi mọi khung giờ của đơn đã kết thúc; API cũng bắt buộc đơn đã thanh toán và không còn khung giờ tương lai trước khi ghi nhận đánh giá.
- **Xác minh** Chưa chạy test; đã rà soát điều kiện API/UI và kiểm tra whitespace.

## 15/12/2026 — Sửa lỗi mở chi tiết đơn từ lịch sử đặt sân

- **Công cụ** Codex.
- **Yêu cầu** Khi khách hàng mở một đơn trong lịch sử đặt sân, trang chi tiết bị lỗi và không hiển thị hóa đơn.
- **Thay đổi** Sửa `checkout-module.js` để dùng đúng danh sách thông tin người đặt và gắn danh sách này vào thẻ liên hệ; loại bỏ các tham chiếu không còn tồn tại sau khi chuyển giao diện checkout.
- **Xác minh** Kiểm tra cú pháp JavaScript bằng `node --check` và kiểm tra diff.

## 15/12/2026 — Hiển thị đầy đủ chi tiết đơn đã đặt

- **Công cụ** Codex.
- **Thay đổi** Khắc phục lỗi biến trạng thái khiến trang chỉ render thanh tiến trình; hiển thị nhãn trạng thái dễ hiểu và các dịch vụ bổ trợ trong phần tóm tắt đơn.

## 15/12/2026 — Luồng duyệt sân và thông báo Host/Admin

- **Công cụ** Codex.
- **Yêu cầu** Khi Host thêm sân mới, sân phải báo về Admin ở trạng thái chờ duyệt và cập nhật số lượng chờ duyệt; sau khi duyệt hoặc từ chối, Host nhận được thông báo kết quả.
- **Thay đổi** Tự động gửi sân mới sang trạng thái chờ duyệt; thêm migration bảng thông báo và trigger lưu thông báo duyệt/từ chối; nối API thông báo của Host với dữ liệu đã lưu; cập nhật cấu hình khởi tạo Docker.
- **Xác minh** `dotnet build` API thành công với 0 cảnh báo/0 lỗi; kiểm tra cú pháp JavaScript các module liên quan; `git diff --check` đạt.

## 15/12/2026 — Thêm lựa chọn định dạng khi xuất dữ liệu Admin

- **Công cụ** Codex.
- **Yêu cầu** Đổi các nút xuất thành `Xuất`, cho phép chọn CSV hoặc Excel và tải dữ liệu đúng định dạng đã chọn.
- **Thay đổi** Thêm menu định dạng dùng chung, triển khai xuất CSV và Excel, áp dụng cho báo cáo doanh thu, đơn đặt sân và thanh toán.
- **Xác minh** `node --check` module Admin, build frontend thành công và `git diff --check` đạt.

## 15/12/2026 — Cập nhật ví dụ mức giảm Voucher

- **Công cụ** Codex.
- **Yêu cầu** Ví dụ tại trường `Mức giảm` phải thay đổi theo loại giảm: số tiền dùng giá trị tiền, phần trăm dùng giá trị phần trăm.
- **Thay đổi** Cập nhật placeholder động: `VD: 30000` cho số tiền cố định và `VD: 10` cho phần trăm.
- **Xác minh** `node --check` module Voucher, build frontend và `git diff --check` đạt.

## 14/12/2026 — Xác nhận email rồi hoàn tất đăng ký

- **Công cụ** Codex.
- **Yêu cầu** Nhập email, gửi liên kết xác nhận, hiển thị trạng thái Chờ xác nhận với vòng tròn tải; sau khi xác nhận mới hiện họ tên, mật khẩu và xác nhận mật khẩu.
- **Thay đổi** Nối biểu mẫu với Supabase Auth magic link, thêm trạng thái đăng ký tạm thời có thời hạn, callback xác nhận email và API hoàn tất tài khoản; thêm template magic link cho Docker/Mailpit. Không sửa khung thương hiệu bên trái.
- **Xác minh** `dotnet build SportGo.Api.csproj --no-restore` thành công, 0 cảnh báo/0 lỗi; `git diff --check` đạt. Chưa kiểm tra trên trình duyệt; Node.js không có trong PATH để kiểm tra cú pháp frontend.
- **Cấu hình cần có** URL chuyển hướng của frontend phải được cho phép trong Supabase Auth Redirect URLs. Production cần template Magic Link dùng `{{ .ConfirmationURL }}` và chuyển hướng về URL `profile.html?view=register-confirm&challenge=...`.

## 15/12/2026 — Thiết kế email xác nhận đăng ký SportGo

- **Công cụ** Codex.
- **Yêu cầu** Email xác nhận có bố cục như ảnh: tiêu đề Xác nhận email, lời cảm ơn, nút Mở SportGo để xác nhận và ghi chú về liên kết.
- **Thay đổi** Thiết kế template HTML tương thích email, đặt subject local là `Xác nhận email · SportGo`; sau khi mở liên kết, trang hiển thị nút Xác nhận email riêng trước khi tới form thông tin.
- **Xác minh** Chưa xem email render trong Gmail. Production cần nhập cùng subject và nội dung template trong Supabase Auth Email Templates → Magic Link.

## 14/12/2026 — Trạng thái nhấn nút đăng nhập và đăng ký ở header

- **Công cụ** Codex.
- **Yêu cầu** Làm nổi bật hai liên kết Đăng nhập và Đăng ký trên thanh đầu trang khi tương tác; nút Đăng nhập trong biểu mẫu không thuộc yêu cầu này.
- **Thay đổi** Thêm nền xanh sáng, chữ đậm, viền và hiệu ứng nhấc nhẹ cho trạng thái hover, nhấn và focus của `.auth-link`.
- **Xác minh** Chưa kiểm tra trực quan trên trình duyệt.

## 14/12/2026 — Thêm ô xác nhận mật khẩu cho bước đăng ký

- **Công cụ** Codex.
- **Yêu cầu** Sau bước nhập OTP của giao diện xem trước, hiển thị họ tên, mật khẩu và xác nhận mật khẩu.
- **Thay đổi** Thêm trường xác nhận mật khẩu với nút hiện/ẩn; chỉ hiện cùng bước thông tin sau OTP và kiểm tra hai mật khẩu khớp.
- **Xác minh** Chưa kiểm tra trực quan trên trình duyệt; OTP/đăng ký vẫn là giao diện xem trước, chưa kết nối backend.

## 14/12/2026 — Popup ưu đãi theo thời gian truy cập

- **Công cụ** Codex.
- **Yêu cầu** Không bật popup khi đăng ký; chờ người dùng duyệt web khoảng 3–5 giây, hiển thị trên trang đang mở và áp dụng thiết kế preview mới nhất.
- **Thay đổi** Dùng mốc 3,5 giây liên tục qua điều hướng trang; không chạy hoặc giữ bộ đếm trong màn đăng nhập/đăng ký; áp dụng tiêu đề Barlow Condensed, chữ nảy, đếm phần trăm, vé voucher và minh họa sân luân phiên. Khách chưa đăng nhập lấy chiến dịch đang hoạt động qua endpoint công khai; khách đã đăng nhập chỉ thấy ưu đãi nếu tài khoản đủ điều kiện. Thêm endpoint chỉ đọc, ẩn ưu đãi hết hạn/hết lượt.
- **Xác minh** Kiểm tra cú pháp các module JavaScript, `git diff --check` và build Release API thành công. Chưa kiểm tra popup trực quan trên trình duyệt.

## 13/12/2026 — Demo phân tích kinh doanh riêng từng Host

- **Yêu cầu** Thêm tư vấn kinh doanh vào Dashboard, dùng số liệu thật của Host, demo trước khi commit. Người dùng chọn phân tích dữ liệu trước, cấu hình mô hình AI sau.
- **Thay đổi** Thêm endpoint business-insights yêu cầu policy Host; tổng hợp theo kỳ 7/30/90 ngày và kỳ trước từ database, gợi ý có số liệu làm căn cứ. Giao diện hiển thị rõ bản demo phân tích dữ liệu, chưa gọi mô hình AI; có trạng thái tải/lỗi/thiếu dữ liệu, bộ chọn kỳ và liên kết nghiệp vụ.
- **Xác minh** 12 ca API thật, 6 đối chiếu SQL độc lập và 5 ca quy tắc đạt. Build, kiểm tra frontend và quét bí mật đạt. Đã đăng nhập Host 01 trên Chrome local, kiểm tra chuyển kỳ và chụp ảnh demo. Không sửa dữ liệu kinh doanh, không gửi dữ liệu tới bên AI thứ ba.
- **Trạng thái** Người dùng đã duyệt commit và gộp bản phân tích theo điều kiện vào main; không tích hợp mô hình AI. Đã đồng bộ với main 4876f49 và kiểm tra lại build backend/frontend, 12 trang cùng quét bí mật. Chi tiết tại docs/technical/HOST_BUSINESS_ADVISOR_DEMO.md.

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
- **Xác minh** Xem `docs/technical/TEST_REPORT.md`. Nhánh tích hợp, clean clone và deployment chờ Leader.

## 08/12/2026 — Backend và kiểm thử SportGo

- **Công cụ** Codex.
- **Thay đổi** Cấu hình Npgsql VerifyFull, TC16, Supabase Auth, danh mục và API Customer.
- **Xác minh** Kết quả build, health, concurrency, Auth và Catalog ghi trong `docs/technical/TEST_REPORT.md`.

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

## 11/12/2026 — Sửa đóng gói và đường dẫn đăng nhập Host

- **Công cụ** Codex.
- **Yêu cầu** Rà soát lỗi đăng nhập và truy cập giao diện Host.
- **Thay đổi** Sao chép tài nguyên trong các thư mục con khi build frontend. Tạo đường dẫn quay về Host tương đối với thư mục frontend.
- **Xác minh** Bản Production trả 404 cho JS/host/host-layout.js. API health trả 200, CORS preflight cho origin Production trả 204 với origin đúng. Build sửa chứa đủ bảy file JS Host. Chrome với API mô phỏng đi qua trang đăng nhập và trở về host/bookings.html?status=paid ở cả root và đường dẫn thư mục con. Kiểm tra cú pháp và git diff --check đạt.
- **Giới hạn** Đã đăng nhập tài khoản Host thật thành công trên cloud browser. Chưa triển khai bản sửa đóng gói.

### Kiểm thử tài khoản thật trên cloud browser

- Đã đăng nhập thành công bằng tài khoản Host kiểm thử được nhóm cấp.
- Trang hồ sơ hiển thị SportGo Host 01 và liên kết Quản lý chủ sân.
- Đã chuyển đến /host/ sau đăng nhập. Dashboard hiện tại vẫn cần bản sửa đóng gói để tải các tệp logic Host.
- Không ghi mật khẩu, khóa API hoặc token vào nhật ký.

## 11/12/2026 — Khắc phục lỗi kiểm tra triển khai

- **Công cụ** Codex.
- **Yêu cầu** Kiểm tra lỗi triển khai trên PR sửa đăng nhập Host.
- **Thay đổi** Loại bin/obj khỏi Docker context để kết quả build trên runner không ghi đè tệp restore trong image. Đóng gói CSS/JS đặt cạnh trang Host/Admin. Kiểm tra tài nguyên CSS và JavaScript đệ quy để bao phủ thư mục con.
- **Xác minh** Tái hiện lỗi thiếu admin/admin.css trước khi sửa. Sau sửa, build frontend và kiểm tra 12 trang, liên kết tài nguyên, cú pháp JavaScript, quét thông tin bí mật và git diff --check đều đạt trên máy. Cần GitHub Actions xác minh Docker do máy chưa có Docker.
- **Giới hạn** Nhật ký Vercel yêu cầu đăng nhập và quyền dự án; chưa xác nhận nguyên nhân lỗi riêng của Vercel. Không thay đổi quyền truy cập hoặc cấu hình Production.

## 11/12/2026 — Chạy local và kiểm thử Host với Supabase của nhóm

- **Công cụ** Codex.
- **Yêu cầu** Cấu hình môi trường local, đăng nhập tài khoản thật và kiểm thử chức năng Host.
- **Thay đổi** Tạo cấu hình riêng được Git bỏ qua; bổ sung constructor cho ManagedVenue để Dapper đọc được danh sách và kết quả tạo/sửa địa điểm. Tăng thời gian chờ xác thực lên 30 giây, xử lý lỗi mạng và timeout bằng HTTP 502/504.
- **Xác minh** Backend build thành công; health database kết nối 23 bảng. 27/27 ca kiểm thử HTTP/API thật đạt, gồm đăng nhập, đọc dữ liệu Host, tạo/sửa và dọn địa điểm/dịch vụ QA, chặn Customer và ngăn Host sửa địa điểm Host khác. Không ghi token hoặc mật khẩu vào kết quả kiểm thử.
- **Giới hạn** Chưa xác minh toàn bộ thao tác giao diện do điều khiển Chrome bị ngắt khi phát hiện thao tác người dùng. Bản sửa mới chỉ ở local, cần review phần Auth và repository dùng chung trước khi tích hợp.

## 12/12/2026 — Tích hợp bản sửa Host với main mới nhất

- **Yêu cầu** Đưa bản sửa local vào fix/host-login, kiểm thử và gộp main theo yêu cầu trực tiếp của thành viên.
- **Thay đổi** Giữ các cập nhật Host/Admin mới của nhóm. Lỗi ánh xạ địa điểm đã được main sửa bằng thứ tự cột và VenueMutationResult, nên giữ nguyên cách sửa đó thay vì bổ sung constructor local. Bổ sung thời gian chờ xác thực 30 giây và thông báo HTTP 502/504 khi dịch vụ xác thực chậm/lỗi mạng.
- **Xác minh** Build backend và frontend đạt; kiểm tra 12 trang, liên kết tài nguyên, cú pháp JavaScript và quét bí mật đạt. Chạy lại 27/27 ca API thật thành công, gồm CRUD dữ liệu QA và phân quyền Host/Customer; dữ liệu thử đã dọn. Ba ca mô phỏng timeout, lỗi mạng và hủy yêu cầu đều đạt. File .env không được theo dõi trong Git.
- **Giới hạn** Cảnh báo dependency NU1903 hiện có chưa nằm trong bản sửa này. Website Production cần được kiểm tra sau khi quy trình triển khai từ main hoàn tất.

## 11/12/2026 — Cải tiến tác vụ đơn đặt sân Admin

- **Công cụ** Codex.
- **Yêu cầu** Hiển thị voucher/trạng thái giao dịch trong danh sách và chi tiết đơn; đưa tra cứu hủy/hoàn tiền về đơn đặt sân, bỏ mục Hoàn tiền bên trái.
- **Thay đổi** Bổ sung mã voucher và trạng thái thanh toán vào danh sách; chi tiết gồm thời điểm/lý do hủy, voucher, thanh toán và yêu cầu hoàn tiền; thông báo mở đúng đơn; gỡ mục Hoàn tiền khỏi menu. Giao diện nêu rõ API hiện chưa hỗ trợ thực hiện hoàn tiền/đối soát.
- **Xác minh** Kiểm tra cú pháp JavaScript, biên dịch API và `git diff --check`.

## 13/12/2026 — Rà soát và dọn mã nguồn

- **Công cụ** Codex trên nhánh refactor/codebase-cleanup, nền ab45a40.
- **Thay đổi** Dọn phụ thuộc Node và mã UI chết, xử lý phiên đăng nhập và lịch sân, tách lựa chọn dịch vụ email, kiểm tra cấu hình Compose và khởi động lại dịch vụ phụ thuộc.
- **Xác minh** Build Release, kiểm tra site tĩnh, ESLint, kiểm thử phiên, Chrome local ở hai chiều rộng, Mailpit, pgAdmin, phân quyền, hai khách đặt trùng giờ và dữ liệu sau restart. Chưa giao dịch VNPay thực hoặc gửi mail ra ngoài.

## 13/12/2026 — Header và footer dùng chung

- Codex tách hai thành phần vào Front-end/components, giữ hero riêng và menu Host. JS/layout.js tải khi chạy local, build.mjs ghép sẵn HTML khi xuất dist.
- Xác minh bằng Chrome local trên 18 trang và kiểm tra bản build 22 trang.

## 14/12/2026 — Responsive danh sách sân

- Codex chỉnh lưới sân, giá và nút chi tiết, danh mục môn, sắp xếp, phân trang và thông tin liên hệ ở chân trang. Kiểm tra bằng Chrome headless từ 320 đến 1440 px.
- Codex căn phải nút xem chi tiết và tách giá thành dòng riêng trên thẻ rộng tối đa 18rem.


## 14/12/2026 — Tổ chức thư mục dự án

- Codex chuyển Front-end và Back-end lên thư mục gốc, gộp tài liệu, cập nhật đường dẫn Docker, Render và CI. Đã kiểm tra build, phiên đăng nhập, đường dẫn tài liệu và dịch vụ local.

## 14/12/2026 — Favicon SportGo

- Codex chuyển logo do nhóm cung cấp sang ICO nhiều kích thước và liên kết trên các trang khách hàng, host và admin.

## 14/12/2026 — Điều hướng Host và Admin

- Codex sửa đường dẫn sau đăng nhập, liên kết quản lý và chuyển hướng URL bị lặp trên Vercel. Build thành công, kiểm tra 264 liên kết nội bộ và 11 trường hợp chuyển hướng với dữ liệu giả lập. Chưa triển khai.

## 14/12/2026 — Header khi tải lại trang sân

- Codex giữ vị trí biểu tượng tài khoản khi chờ auth/me. Kiểm tra header đã build trong Chrome với phiên giả lập Host, Customer, khách và lỗi 401.

## 14/12/2026 — Đồng bộ Git

- Codex kiểm tra lỗi pull trong VS Code và xử lý xung đột xuống dòng trong style.css khi gộp origin/main, giữ phần sửa header.

## 14/12/2026 — Rà soát cấu trúc dự án

- Codex dọn 19 file biên dịch trong thư mục cũ, bổ sung quy tắc bỏ qua bin và obj, lưu tài liệu buổi 2 và 3 trong docs/archive và mở rộng kiểm tra frontend. Build .NET thành công, kiểm tra 27 trang và 3 bài kiểm thử phiên đăng nhập đều đạt.

## 15/12/2026 — Sửa lỗi File not found sau đăng nhập Admin

- Codex đổi các đường dẫn Admin từ `/admin/` sang `/admin/index.html` để tương thích với bản triển khai static.
- Xác minh build frontend, 27 trang, liên kết nội bộ và cú pháp JavaScript đều đạt.

## 15/12/2026 — Popup Welcome Offer

- Codex sửa cách đọc discountType và discountValue. Kiểm tra Chrome local với SPORTGO10, tải lại sau khi đóng và voucher cố định giả lập 50.000 đồng. Build và kiểm tra 27 trang thành công.

## 15/12/2026 — Kiểm tra bảo mật SportGo

- Codex kiểm tra cấu hình, phiên, phân quyền, đặt sân đồng thời trên Docker và đối chiếu cảnh báo thư viện. Kết quả và phạm vi trong docs/technical/SECURITY_REVIEW_2026-12-15.md.

- 2026-12-15 – Codex phân tích Lighthouse trang chủ, tối ưu ảnh WebP, ưu tiên tải banner, đồng bộ URL phông chữ và giảm chi phí 3D. Kiểm tra Chrome headless 390/1366 px với API mô phỏng và chặn CDN, node --check và git diff --check. Chưa đo lại Lighthouse trên Vercel.

## 15/12/2026 — Đánh dấu khung giờ đã có đặt sân

- Codex cập nhật truy vấn lịch sân để đánh dấu `booked` khi slot còn bị trả về `available` nhưng có booking đang chờ thanh toán còn hạn hoặc booking đã xác nhận gắn với slot đó. Khi dữ liệu có nhiều dòng cùng sân/giờ, giao diện ưu tiên trạng thái đã giữ/đặt để không chọn nhầm dòng `available`; cập nhật cache-bust trang chi tiết.
- Chưa chạy kiểm thử theo yêu cầu tác vụ; cần khởi động lại API và kiểm tra một booking thực tế.

## 15/12/2026 — Hiển thị màu xám cho khung giờ đã đặt

- Codex phát hiện `booking-flow.css` tải sau CSS chính và quy tắc `.booking-slot` ghi đè màu xám của trạng thái `booked`. Thêm selector có độ ưu tiên cao hơn để khung giờ đã đặt hiển thị màu xám trên giao diện responsive.
- Chưa chạy kiểm thử; cần xác nhận trên Vercel sau khi deploy.

## 15/12/2026 — Cập nhật trực tiếp lịch sân đang được giữ

- Codex rà luồng đặt qua API: thao tác xác nhận thông tin tạo booking `pending_payment`, khóa các dòng slot bằng `FOR UPDATE` và chuyển slot sang `held`; API lịch trả lại `held`/`booked`. Bổ sung polling 5 giây ở trang chi tiết, tô xám/không cho chọn trạng thái bận, bỏ lựa chọn nếu slot vừa bị khách khác giữ và đặt `no-store` cho API lịch để tránh dữ liệu cache.
- Chưa chạy kiểm thử. Cần deploy backend/frontend và kiểm tra bằng hai tài khoản/trình duyệt khác nhau.

## 15/12/2026 — Tinh gọn màn hình địa điểm yêu thích

- Codex xóa câu hướng dẫn lưu sân khỏi trạng thái danh sách yêu thích đang trống; giữ biểu tượng, tiêu đề và nút khám phá sân. Tăng phiên bản cache module trên trang hồ sơ.
- Chưa chạy kiểm thử; đã rà diff để xác nhận chỉ thay đổi nội dung này.

## 15/12/2026 — Đánh giá sân từ lịch sử tài khoản

- Codex thêm form chấm 1–5 sao và nhận xét vào đơn hoàn thành, đã thanh toán trong lịch sử đặt sân. Backend chỉ nhận một đánh giá cho mỗi booking nếu đơn thuộc khách đó, đã hoàn thành và có thanh toán thành công; chi tiết booking trả về đánh giá đã gửi để ẩn nút gửi lại. Đánh giá mới dùng trạng thái công khai mặc định và được trang chi tiết sân tải từ API.
- Chưa chạy kiểm thử; cần kiểm tra bằng đơn đã thanh toán/kết thúc, đơn chưa thanh toán và xem đánh giá công khai.
- Đồng bộ điều kiện ở trang hóa đơn: chỉ hiện form đánh giá khi booking đã hoàn thành, paymentStatus thành công và chưa có review.

## 15/12/2026 — Làm đẹp bộ sao và form đánh giá tài khoản

- Codex tạo stylesheet riêng cho lịch sử đặt sân, đổi sao sang tông vàng có trạng thái hover/chọn rõ, bọc form thành thẻ trắng bo góc và căn lại nút trên desktop/mobile. Không commit theo yêu cầu của người dùng.
- Chưa chạy kiểm thử giao diện.
- Chỉnh lại lịch sử đặt sân theo góp ý: bỏ cột Đánh giá riêng, đặt nút và nhãn đã đánh giá cạnh trạng thái trong cùng hàng booking; hoàn thiện sao vàng và form riêng cho tài khoản. Không commit theo yêu cầu.

## 15/12/2026 — Hoàn thiện giao diện viết đánh giá

- Codex hoàn thiện bộ sao viền xanh đậm, rê chuột/focus tô vàng đến sao tương ứng và bấm chọn giữ mức sao; bỏ hướng dẫn dài và tải ảnh; thay tiêu chí chung bằng gợi ý ngắn như không gian mát mẻ, mặt sân sạch đẹp, phục vụ thân thiện, giá hợp lý, tiện ích đầy đủ và đặt sân thuận tiện. Ô nhận xét bắt buộc.
- Tăng cache-busting cho module và stylesheet để tránh trình duyệt giữ bản form cũ.
- Đồng bộ bộ sao ở My Account với form đánh giá trong chi tiết hóa đơn: cùng ký tự sao rỗng/đầy, CSS và cách rê/chọn; bỏ nền vàng dạng ô.
- Sau khi làm rõ khác biệt giữa form trong My Account và chi tiết hóa đơn, đồng bộ bộ sao ở lịch sử đặt sân dùng đúng glyph, CSS và cách rê/chọn như form đánh giá trong chi tiết hóa đơn.
- Không commit theo yêu cầu của người dùng.
- Chưa chạy kiểm thử.
## 15/12/2026 — Sửa ánh xạ ngày khung giờ Host

- Codex giữ quy ước API/database hiện tại Chủ nhật = 0 đến Thứ 7 = 6, ánh xạ tường minh hai chiều khi đọc, tạo và cập nhật khung giờ. Bản ghi thiếu/sai dayOfWeek giờ hiện “Không xác định”, không bị gán thành Chủ nhật; chặn đổi trạng thái với ngày không hợp lệ.
- Đã rà controller, repository và schema: API nhận short? dayOfWeek, lưu/đọc nguyên giá trị `pricing_rules.day_of_week`; schema giới hạn 0–6 nhưng cho phép NULL. Không thấy chuyển đổi ngày ở backend.
- Chưa kiểm tra/chỉnh dữ liệu database hoặc chạy tạo 7 ngày: API/backend và Docker không chạy, Docker CLI và cấu hình `.env` không có trên máy này.

## 15/12/2026 — Rà dữ liệu khung giờ Host trong Supabase development

- Codex truy vấn PostgreSQL trong transaction chỉ đọc: 115 quy tắc giá gồm 114 bản ghi `day_of_week = NULL` và 1 bản ghi `day_of_week = 0`; không thấy các giá trị ngày sai khác. `NULL` được API/website khách dùng cho quy tắc áp dụng mọi ngày, nên không sửa các bản ghi này.
- Cập nhật bảng Host để hiện “Mọi ngày” cho quy tắc NULL, đưa quy tắc đó vào kết quả lọc từng thứ, và cho phép lưu/chỉnh sửa lại quy tắc áp dụng mọi ngày.
- Chưa chạy tạo 7 khung giờ qua API: không có phiên hoặc token đăng nhập Host trong môi trường được cung cấp. Không tạo bản ghi giả qua SQL.

## 15/12/2026 — Hiển thị khung giờ cho sân chưa có giá riêng

- Codex kiểm tra dữ liệu development theo sân chính: có sân con đã có lịch tuần/slot thật nhưng chưa có `pricing_rules` (ví dụ Sân Tennis Kỳ Hòa: 1 sân con, 7 lịch tuần, 411 slot tương lai, 0 quy tắc giá). Bảng trước đây chỉ liệt kê quy tắc giá nên hiện trống.
- API lịch tuần trả thêm giá cơ sở và cờ sân đã có quy tắc giá. Với sân chưa có quy tắc riêng, UI hiển thị giờ mở cửa/giá cơ sở từ dữ liệu thật và cho phép bắt đầu thiết lập giá riêng; không thêm hay giả lập bản ghi giá tự động.
- Xác minh cú pháp JavaScript, `dotnet build --no-restore` (0 lỗi/0 cảnh báo) và `git diff --check` đạt.
# 15/12/2026 — Việt hóa Tổng quan và tách nhóm dịch vụ Host

- **Yêu cầu** Người dùng duyệt bản sửa tiếng Việt, tách nhóm dịch vụ khỏi đơn vị tính; sau đó yêu cầu commit, merge main và chụp nghiệm thu bằng cloud browser.
- **Thay đổi** Bổ sung đầy đủ nhãn trạng thái; loại đơn hủy/hết hạn khỏi lịch sắp tới; thêm category độc lập trong API, SQL, form và bảng dịch vụ; giữ tương thích client cũ và bảo toàn đơn vị/giá.
- **Kiểm thử** 18 ca hồi quy giao diện/SQL đạt; API build không lỗi/cảnh báo, Frontend 27 trang và quét bí mật đạt. Migration đã áp dụng trên database nhóm với đối chiếu đơn vị/giá trước và sau. Không phân loại tự động hoặc sửa dịch vụ hiện có để tạo ảnh đẹp.
- **Giới hạn** Cần kiểm tra phiên bản triển khai Backend/Frontend riêng sau merge. Chi tiết tại docs/technical/HOST_VI_SERVICE_CATEGORIES.md. Không đưa cấu hình riêng, mật khẩu hay token lên Git.


## 15/12/2026 — Rà soát ba sân Host thiếu lịch vận hành

- Đối chiếu dữ liệu development theo venue: Sân cầu lông Minh Võ hiện không có sân con; Sân cầu lông Chu Văn An có 4 sân con nhưng chưa có lịch tuần, khung giá hoặc slot tương lai; Sân cầu lông Hàng Dương có 1 sân con nhưng chưa có lịch tuần, khung giá hoặc slot tương lai.
- Không ghi dữ liệu giả vào database vì chưa có giờ mở cửa và giá thực tế được xác nhận. Trang Giá & khung giờ hiện phân biệt rõ sân con chưa có lịch, lịch ngày tạm đóng và ngày đã có lịch nhưng chưa tạo khung bán.
- Thêm form Host thiết lập lịch hoạt động theo sân con/ngày, dùng API Host hiện có; độ dài mặc định 60 phút và Host phải nhập giờ thật trước khi lưu. Từng sân không có cấu hình có nút mở form phù hợp.
- Chưa tạo sân con cho Minh Võ hoặc thiết lập lịch cho Chu Văn An/Hàng Dương trong database; cần thông tin sân con/giờ hoạt động thực tế, và không có phiên Host để xác nhận dữ liệu đó.

## 15/12/2026 — Sửa lỗi tải trang Thông báo Host

- Đối chiếu endpoint `GET /api/host/notifications` và xác nhận database development hiện chưa có bảng `public.user_notifications` dù migration đã có trong repository; truy vấn ghép bảng đó với booking/review làm endpoint lỗi toàn trang.
- Backend nay chỉ chuyển sang truy vấn booking/review khi lỗi PostgreSQL là thiếu đúng bảng `user_notifications`; lỗi khác tiếp tục được báo bình thường. Khi bảng/migration đã có, API vẫn trả đủ thông báo lưu trữ.
- Frontend hiển thị thông báo lỗi tiếng Việt thay vì nội dung lỗi backend thô; API contract ghi rõ khả năng tương thích database chưa migrate.
- Chưa áp dụng migration vào database vì quy ước dự án yêu cầu trao đổi Leader trước thay đổi migration/schema. Chưa chạy kiểm thử.

## 15/12/2026 — Thêm thao tác trạng thái địa điểm Host

- Thêm thao tác tạm ngưng/mở lại từ bảng Quản lý sân; backend chỉ cho Host chuyển địa điểm mình sở hữu giữa `approved` và `suspended`, các trạng thái draft/pending/rejected không thể tự đổi.
- Sửa ánh xạ giao diện: `suspended` là “Tạm ngưng”, `rejected` là “Bị từ chối”; bộ lọc và thống kê phản ánh đúng trạng thái. Schema và hàm công khai hiện có đã hỗ trợ `suspended`; trạng thái này bị loại khỏi trang tìm kiếm và luồng tạo đặt sân vì các luồng đó chỉ nhận `approved`.
- Chưa đổi trạng thái bản ghi nào trong database.

## 15/12/2026 — Đồng bộ trạng thái và đủ đơn ở Quản lý đặt sân

- Sửa trang Host dùng mã trạng thái API làm giá trị lọc, Việt hóa nhãn theo cùng ánh xạ với Tổng quan (`confirmed` là “Đã xác nhận”); hiển thị “Đã hết hạn” trong danh sách Tất cả nhưng không thêm bộ lọc riêng theo yêu cầu.
- UI trước đây chỉ gọi `page=1`, trong khi API trả tối đa 30 đơn/trang. Trang nay tải tuần tự các trang và loại trùng theo id. API khi đọc hiển thị `pending_payment` đã quá hạn là `expired`, và `confirmed` có toàn bộ khung sân kết thúc là `completed`, cùng quy tắc với luồng lịch sử Customer; không ghi cập nhật trạng thái vào DB trong truy vấn này.
- Đối chiếu chỉ đọc database development của SportGo Host 01: 5 đơn (1 confirmed, 1 cancelled, 3 expired); không có pending quá hạn, confirmed đã kết thúc chưa hoàn thành hoặc đơn thiếu chi tiết sân. Tổng 5 nhỏ hơn giới hạn 30 nên dữ liệu hiện tại không thiếu ở trang đầu; lỗi phân trang sẽ gây thiếu nếu sau này vượt 30.
- Không chỉnh sửa bản ghi booking nào.

## 15/12/2026 — Điều hướng từ các thẻ số liệu Host

- Biến các thẻ KPI trên Tổng quan, Quản lý sân, Dịch vụ bổ trợ và Quản lý đặt sân thành liên kết bàn phím/click được, dẫn tới khu vực danh sách và áp dụng trạng thái phù hợp.
- Bổ sung lọc nhóm dịch vụ, lọc đơn đặt hôm nay theo múi giờ Việt Nam; thẻ đã thanh toán lọc cùng nhóm trạng thái mà KPI đang đếm.
- Xác minh bằng rà soát thay đổi, kiểm tra cú pháp JavaScript và `git diff --check`.

## 15/12/2026 — Giữ trang Host đã mở trong phiên đăng nhập

- Thêm điều hướng theo lịch sử phiên cho các trang Host: khi chuyển tới trang Host đã mở trước đó, quay lại đúng history entry để trình duyệt khôi phục tài liệu, bộ lọc và vị trí cuộn; trang mới vẫn tải lần đầu như trước.
- Theo dõi liên kết menu, thẻ số liệu, thông báo và thao tác mở Hồ sơ/Đổi mật khẩu; xóa danh sách điều hướng khi đăng xuất và tách theo tài khoản đăng nhập.

## 15/12/2026 — Rút gọn và làm rõ mã đặt sân

- Theo xác nhận người dùng, Leader đã đồng ý đổi quy tắc. Mã mới có dạng `SG-YYYYMMDD-NNNN`: ngày tạo theo múi giờ Việt Nam và số thứ tự trong ngày; bộ đếm database tăng nguyên tử để tránh trùng khi tạo đơn đồng thời.
- Chỉ đơn mới không truyền mã sẵn nhận định dạng mới; mã lịch sử và cấu trúc response API được giữ nguyên. Thêm migration, cập nhật schema Docker, hợp đồng API và ví dụ mã ở form báo sự cố.
- Chưa áp dụng migration vào database và chưa chạy kiểm thử.

## 15/12/2026 — Dùng chung mã đặt sân giữa Admin và Host

- Rà soát API cho thấy Admin và Host đều đọc `bookings.booking_code`; riêng giao diện Admin tự rút mã còn 6 ký tự cuối, còn Host hiển thị mã đầy đủ.
- Tách hàm định dạng mã thành tiện ích dùng chung; Admin và Host dùng cùng một quy tắc trên `booking_code` ở danh sách, chi tiết, CSV và bảng lượt đặt gần đây trên Dashboard. Mã legacy dài giữ cách hiển thị 6 ký tự cuối như Admin; mã `SG-YYYYMMDD-NNNN` giữ nguyên để tránh rút mất phần số thứ tự. Host vẫn tìm được bằng cả mã hiển thị và mã database.
- Bổ sung `bookingCode` vào bản ghi thanh toán/đối soát của Admin để lấy mã chính thức trực tiếp từ booking liên kết, không phụ thuộc ánh xạ UUID ở frontend. Không đổi dữ liệu database.
- Kiểm tra cú pháp JavaScript và `git diff --check`; tăng phiên bản tài nguyên frontend để tránh trình duyệt dùng file JS cache.

## 15/12/2026 — Sửa luồng yêu cầu hủy và hoàn tiền booking

- Rà soát luồng `POST /api/bookings/{id}/cancel`, migration refund, repository/controller Admin và giao diện Customer/Admin để tìm nguyên nhân lỗi chung khi khách gửi lý do hủy.
- Bổ sung ánh xạ các lỗi nghiệp vụ hủy thành HTTP 400/409; làm migration loại bỏ guard Admin-only theo cách chịu được khác biệt khoảng trắng; cập nhật nhãn `Đã hủy · Chờ hoàn tiền`, `Đang xử lý hoàn tiền` và `Đã hoàn tiền` trên Customer.
- Bổ sung thao tác Admin từ chối yêu cầu hoàn tiền, giữ thao tác hoàn tiền VNPay hiện có; chưa chạy migration lên database dùng chung hoặc thay đổi dữ liệu thực tế.

## 15/12/2026 — Khắc phục yêu cầu hủy sau thanh toán

- Kiểm tra source hiện tại và phát hiện `BookingRepository` vẫn gọi `cancel_booking`, trong khi migration ghi nhận yêu cầu hủy chưa tồn tại trong checkout hiện tại.
- Bổ sung migration `2026121601_cancellation_approval_flow.sql`, hàm ghi nhận yêu cầu `pending`, API Admin xét duyệt/từ chối và cập nhật giao diện Customer hiển thị chờ kiểm duyệt.
- Đã chạy build .NET, kiểm tra cú pháp JavaScript và `dotnet test`; chưa chạy integration test với Supabase/VNPay vì môi trường không có PostgreSQL/Docker.

## 2026-12-15 - Rà soát CSS giao diện

- Codex rà soát 22 tệp CSS, bỏ khai báo bị ghi đè trong style.css, auth.css, booking-flow.css và welcome-offer.css. Giữ dự phòng 100vh và 100svh.
- Đối chiếu tĩnh giá trị cuối theo selector và media query, build và kiểm tra 27 trang bằng scripts/check-frontend.mjs. Chưa so sánh ảnh chụp giao diện.
- Rà soát tĩnh 102 tổ hợp HTTP method và route trong controller, đối chiếu cách frontend ưu tiên địa chỉ, giá sân và ngày checkout. Chưa chạy kiểm thử tích hợp với cơ sở dữ liệu.

## 2026-12-15 - Ưu tiên dữ liệu API và lựa chọn hiện tại
- Codex điều chỉnh địa chỉ dự phòng, thứ tự tải dữ liệu sân và bước đọc bản nháp checkout. Chỉ dùng dữ liệu tạm khi khớp lựa chọn, giữ luồng đặt sân cục bộ và giá dự phòng.
- Chạy node --test scripts/frontend-data.test.mjs docker/api-session.test.mjs, kiểm tra checkout bằng DOM và API mô phỏng, build và kiểm tra trang tĩnh. Chưa kiểm thử với Supabase hoặc VNPay thực.

## 2026-12-15 - Kiểm thử tải và cập nhật dữ liệu
- Chạy 8 test Node và kiểm thử API trên Docker riêng sportgo-qa-1215b. Khởi tạo mới lỗi do thiếu service_role ở migration 2026121701 dòng 88. Chỉ tạo role NOLOGIN trong DB tạm để tiếp tục.
- Smoke gốc dừng ở POST cancel đơn pending_payment (409 CANCELLATION_NOT_ALLOWED). Chạy biến thể trong bộ nhớ dùng DELETE theo giao diện, xác nhận trả slot và voucher. Hai khách tranh cùng slot nhận 201 và 409.
- Đã kiểm tra đăng ký, xác thực email, đăng nhập, danh mục, cập nhật và đọc lại hồ sơ, yêu thích, đơn, checkout và dashboard Host/Admin. Đã dọn môi trường QA. Chưa thử thanh toán thật hoặc hủy đơn đã thanh toán.

## 2026-12-15 - Khởi tạo Docker và kiểm tra bỏ đơn chờ thanh toán
- Theo phê duyệt của Leader, thêm service_role NOLOGIN vào docker/bootstrap.sql cho DB mới. Sửa docker/smoke.mjs để xác nhận pending_payment trước khi DELETE, kiểm tra trả slot và voucher. Giữ kiểm tra email đăng ký, bỏ kỳ vọng email hủy cho đơn chưa thanh toán.
- Docker QA mới khởi tạo thành công (init 0, backend healthy, rolcanlogin false). Smoke đạt hai lần liên tiếp, gồm hai khách tranh một slot. 8/8 test Node đạt. Đã dọn Docker QA. Chưa kiểm tra hủy đơn đã thanh toán.

- 2026-12-15 — Thêm chuyển trang 180 ms và ổn định vị trí thanh cuộn trong responsive.css. Chrome headless xác nhận hiệu ứng khi đi từ about đến courts và quay lại, tự tắt khi giảm chuyển động.
- 2026-12-16 — Đọc mã Host Dashboard để giải thích cách tính và hiển thị tổng doanh thu, phân biệt với số đơn đặt sân. Chưa chạy API.
- 2026-12-16 — Rà soát luồng VNPay Sandbox khi API gián đoạn, IPN và đối soát. Chưa mô phỏng sự cố.
- 2026-12-16 — Kiểm tra mã hết hạn VNPay và hủy đơn chờ thanh toán. Chưa xác minh lịch chạy trên database.
- 2026-12-16 — Kiểm tra mục gợi ý sân trang chủ cho Guest và Customer qua mã Catalog, chưa chạy giao diện.
- 2026-12-16 — Đề xuất phân công nhóm phát triển gợi ý sân theo phạm vi module, chưa thay đổi chức năng.
- 2026-12-16 — Điều chỉnh đề xuất phân công theo hai luồng sân phổ biến và gợi ý gần địa điểm từng đặt.
- 2026-12-16 — Triển khai API gợi ý và tích hợp trang chủ. Build riêng thành công, 6 ca SQL qua PostgreSQL 17 Docker với dữ liệu giả. Chưa chạy toàn luồng đăng nhập.
- 2026-12-16 — Điều chỉnh gợi ý ưu tiên số đơn hợp lệ, chỉ dùng yêu thích khi chưa đặt. Cập nhật kiểm thử SQL và tài liệu API.
- 2026-12-16 — Loại sân yêu thích và sân không liên quan khỏi gợi ý khi có đơn hợp lệ. Làm mới khi thả tim. Build và 9 ca SQL đạt, chưa thử trên bản triển khai.
- 2026-12-16 — Bổ sung đủ 6 sân khi có đủ địa điểm hợp lệ, ưu tiên môn từng đặt rồi đánh giá công khai. Build và 10 ca SQL đạt.
- 2026-12-16 — Hiển thị tổng lượt đặt theo địa điểm trên trang chủ, danh sách, chi tiết và yêu thích. Build thành công, 10 ca SQL và 12 bố cục thẻ mẫu qua Chrome headless đạt. Chưa chạy toàn luồng trên môi trường triển khai.
- 2026-12-16 — Chốt thứ tự đã đặt, yêu thích, cùng môn, đánh giá. Cập nhật tiêu chí phân hạng Guest và tài liệu API. Build thành công và 14 ca SQL đạt trên PostgreSQL Docker riêng.

- 2026-12-22 — Cập nhật điều hướng Host sang tải nội dung bằng fetch và History API, khởi chạy lại module theo trang, hỗ trợ back/forward; kiểm tra cú pháp JavaScript và whitespace. Chưa kiểm thử tương tác trên trình duyệt.

- 2026-12-22 — Tích hợp riêng thiết kế trung tâm thông báo Admin từ SPORTGO_admin_notifications.zip: tab theo loại, lọc chưa đọc, trạng thái trống và đánh dấu đã đọc; bỏ qua các thay đổi ngoài phạm vi trong ZIP. Kiểm tra cú pháp admin-module.js và git diff --check; chưa kiểm thử tương tác trên trình duyệt.

- 2026-12-22 — Sửa bộ định tuyến SPA Host để tải stylesheet riêng của trang đích khi chuyển mục; khắc phục host-profile.css/host-schedules.css bị thiếu sau khi chuyển trang không reload. Đã kiểm tra cú pháp và whitespace, chưa kiểm thử browser.

- 2026-12-22 — Đồng bộ thẻ KPI Dashboard Admin bằng cách bỏ hiệu ứng hover đẩy thẻ lên và đổi viền, giữ lại thay đổi bóng nhẹ không làm xê dịch bố cục. Kiểm tra git diff --check; chưa kiểm thử trực tiếp trên trình duyệt.

- 2026-12-22 — Rà soát tải frontend toàn site: thay CSS @import lồng bằng stylesheet link song song, chuyển Google Fonts ra khỏi CSS import, gộp font request home/profile, preconnect CDN biểu đồ Host; tối ưu Admin bằng gộp request danh sách đang chạy, tải trang theo batch và bỏ refresh thông báo trùng. Đã kiểm tra link stylesheet, cú pháp JS Admin và git diff --check; chưa đo Lighthouse/LCP production.

- 2026-12-22 — Đưa bộ lọc trang Host Quản lý đặt sân lên cùng một hàng trên màn hình rộng; tự chuyển thành hai cột và một cột ở kích thước nhỏ. Kiểm tra git diff --check; chưa kiểm tra trực tiếp trên trình duyệt.

- 2026-12-22 — Cập nhật frontend checker để kiểm tra host/profile.html và host/change-password.html theo Host shell thay vì header Customer. Build frontend với API origin production và chạy scripts/check-frontend.mjs: 27 trang đạt; git diff --check đạt.

- 2026-12-22 — Thiết kế lại điều hướng trong Admin > Quản lý sân bằng thẻ mục có icon, mô tả, số lượng và trạng thái chọn; gom chip trạng thái vào thanh riêng responsive. Kiểm tra cú pháp admin-module.js và git diff --check; chưa kiểm tra trực tiếp trên trình duyệt.

- 2026-12-22 — Sửa trang tổng quan Host: chuyển host-dashboard.js từ ES module sang script thường và bỏ import module helper để khắc phục các chỉ số giữ nguyên dấu gạch khi script không khởi chạy. Kiểm tra cú pháp JavaScript; chưa xác minh trực tiếp trên Vercel.

- 2026-12-22 — Kiểm tra lại lỗi trang tổng quan Host theo ảnh người dùng. Ảnh cho thấy dashboard KPI còn ở giá trị khởi tạo, chưa đủ chứng minh lỗi database; đối chiếu SQL /api/host/dashboard với docker/schema.sql chưa thấy sai khác cấu trúc rõ ràng. Sửa frontend để KPI, đặt sân và doanh thu render độc lập theo từng API, tránh bị chặn bởi request khác; bật log lỗi theo request. Chưa kiểm tra được API database trên production vì môi trường không có quyền truy cập Docker Engine và mạng tới Vercel bị chặn. Kiểm tra cú pháp JavaScript đạt.

- 2026-12-22 — Đính chính: chưa có bằng chứng host-dashboard.js là ES module không khởi chạy; giữ nguyên cơ chế module. Nguyên nhân frontend đã xác định là KPI chỉ render sau khi Promise.allSettled chờ cả các API không liên quan hoàn tất. Đã tách render từng request và log lỗi riêng để quan sát endpoint hỏng.
