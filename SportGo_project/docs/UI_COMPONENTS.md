# UI Components

| Component | Vị trí và cách dùng | Trạng thái |
| --- | --- | --- |
| Button / field / select / search | `live-pages.js`, `design-system.css`, `live-pages.css` | Dùng cho form và hành động thật; nhãn và focus visible |
| Card / badge / status | `sg-card`, `sg-badge`, `sg-state` | Đang dùng cho KPI, venue, status và fallback |
| Breadcrumb / Tabs | `sg-crumbs`, `sg-tabs` | Portal, checkout, account; active link có aria-current |
| Table / pagination | `sg-table`, `sg-table-scroll` | Admin records, Host booking, revenue; bảng cuộn trong vùng có nhãn |
| Modal confirmation | `ui-components.js` | Native dialog, Escape hủy, focus mặc định ở nút quay lại |
| Dropdown / sidebar | `portal-layout.js`, `portal-ui.css` | Native details cho menu người dùng và điều hướng |
| Gallery / slot selector | `catalog-ui.css` | Ảnh từ API và lựa chọn checkbox có thể dùng bàn phím |
| Empty / error / loading | `message()`, `wire()`, `run()` | Status qua live region, lỗi qua alert, chặn submit lặp khi đang gửi |
| Skeleton / toast | `sg-skeleton`, `sg-toast` | Kiểu cơ sở sẵn dùng; các trang hiện dùng inline status |

Ưu tiên link cho điều hướng và button cho hành động. Các thao tác ghi dữ liệu tiếp tục dùng API hiện tại. Những phần đang chờ API được trình bày bằng thông báo trạng thái rõ ràng.
