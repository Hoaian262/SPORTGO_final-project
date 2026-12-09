# Git workflow

Leader quản lý `main` cho bản ổn định và `develop` cho nhánh tích hợp. Nhánh đề xuất cho Foundation là `foundation/team-handover`. Các nhánh module bắt đầu từ `develop` sau khi Foundation được duyệt.

| Nhánh | Phạm vi |
| --- | --- |
| feature/catalog | Catalog & Search |
| feature/booking | Booking Management |
| feature/payment | Checkout & Payment |
| feature/customer | Customer Account |
| feature/host | Host Portal |
| feature/admin | Admin Portal |

Mỗi PR ghi issue, file phụ trách, hợp đồng API ảnh hưởng, test đã chạy và phần còn chờ. Đồng bộ `develop` trước khi mở PR. Nếu gặp conflict, đọc cả hai thay đổi và phối hợp với chủ file dùng chung trước khi giải quyết. Không stage hàng loạt. Kiểm tra `git diff --cached --name-only` và nội dung diff trước commit.

## Danh sách stage đề xuất cho Leader

- Source và config dùng chung phía backend gồm `SportGo_project/Back-end/SportGo.Api/`, `.dockerignore`, `.env.example`, `.gitignore`, chứng chỉ công khai `certs/prod-ca-2021.crt` và `package*.json` của Node QA.
- Frontend gồm các HTML được sửa, `host/index.html`, `admin/index.html`, `CSS/live-pages.css`, `JS/api.js`, `JS/live-pages.js` và bảy file `JS/*-module.js`.
- SQL `db/migrations/2026120801_booking_hold_and_payment.sql` là đề xuất cần review riêng trước khi áp dụng. Script QA gồm `tests/test-db.js` và `tests/test-concurrent-booking.js`.
- Tài liệu gồm `README.md`, `AGENTS.md`, `AI_USAGE_LOG.md` và các tài liệu thay đổi trong `SportGo_project/docs/`.
- Kiểm tra riêng diff xuống dòng có sẵn trong `SportGo_project/.gitignore` với người đang sở hữu thay đổi.

Giữ `.env` thật, User Secrets, các thiết lập local, key riêng, chứng chỉ có private key, `bin/`, `obj/`, `node_modules/`, log và file tạm ngoài commit. Root CA `prod-ca-2021.crt` là chứng chỉ công khai cần để build.

Commit message đề xuất `chore: stabilize shared foundation and document team handover`.
