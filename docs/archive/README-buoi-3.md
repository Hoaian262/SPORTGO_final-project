# README BUỔI 3
## 1. Tên dự án và Mục tiêu
* **Tên dự án:** SportGo – Nền tảng tìm kiếm và đặt lịch thuê sân thể thao trực tuyến tại TP.HCM.
* **Mục tiêu:**
  * Chuyển đổi giao diện tĩnh (HTML5/CSS3 từ Buổi 1 & Buổi 2) thành ứng dụng web thương mại điện tử có khả năng tương tác hoàn chỉnh bằng JavaScript.
  * Xây dựng luồng nghiệp vụ đặt sân thể thao thực tế (thay thế mô hình giỏ hàng vật lý truyền thống bằng mô hình đặt lịch dịch vụ): Tìm kiếm/Lọc sân $\rightarrow$ Xem chi tiết & Kiểm tra lịch trống $\rightarrow$ Chọn khung giờ & Giữ chỗ tạm thời (10 phút) $\rightarrow$ Thanh toán hóa đơn $\rightarrow$ Quản lý lịch sử đặt sân (Xem, Sửa khung giờ/thời lượng, Xóa lịch).
  * Ứng dụng `localStorage` và `sessionStorage` để lưu trữ, khôi phục dữ liệu đặt sân và kiểm soát xung đột trùng lịch giữa các phiên người dùng.

---

## 2. Thành viên và Nhiệm vụ được phân công

| STT | Họ và tên | MSSV | Phân công nhiệm vụ cụ thể | Mức độ hoàn thành |
| :-- | :--- | :--- | :--- | :---: |
| 1 | **Lê Hoài An** | 31241027129 | • Nhiệm vụ 1: Phân công nhiệm vụ<br>• Nhiệm vụ 4: Tích hợp trang chi tiết sân<br>• Nhiệm vụ 6: Tích hợp localStorage lưu nội dung sân đặt<br>• Nhiệm vụ 8: Quản lý GitHub, hoàn thiện báo cáo & trình bày<br>• Nhiệm vụ 9: Hoàn thành các câu hỏi kiểm tra | 100% |
| 2 | **Nguyễn Lê Vân Khánh** | 31241024087 | • Nhiệm vụ 3: Tích hợp tìm kiếm, lọc và sắp xếp sản phẩm<br>• Nhiệm vụ 5: Xây dựng trang đặt sân có giao diện & chức năng<br>• Nhiệm vụ 8: Quản lý GitHub, hoàn thiện báo cáo & trình bày<br>• Nhiệm vụ 9: Hoàn thành các câu hỏi kiểm tra | 100% |
| 3 | **Ngô Quốc Hùng** | 31241027772 | • Nhiệm vụ 3: Tích hợp tìm kiếm, lọc và sắp xếp sản phẩm<br>• Nhiệm vụ 5: Xây dựng trang đặt sân có giao diện & chức năng<br>• Nhiệm vụ 7: Tích hợp, kiểm thử và tối ưu giao diện<br>• Nhiệm vụ 9: Hoàn thành các câu hỏi kiểm tra | 100% |
| 4 | **Ngô Khánh Linh** | 31241027738 | • Nhiệm vụ 4: Tích hợp trang chi tiết sân<br>• Nhiệm vụ 5: Xây dựng trang đặt sân có giao diện & chức năng<br>• Nhiệm vụ 9: Hoàn thành các câu hỏi kiểm tra | 100% |
| 5 | **Nguyễn Đặng Ngọc Minh** | 31241020263 | • Nhiệm vụ 2: Chuẩn hóa dữ liệu và hiển thị danh sách<br>• Nhiệm vụ 7: Tích hợp, kiểm thử và tối ưu giao diện<br>• Nhiệm vụ 9: Hoàn thành các câu hỏi kiểm tra | 100% |
| 6 | **Trần Nữ Huyền My** | 31241027201 | • Nhiệm vụ 2: Chuẩn hóa dữ liệu và hiển thị danh sách<br>• Nhiệm vụ 4: Tích hợp trang chi tiết sân<br>• Nhiệm vụ 8: Quản lý GitHub, hoàn thiện báo cáo & trình bày<br>• Nhiệm vụ 9: Hoàn thành các câu hỏi kiểm tra | 100% |
| 7 | **Lê Diễm Quỳnh** | 31241025045 | • Nhiệm vụ 3: Tích hợp tìm kiếm, lọc và sắp xếp sản phẩm<br>• Nhiệm vụ 6: Tích hợp localStorage lưu nội dung sân đặt<br>• Nhiệm vụ 7: Tích hợp, kiểm thử và tối ưu giao diện<br>• Nhiệm vụ 9: Hoàn thành các câu hỏi kiểm tra | 100% |

