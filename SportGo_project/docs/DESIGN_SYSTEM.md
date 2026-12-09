# SportGo Design System

SportGo dùng Be Vietnam Pro, logo và ảnh sân đang có. Customer dùng bố cục thoáng và ưu tiên ảnh sân. Host dùng dashboard xanh rừng. Admin dùng topbar xanh navy và nhóm điều hướng quản trị.

| Token | Giá trị | Vai trò |
| --- | --- | --- |
| Forest | `#082d25` | Nhận diện, topbar, đậm |
| Green | `#096047` | Nút chính, trạng thái tương tác |
| Lime | `#b7ed62` | Điểm nhấn thương hiệu |
| Ink / Muted | `#152923` / `#50645b` | Nội dung và thông tin phụ |
| Canvas / Surface | `#f2f6f3` / `#fff` | Nền và khối nội dung |
| Border | `#d2ded6` | Phân tách khối và bảng |
| Danger | `#9e293a` | Lỗi |
| Spacing | `.5/.75/1/1.5/2rem` | Khoảng cách |
| Radius | `.875rem` | Card và panel |

`design-system.css` là lớp token và thành phần dùng chung. `catalog-ui.css` sở hữu gallery và slot. `portal-ui.css` sở hữu shell dashboard. CSS cũ chứa nhận diện, hero, header/footer và các trang đã thiết kế.

Component tương tác dùng ngữ nghĩa native, focus-visible, nhãn, trạng thái disabled/loading và kích thước nút chính 44px. Biểu đồ doanh thu có số liệu đọc được theo hàng. Ảnh venue ưu tiên dữ liệu API, dùng đúng tài nguyên `images/` với đường dẫn được giới hạn hoặc HTTPS.
