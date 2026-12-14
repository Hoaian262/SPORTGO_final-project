# Demo Trợ lý kinh doanh Host

Ngày: 13/12/2026. Nhánh: `demo/host-business-advisor`. Người dùng đã duyệt đưa bản phân tích theo điều kiện vào main; trạng thái triển khai cần kiểm tra riêng sau khi gộp.

## Phạm vi đã thống nhất

Người dùng chọn demo phân tích dữ liệu thật trước, cấu hình mô hình AI sau. Không có lời gọi OpenAI hoặc nhà cung cấp AI nào; nhãn trên giao diện là “Phân tích dữ liệu · Bản demo”. Không cần API key. Chỉ đọc database hiện có, không migration và không tự sửa giá, chính sách hay lịch.

## Cách xem

- Frontend: `http://localhost:5500/profile.html?return=host%2Findex.html%23businessAdvisor`.
- Backend local: `http://localhost:5292`.
- Đăng nhập bằng tài khoản Host của nhóm. Phần Trợ lý kinh doanh nằm giữa các thẻ thống kê và biểu đồ Dashboard.
- Có kỳ 7/30/90 ngày và nút Làm mới. Mỗi kỳ gồm các ngày đã kết thúc, theo giờ Việt Nam; kỳ so sánh có độ dài bằng nhau, ngay trước kỳ đang xem.

## Dữ liệu và phân quyền

`GET /api/host/business-insights?days=30` yêu cầu policy Host. Host ID lấy từ hồ sơ đã xác thực phía server; không nhận ID phạm vi từ trình duyệt. Tất cả truy vấn đi qua địa điểm thuộc Host đó. Một transaction Repeatable Read giữ các bảng tổng hợp nhất quán. Không giới hạn dữ liệu đầu vào ở trang 30 đơn.

- Đơn mới: ngày tạo đơn trong kỳ; hủy/chờ thanh toán: trạng thái hiện tại của cùng tập đơn đó.
- Tiền thanh toán thành công: giao dịch có trạng thái success và ngày paid_at trong kỳ; chưa trừ hoàn tiền hay chi phí, không trình bày như lợi nhuận.
- Khung giờ đã đặt: số khung có trạng thái booked trên số khung đã mở bán theo ngày bắt đầu; loại blocked. Đây là tỷ lệ số khung, không phải tỷ lệ sử dụng theo thời lượng.
- Bốn nhóm giờ Việt Nam, phân nhóm theo giờ bắt đầu khung.
- Ba địa điểm đứng đầu theo tiền thanh toán trong kỳ.
- Không gửi tên, email hoặc điện thoại khách hàng trong phản hồi phân tích.

## Gợi ý có căn cứ

Phát hiện thay đổi thanh toán giữa hai kỳ; nhắc kiểm tra hủy đơn khi có ít nhất 5 đơn và tỷ lệ từ 20%; gợi ý thử cải thiện sức hút nhóm giờ có ít nhất 10 khung và tỷ lệ đặt dưới 40%; theo dõi từ 3 đơn chờ thanh toán; thông báo khi dữ liệu còn ít. Mỗi gợi ý có bằng chứng bằng số và liên kết xem dữ liệu. Nếu kỳ trước bằng 0, không tạo phần trăm tăng trưởng giả.

## Kiểm thử

- Build backend và frontend đạt; kiểm tra tài nguyên, JavaScript của 12 trang và quét thông tin bí mật đạt.
- 12 ca API thật đạt: Host 01/02 ở ba kỳ; từ chối kỳ sai; không cho đổi phạm vi bằng tham số Host ID; khách 401; Customer 403.
- 6 phép đối chiếu SQL độc lập cho số đơn/tiền thanh toán của hai Host ở ba kỳ đều khớp.
- 5 ca quy tắc: không có đơn, mẫu nhỏ, đủ mẫu hủy, kỳ trước bằng 0, mức giảm thanh toán đều đạt.
- Đã đăng nhập Host 01 bằng Chrome trên máy, thấy số liệu thật và đổi kỳ 7/30 ngày thành công. Đã chụp ảnh demo 30 ngày.
- Dữ liệu 30 ngày tại thời điểm kiểm tra: Host 01 có 1 đơn mới, 0 đơn hủy, 628 khung mở bán; Host 02 có 3 đơn mới, 1 đơn hủy, 656 khung mở bán. Cả hai có 0 giao dịch thanh toán thành công. Không bổ sung giao dịch giả để làm đẹp demo.

Chưa kiểm thử đầy đủ bằng trình duyệt ở kích thước Mobile. Cảnh báo dependency NU1903 có sẵn vẫn còn. Các tệp kiểm thử và ảnh nằm trong `review-responsive/host-business-demo` ở workspace, không có mật khẩu hoặc token.

## Phần AI sau demo

Khi người dùng chọn nhà cung cấp và cấu hình API key riêng, có thể dùng snapshot tổng hợp này làm đầu vào phía backend để sinh lời tư vấn. Cần giới hạn thời gian chờ, chi phí, lượng dữ liệu và giữ fallback có nhãn rõ khi nhà cung cấp AI không hoạt động. Bản demo hiện chưa tích hợp phần này.