*(Chi tiết kế hoạch và phân công công việc chi tiết được lưu tại (./PROJECT_PLAN.md) và tài liệu đặc tả tại (./REQUIREMENTS.md)).*

---

## 3. Công nghệ sử dụng
* **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES6+).
* **Lưu trữ trình duyệt (Web Storage API):**
  * `localStorage`: Lưu danh sách lịch đặt sân chính thức (`sportgoBookings`) và trạng thái giữ chỗ tạm thời (`sportgoHolds`).
  * `sessionStorage`: Lưu hóa đơn chờ thanh toán (`sportgoPendingBooking`) và mã định danh phiên giữ chỗ (`sportgoHoldOwner`).
* **Thư viện giao diện bổ trợ:** Google Fonts (*Be Vietnam Pro*), Font Awesome 6.5.2 (Icons).
* **Quản lý mã nguồn & Tài liệu:** Git, GitHub, Markdown.

---

## 4. Cấu trúc thư mục
Dự án được tổ chức tách biệt giữa thư mục tài liệu (`docs`), các tệp quản lý dự án (`.md`) và mã nguồn giao diện (`Front-end`):

```text
SPORTGO_final-project/
├── docker/
├── scripts/
├── docs/                            # Thư mục lưu trữ tài liệu, báo cáo của dự án
├── Front-end/                       # Thư mục chứa toàn bộ mã nguồn Website
│   ├── CSS/
│   │   └── style.css                # Tệp định dạng giao diện chung cho toàn bộ website
│   ├── images/                      # Thư mục chứa hình ảnh logo và ảnh các sân thể thao
│   ├── JS/
│   │   ├── booking-history.js       # Hiển thị lịch đã đặt, gộp khung giờ, sửa & xóa lịch
│   │   ├── checkout.js              # Đếm ngược giữ sân 10 phút, validate form & lưu đơn
│   │   ├── court-detail.js          # Hiển thị chi tiết sân theo ID, tạo lưới chọn giờ & giữ sân
│   │   ├── court-filter.js          # Xử lý lọc (Địa điểm, Giá, Tiện ích, Đánh giá) & Sắp xếp
│   │   ├── court-search.js          # Xử lý tìm kiếm từ khóa, lọc danh mục môn & URL params
│   │   ├── courts-data.js           # Nguồn dữ liệu 9 sân thể thao dùng chung (window.courts)
│   │   └── courts-page.js           # Render danh sách thẻ sân ra giao diện courts.html
│   ├── about.html                   # Trang giới thiệu về SportGo
│   ├── booking-history.html         # Trang quản lý lịch sử đặt sân (Xem, Sửa khung giờ, Xóa)
│   ├── change-password.html         # Trang đổi mật khẩu (Giao diện tĩnh)
│   ├── checkout.html                # Trang hóa đơn, đếm ngược giữ sân và thanh toán
│   ├── courts-details.html          # Trang chi tiết sân và bảng chọn khung giờ đặt sân
│   ├── courts.html                  # Trang danh sách sân, bộ lọc đa tiêu chí và sắp xếp
│   ├── index.html                   # Trang chủ (Tìm kiếm nhanh, danh mục môn, sân nổi bật)
│   └── profile.html                 # Trang thông tin tài khoản (Giao diện tĩnh)
├── .gitignore                       # Cấu hình các tệp/thư mục bỏ qua khi đẩy lên Git
├── AGENTS.md                        # Tài liệu cấu hình quy tắc làm việc cho AI Agent
├── AI_USAGE.md                      # Nhật ký & minh chứng các phần sử dụng AI hỗ trợ
├── PROJECT_PLAN.md                  # Kế hoạch thực hiện và phân công công việc của nhóm
├── README.md                        # Tài liệu tổng quan và hướng dẫn sử dụng dự án
└── REQUIREMENTS.md                  # Tài liệu đặc tả yêu cầu chức năng của hệ thống
```

---
## 5. Các chức năng đã hoàn thành (Và giới hạn thực tế)

