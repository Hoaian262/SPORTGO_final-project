# Phạm vi sở hữu module

UI Foundation bổ sung `CSS/design-system.css`, `CSS/portal-ui.css`, `JS/portal-layout.js` và `JS/ui-components.js` do Leader quản lý. Catalog sở hữu `CSS/catalog-ui.css`. Payment sở hữu `payment-result.html` và `JS/payment-result.js`. Host/Admin giữ entry point riêng và phối hợp chỉnh các component trong shell dùng chung.

Các tên controller, service và repository dưới đây nằm trong `SportGo_project/Back-end/SportGo.Api/`. Các file giao diện nằm trong `SportGo_project/Front-end/`.

| Người | Phạm vi và file | Hợp đồng, phần giao tiếp và nghiệm thu tiếp theo |
| --- | --- | --- |
| Leader | `Program.cs`, `Configurations/`, `Data/`, health, `api.js`, `live-pages.js`, `staff-module.js`, CSS chung, migrations, test liên module, Docker và docs | Bảo toàn build, TLS, Swagger, Auth, CORS và kiểm thử clean clone. Duyệt thay đổi DB và hợp đồng chung. |
| Member 2 | Catalog controller/repository, `catalog-module.js`, index, courts, court details | `/api/catalog/*`. Thống nhất slot với Booking và trạng thái hiển thị với Host/Admin. Nghiệm thu bộ lọc, ảnh/link và accessibility. |
| Member 3 | Bookings controller/repository/service, `booking-module.js`, booking history | `/api/bookings/*`, trừ checkout phối hợp Member 4. Hồi quy giữ/hủy/expiry, TC16 và khách hàng chéo. |
| Member 4 | Payments controller/repository, VnPay service, `checkout-module.js`, checkout HTML | `/api/payments/vnpay/*` và checkout. Phối hợp Member 3 về booking, Member 7 về refund. Nghiệm thu IPN Sandbox và idempotency. |
| Member 5 | Auth/Customer controller, Auth service, Profile/Customer repository, `customer-module.js`, profile và password | `/api/auth/*`, `/api/customer/*`. Nghiệm thu email, recovery, expiry và ownership. Wishlist trên trang sân phối hợp Member 2. |
| Member 6 | Host controllers, HostOperations repository, `host-module.js`, `host/` | `/api/host/*`. Kiểm thử UI quản lý, bổ sung ảnh/tiện ích và tích hợp tạo slot theo lịch được duyệt. |
| Member 7 | Admin controller/repository, `admin-module.js`, `admin/` | `/api/admin/*`. Kiểm thử phân quyền và moderation. Bổ sung quản trị chi tiết, đối soát và refund theo phạm vi được duyệt. |

`ManagementRepository`, `VouchersController`, `VoucherRepository` và `DTOs/VoucherRequest.cs` là phần chung của Host/Admin. Hai chủ module thống nhất thay đổi hợp đồng trước khi Leader tích hợp.
