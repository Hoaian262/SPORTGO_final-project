# SportGo Page Map

- Guest vào `index.html` → `courts.html` → `courts-details.html?id=…` → chọn slot → `checkout.html?venue=…&slot=…`.
- Guest chuyển tới `profile.html?view=login` khi cần tài khoản. Đăng ký và yêu cầu reset dùng `view=register` và `view=recover`.
- Customer giữ chỗ → `checkout.html?booking=…` → VNPay Sandbox → lịch sử theo Return URL hiện tại. `payment-result.html?booking=…` tra trạng thái qua API đơn của người đăng nhập. `booking-history.html` liên kết tới chi tiết.
- Hồ sơ tại `profile.html`, danh sách yêu thích qua `?view=wishlist`, đổi mật khẩu tại `change-password.html`.
- Thông tin và hỗ trợ tại `about.html` và `contact.html`.
- Host vào `host/index.html`. Sidebar đi tới tổng quan, địa điểm, sân/lịch theo từng nơi, đơn, review, voucher và báo cáo; cài đặt dùng profile chung.
- Admin vào `admin/index.html`. Sidebar mở nhóm tài khoản/chủ sân, hàng chờ duyệt, danh sách địa điểm, môn/sân, đơn, thanh toán, đối soát, hoàn tiền, voucher, review và báo cáo; cài đặt dùng profile chung.