### 5.1. Các chức năng đã hoàn thành (Có mã nguồn hoạt động)
1. **Hiển thị danh sách sân từ dữ liệu dùng chung (`courts-data.js`, `courts-page.js`):**
   * Xây dựng mảng `window.courts` gồm 9 sân thể thao tại TP.HCM (Cầu lông, Bóng rổ, Pickleball, Tennis) với đầy đủ thuộc tính (`id`, `name`, `sport`, `image`, `address`, `price`, `prices`, `rating`, `reviews`, `amenities`, `description`).
   * Tự động render danh sách thẻ sân ra `#court-grid`, định dạng giá tiền theo chuẩn Việt Nam (`toLocaleString("vi-VN")`) và gắn đường dẫn động `courts-details.html?id=${court.id}`.
   * Hiển thị thông báo `#empty-message` khi không có sân phù hợp.
2. **Tìm kiếm, Lọc đa tiêu chí và Sắp xếp (`court-search.js`, `court-filter.js`):**
   * Tìm kiếm từ khóa theo tên sân hoặc địa chỉ, hỗ trợ chuẩn hóa tiếng Việt không dấu (`normalize()`).
   * Lọc theo danh mục môn thể thao, đồng bộ trạng thái nút active và tham số `?sport=` trên thanh địa chỉ URL.
   * Kết hợp đồng thời nhiều bộ lọc: Tỉnh/Thành phố, Quận/Huyện, Khoảng giá (Min – Max, có kiểm tra lỗi `min > max`), Tiện ích (Wifi, Bãi giữ xe, Phòng thay đồ, Nhà vệ sinh) và Mức sao đánh giá.
   * Sắp xếp danh sách theo: Mặc định, Giá thấp đến cao, Giá cao đến thấp, Đánh giá cao nhất mà không làm thay đổi mảng dữ liệu gốc.
   * Cập nhật bộ đếm số lượng kết quả trực tiếp (`Hiển thị X/9 sân thể thao`).
3. **Trang chi tiết sân & Đặt khung giờ (`court-detail.js`):**
   * Đọc `id` và `date` từ URL bằng `URLSearchParams`. Hiển thị thông báo lỗi và đường dẫn quay lại nếu `id` sân không tồn tại.
   * Hiển thị động thông tin chi tiết sân, danh sách tiện ích, bảng giá theo ca (Sáng/Chiều/Tối) và album ảnh (tự động ẩn khu vực album nếu sân chưa có ảnh phụ).
   * Tự động tạo lưới lịch sân trong ngày từ `05:00` đến `24:00` (mỗi khung 1 giờ) chia theo từng sân con (`Sân 1`, `Sân 2`...) dựa vào số lượng sân thực tế.
   * Cho phép chọn/bỏ chọn nhiều khung giờ trống, tự động tính tổng số khung giờ và tổng chi phí dự kiến.
   * Kiểm tra xung đột lịch đặt và kích hoạt cơ chế **giữ chỗ tạm thời 10 phút** (`sportgoHolds`) trước khi chuyển sang trang thanh toán.
4. **Thanh toán hóa đơn & Đếm ngược giữ sân (`checkout.js`):**
   * Đọc hóa đơn tạm từ `sessionStorage` (`sportgoPendingBooking`), hiển thị bảng chi tiết từng sân con, khung giờ và tổng cộng tiền.
   * Đồng hồ đếm ngược 10 phút (`#hold-countdown`). Tự động đổi màu cảnh báo khi còn dưới 60 giây; nếu hết thời gian sẽ tự động giải phóng lượt giữ sân và chuyển hướng về lại trang chi tiết kèm thông báo hết hạn.
   * Kiểm tra hợp lệ (Validation) thông tin khách hàng: Họ tên ($\ge 2$ ký tự), Số điện thoại (10 chữ số, bắt đầu bằng số 0), Email đúng định dạng chuẩn.
   * Kiểm tra trùng lịch lần cuối trước khi sinh mã đơn hàng (`orderId`) và lưu chính thức vào `localStorage` (`sportgoBookings`).
5. **Quản lý lịch sử đặt sân – Tương đương nghiệp vụ Giỏ hàng (`booking-history.js`):**
   * Khôi phục dữ liệu từ `localStorage`, tự động **gộp các khung giờ liên tiếp** thuộc cùng một đơn hàng (`orderId`), cùng sân và cùng ngày thành một dòng hiển thị duy nhất (cộng dồn thời lượng và thành tiền).
   * **Chỉnh sửa lịch đặt (Thay đổi ngày/khung giờ/thời lượng):** Cho phép mở form sửa trực tiếp trên dòng lịch đặt, tự động cập nhật danh sách giờ kết thúc hợp lệ, kiểm tra không trùng với lịch khác (`hasConflict`), tính lại thành tiền theo đơn giá từng khung giờ và lưu lại vào `localStorage`.
   * **Xóa lịch đặt:** Hiển thị hộp thoại xác nhận tùy chỉnh (`sgConfirm`), xóa các khung giờ thuộc nhóm đó khỏi `localStorage` và tính lại dòng **Tổng cộng** toàn bộ lịch đặt.

