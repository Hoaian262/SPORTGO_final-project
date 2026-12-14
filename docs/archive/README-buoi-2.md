# README BUỔI 2
# SportGo – Website giới thiệu sân thể thao

## 1. Giới thiệu dự án

**SportGo** là dự án xây dựng giao diện website giới thiệu và cung cấp thông tin về các sân thể thao. Website hỗ trợ người dùng tìm hiểu và tham khảo thông tin cơ bản của các sân, bao gồm: tên sân, địa chỉ, giá thuê, hình ảnh và đánh giá.

Dự án được thực hiện trong khuôn khổ học phần **Phát triển ứng dụng thương mại điện tử**, tập trung vào việc xây dựng giao diện website bằng HTML5 và CSS3, tổ chức bố cục hợp lý và tối ưu khả năng hiển thị trên nhiều kích thước màn hình.

## 2. Cấu trúc thư mục

```text
SPORTGO_final-project/
├── docker/
├── scripts/
│
├── Front-end/
│   │
│   ├── CSS/
│   │   ├── court-detail.css
│   │   └── style.css
│   │
│   ├── images/
│   │   ├── Logo.png
│   │   ├── Logo (5).png
│   │   ├── acc.jpg
│   │   ├── avt.jpg
│   │   ├── banner-account.avif
│   │   ├── bell.webp
│   │   ├── bongda.jpg
│   │   ├── ... (các hình ảnh khác)
│   │   ├── pickleball.webp
│   │   ├── pickleball2.webp
│   │   ├── tennis.jpg
│   │   └── tennis2.jpg
│   │
│   ├── about.html
│   ├── booking-history.html
│   ├── change-password.html
│   ├── courts-details.html
│   ├── courts.html
│   ├── index.html
│   └── profile.html
│
├── docs/
│
└── README.md
```

## 3. Danh sách các trang

Website SportGo hiện có các trang giao diện sau:

| Trang | Tệp HTML | Mô tả |
|:---|:---|:---|
| Trang chủ | `index.html` | Giới thiệu website và hiển thị các nội dung chính. |
| Danh sách sân | `courts.html` | Hiển thị danh sách các sân thể thao và thông tin cơ bản. |
| Chi tiết sân | `courts-details.html` | Hiển thị thông tin chi tiết về sân thể thao. |
| Về SportGo | `about.html` | Giới thiệu về SportGo. |
| Hồ sơ cá nhân | `profile.html` | Giao diện thông tin hồ sơ cá nhân. |
| Lịch sử đặt sân | `booking-history.html` | Giao diện lịch sử đặt sân. |
| Đổi mật khẩu | `change-password.html` | Giao diện đổi mật khẩu. |

## 4. Công nghệ sử dụng

Dự án sử dụng các công nghệ và kỹ thuật phát triển giao diện web cơ bản:

| Công nghệ | Vai trò |
|:---|:---|
| **HTML5** | Xây dựng cấu trúc và nội dung các trang web. |
| **CSS3** | Thiết kế giao diện, định dạng màu sắc, font chữ và các thành phần. |
| **CSS Grid** | Tổ chức bố cục và sắp xếp các thành phần giao diện. |
| **CSS Flexbox** | Căn chỉnh và phân bố các thành phần trên trang. |
| **CSS Media Queries** | Điều chỉnh giao diện phù hợp với nhiều kích thước màn hình. |

## 5. Cách mở và chạy website

Website được xây dựng bằng HTML5 và CSS3, vì vậy có thể mở trực tiếp trên trình duyệt mà không cần thiết lập backend hoặc cơ sở dữ liệu.

**Các bước thực hiện:**

1. Tải hoặc giải nén thư mục `SPORTGO_final-project` về máy tính.
2. Mở thư mục dự án bằng **Visual Studio Code**.
3. Truy cập thư mục `Front-end`.
4. Mở tệp `index.html` bằng trình duyệt web để xem website.
5. Sử dụng các liên kết điều hướng trên website để chuyển đổi giữa các trang.

**Khuyến nghị:** Nhóm có thể sử dụng tiện ích **Live Server** trên Visual Studio Code để chạy website. Tiện ích hỗ trợ tự động tải lại trang khi mã nguồn được chỉnh sửa.

## 6. Kiểm tra giao diện Responsive

Nhóm sử dụng công cụ **Developer Tools** trên trình duyệt để kiểm tra khả năng hiển thị của website ở nhiều kích thước màn hình.

**Các bước kiểm tra:**

1. Mở website bằng Google Chrome hoặc Microsoft Edge.
2. Nhấn `F12` hoặc `Ctrl + Shift + I` để mở Developer Tools.
3. Chọn biểu tượng **Toggle Device Toolbar** hoặc nhấn `Ctrl + Shift + M`.
4. Chọn thiết bị có sẵn hoặc nhập kích thước màn hình tùy chỉnh.
5. Kiểm tra bố cục, hình ảnh, menu điều hướng, danh sách sân và các thành phần giao diện.

**Các kích thước màn hình được sử dụng trong quá trình kiểm thử:**

| Thiết bị | Kích thước màn hình |
|:---|---:|
| Desktop | 1440px |
| Laptop | 1024px |
| Tablet | 768px |
| Mobile | 600px |

**Tiêu chí kiểm tra:**

- Nội dung hiển thị đầy đủ, không bị tràn hoặc chồng lấn.
- Bố cục tự động điều chỉnh phù hợp với kích thước màn hình.
- Hình ảnh hiển thị đúng tỷ lệ và không bị biến dạng.
- Các thẻ sân và thành phần giao diện được sắp xếp hợp lý.
- Menu điều hướng và các liên kết dễ quan sát, thuận tiện khi sử dụng.

## 7. Những hạn chế hiện tại

Trong phạm vi thực hiện, SportGo tập trung vào xây dựng giao diện website. Một số hạn chế hiện tại bao gồm:

- Website chủ yếu được xây dựng bằng HTML5 và CSS3, chưa triển khai hệ thống backend.
- Chức năng Đăng nhập và Đăng ký chưa được triển khai.
- Chưa tích hợp cơ sở dữ liệu để lưu trữ và quản lý thông tin.
- Chưa triển khai chức năng xử lý đặt sân, quản lý lịch sân hoặc thanh toán trực tuyến.
- Thông tin sân hiện được trình bày trên giao diện, chưa có hệ thống cập nhật dữ liệu tự động.
- Một số liên kết và chức năng điều hướng cần tiếp tục được rà soát, kiểm thử và hoàn thiện.

---
