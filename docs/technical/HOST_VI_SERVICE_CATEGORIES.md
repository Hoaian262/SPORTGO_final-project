# Việt hóa Tổng quan và phân nhóm dịch vụ Host

Ngày: 15/12/2026. Phạm vi đã được người dùng duyệt.

## Thay đổi

- Trạng thái đặt sân dùng tiếng Việt, bao gồm đã xác nhận, đang diễn ra và đã hết hạn. Trạng thái chưa nhận diện không hiển thị mã nội bộ.
- Lịch sắp tới loại đơn hủy, hết hạn và chờ thanh toán; chỉ giữ lịch đã xác nhận, chưa bắt đầu trong tập đơn được tải. API danh sách hiện phân trang 30 đơn, chưa phải truy vấn lịch tương lai toàn bộ dữ liệu.
- Thay nhãn Host, Dashboard, MENU CHÍNH trên hai trang được sửa. Tên tài khoản, tên khách hàng, tên sân và thương hiệu do người dùng đặt được giữ nguyên.
- Dịch vụ có `category` riêng: equipment, drinks, amenities, other, unclassified. `unit` tiếp tục là đơn vị tính, không dùng làm nhóm.
- Form, bảng và nút bật/tắt truyền nhóm và đơn vị độc lập; giá hiển thị theo đơn vị. Bộ đếm chỉ đếm nhóm đã được phân loại.
- Client cũ không gửi category vẫn giữ nhóm khi cập nhật. Dữ liệu cũ mặc định chưa phân nhóm, không suy đoán theo tên và không ghi đè đơn vị hoặc giá.

## Cơ sở dữ liệu và triển khai

Chạy `Back-end/db/migrations/2026121503_service_categories.sql` trước API mới. Migration thêm cột cùng ràng buộc nhóm hợp lệ, chạy lặp lại được, có giới hạn chờ khóa 3 giây. Docker local áp dụng cùng migration khi khởi tạo. Ngày 15/12, migration đã áp dụng trên database của nhóm bằng kết nối TLS; đối chiếu dấu kiểm trước/sau xác nhận giá và đơn vị dịch vụ cũ không thay đổi.

Triển khai Backend trước Frontend để API trả category và nhận nhóm mới. Vercel đóng gói Frontend; Render cần triển khai commit tương ứng. Không coi merge GitHub là bằng chứng cả hai dịch vụ đã cập nhật.

## Xác minh

- 18 ca hồi quy đạt trên JavaScript thật và SQL repository thật bằng jsdom/PostgreSQL nhúng: nhóm tách đơn vị, thêm/sửa/bật tắt, số nhóm, trạng thái rỗng, tiếng Việt, lọc lịch sắp tới, migration lặp lại, giữ dữ liệu cũ, client cũ và quyền sở hữu.
- Biên dịch API thành công không lỗi/cảnh báo. Frontend build và kiểm tra 27 trang, liên kết cùng cú pháp JavaScript đạt; quét bí mật đạt.
- PostgreSQL thật xác minh cột category và giữ nguyên giá/đơn vị cũ; không thay đổi nhóm của dịch vụ đang có để làm đẹp ảnh nghiệm thu.
- Bằng chứng kiểm thử nằm tại thư mục workspace `review-responsive/host-vietnamese`, không chứa mật khẩu hoặc token. Kết quả triển khai và ảnh giao diện phải xác minh riêng trên phiên bản chạy thực tế.