### 5.2. Các phần mới dừng ở giao diện tĩnh (Chưa tích hợp xử lý JS)
* Các liên kết Đăng nhập (`login.html`), Đăng ký (`signup.html`), Chỉnh sửa thông tin cá nhân (`edit-profile.html`) hiện mới đặt liên kết chờ trên giao diện.
* Trang Thông tin tài khoản (`profile.html`) và Đổi mật khẩu (`change-password.html`) hiện là giao diện HTML/CSS tĩnh.
* Thanh phân trang (`.courts-pagination`) tại `courts.html` và mục chọn phương thức thanh toán trên `checkout.html` hiện hiển thị ở mức giao diện tĩnh.

---

## 6. Hướng dẫn chạy Website
Dự án sử dụng HTML5, CSS3 và Vanilla JavaScript thuần nên không cần cài đặt môi trường Backend hay cơ sở dữ liệu.
1. Tải mã nguồn về máy hoặc clone từ GitHub:
   ```bash
   git clone

2. Mở thư mục `SPORTGO_final-project` bằng **Visual Studio Code**.
3. Truy cập vào thư mục chứa mã nguồn giao diện: `Front-end/`.
4. **Cách chạy khuyến nghị:** Nhấn chuột phải vào tệp `Front-end/index.html` $\rightarrow$ chọn **Open with Live Server** (hoặc mở trực tiếp tệp `index.html` bằng trình duyệt Chrome, Edge, Firefox).

---

## 7. Hướng dẫn kiểm thử các chức năng chính

| STT | Chức năng kiểm thử | Các bước thực hiện | Kết quả mong đợi |
| :-- | :--- | :--- | :--- |
| 1 | **Tìm kiếm từ Trang chủ** | Mở `index.html`, nhập từ khóa `"Phong Vũ"` hoặc `"Thủ Đức"`, chọn ngày đặt $\rightarrow$ Nhấn **Tìm kiếm**. | Chuyển sang `courts.html` kèm URL params, hiển thị đúng các sân khớp từ khóa và tự động gắn tham số `date` vào nút *Xem chi tiết*. |
| 2 | **Lọc kết hợp & Sắp xếp** | Tại `courts.html`, chọn danh mục **Cầu lông**, chọn Quận **Tân Phú**, nhập giá từ `30000` đến `50000` $\rightarrow$ Nhấn **Tìm kiếm**. Thử đổi mục *Sắp xếp*. | Hiển thị đúng *Sân cầu lông Phong Vũ* (34.000đ/giờ), bộ đếm cập nhật `Hiển thị 1/9 sân thể thao`. Nếu nhập giá `min > max` sẽ bật cảnh báo. |
| 3 | **Xem chi tiết & Chọn giờ** | Nhấn **Xem chi tiết** vào *Sân cầu lông Phong Vũ* (`courts-details.html?id=1`). Chọn ngày đặt sân, click chọn 2 ô giờ liên tiếp (VD: `Sân 1` lúc `06:00` và `07:00`). | Các ô đổi sang màu *Đang chọn*, mục *Chi phí dự kiến* cập nhật `2 khung giờ · Tổng cộng 68.000đ`. |
| 4 | **Kiểm tra ID sân không hợp lệ** | Sửa tham số trên thanh địa chỉ thành `courts-details.html?id=999`. | Trang hiển thị thông báo *"Không tìm thấy sân thể thao!"* kèm liên kết quay lại danh sách sân. |
| 5 | **Thanh toán & Kiểm tra lỗi nhập liệu** | Từ bước 3, nhấn **Xác nhận đặt sân** để sang `checkout.html`. Thử bấm *Thanh toán ngay* khi bỏ trống hoặc nhập sai SĐT/Email. Sau đó nhập đúng (VD: SĐT `0901234567`) và bấm thanh toán. | Đồng hồ đếm ngược từ `10:00`. Báo lỗi nếu nhập thiếu hoặc sai định dạng. Khi hợp lệ, lưu đơn và chuyển sang `booking-history.html?success=1`. |
| 6 | **Gộp giờ, Sửa & Xóa lịch đặt** | Tại `booking-history.html`, kiểm tra dòng lịch vừa đặt. Nhấn **Sửa**, đổi giờ kết thúc tăng thêm 1 tiếng $\rightarrow$ **Lưu thay đổi**. Sau đó nhấn **Xóa**. | 2 ca `06:00` và `07:00` được gộp thành `06:00 – 08:00` (`2 giờ`). Khi sửa giờ kết thúc thành `09:00`, thời lượng cập nhật thành `3 giờ`, tiền tăng lên `102.000đ`. Khi bấm Xóa sẽ hiện modal xác nhận `sgConfirm`. |
| 7 | **Kiểm tra lưu trữ `localStorage`** | Mở Chrome DevTools (`F12` $\rightarrow$ *Application* $\rightarrow$ *Local Storage*), tải lại trang `booking-history.html` và quay lại trang `courts-details.html` (chọn đúng ngày vừa đặt). | Khóa `sportgoBookings` giữ nguyên dữ liệu sau khi tải lại trang. Trên trang chi tiết sân, các khung giờ đã đặt bị vô hiệu hóa (`disabled`, trạng thái *Đã đặt*). |

---

## 8. Những vấn đề đã gặp và Cách khắc phục
1. **Tìm kiếm tiếng Việt có dấu và không dấu không khớp nhau:**
   * *Nguyên nhân:* Người dùng có thể nhập `"tan phu"` hoặc `"Tân Phú"`, nếu chỉ so sánh chuỗi thông thường sẽ bỏ sót kết quả.
   * *Cách khắc phục:* Xây dựng hàm `normalize()` sử dụng `.normalize("NFD").replace(//g, "")` kết hợp chuyển đổi `đ/Đ` thành `d/D` trong cả `court-filter.js` và `court-search.js`.
2. **Đặt nhiều khung giờ liên tiếp bị tách thành nhiều dòng rời rạc trong Lịch sử đặt sân:**
   * *Nguyên nhân:* Mỗi ô chọn trên bảng lịch tương ứng với từng ca 1 giờ riêng biệt khi lưu vào `localStorage`.
   * *Cách khắc phục:* Xây dựng hàm `groupBookings()` trong `booking-history.js` để tự động gộp các bản ghi có cùng `orderId`, `courtId`, `subCourtId`, `date` và có giờ kết thúc của ca trước trùng với giờ bắt đầu của ca sau (`previous.end === booking.start`), đồng thời lưu lại mảng `originalIndexes` để khi người dùng Sửa hoặc Xóa vẫn thao tác chính xác trên các bản ghi gốc.
3. **Kiểm soát xung đột trùng lịch đặt sân:**
   * *Nguyên nhân:* Người dùng có thể chỉnh sửa lại khung giờ trong lịch sử trùng vào khung giờ đã có đơn đặt khác, hoặc mở nhiều tab cùng lúc.
   * *Cách khắc phục:* Kiểm tra giao thoa khoảng thời gian (`start < interval.end && end > interval.start`) tại cả 3 bước: khi hiển thị bảng lịch (`court-detail.js`), trước khi xác nhận thanh toán (`checkout.js`), và khi lưu chỉnh sửa lịch đặt (`hasConflict` trong `booking-history.js`).

---

## 9. Đường dẫn Repository GitHub
* **GitHub Repository:** https://github.com/Hoaian262/SPORTGO_final-project
* **GitHub Pages:** https://hoaian262.github.io/SPORTGO_final-project/Front-end/

---

## 10. Các phần đã sử dụng AI hỗ trợ
Nhóm sử dụng AI làm công cụ hỗ trợ kỹ thuật và đã chủ động kiểm tra, điều chỉnh mã nguồn để đồng bộ với cấu trúc HTML/CSS của dự án (chi tiết được ghi nhận tại tệp (./AI_USAGE.md)):
1. **Xử lý thời gian và gộp khung giờ:** Tham khảo thuật toán quy đổi chuỗi giờ `"HH:MM"` sang số phút (`toMinutes`) và hàm `groupBookings()` để gộp các khung giờ liên tiếp trong `booking-history.js`.
2. **Cơ chế giữ chỗ tạm thời 10 phút (Hold Timer):** Hỗ trợ thiết kế luồng kết hợp `sessionStorage` (`sportgoPendingBooking`) và `localStorage` (`sportgoHolds`) cùng bộ đếm ngược tại `checkout.js` và `court-detail.js`.
3. **Hộp thoại xác nhận tùy chỉnh (`sgConfirm`):** Hỗ trợ viết hàm `Promise` tạo modal xác nhận xóa lịch đặt sân trong `booking-history.js` thay cho hộp thoại `confirm()` mặc định của trình duyệt.
4. **Rà soát dự án và chuẩn hóa tài liệu:** Hỗ trợ kiểm tra chéo các tệp mã nguồn, xây dựng kịch bản kiểm thử và trình bày tệp `README.md`.
<div align="center">

</div>
