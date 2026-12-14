# SportGo – Website tìm kiếm và đặt lịch sân thể thao trực tuyến

## Chạy bản tích hợp

Để phát triển và kiểm thử độc lập với Production, dùng [Docker Development](docs/technical/DOCKER_SETUP_VI.md). Từ thư mục gốc trên Windows, chạy các lệnh dưới đây. Chỉ chạy `init.ps1` khi chưa có `docker/.env`.

```powershell
Set-Location docker
powershell -NoProfile -ExecutionPolicy Bypass -File .\init.ps1
docker compose up -d --build --wait --wait-timeout 180
```

Mở [SportGo local](http://localhost:18080). Dùng Node 22 trở lên để chạy `node --test api-session.test.mjs`, `node check-pgadmin.mjs` và `node smoke.mjs` trong thư mục docker. Smoke test tạo và hủy đơn trong database Docker. Các script trong Back-end/tests đọc cấu hình khác, cần xác minh đích kết nối trước khi chạy.

| Thư mục | Nội dung |
|---|---|
| [Front-end](Front-end/) | Trang khách hàng, thành phần dùng chung và build.mjs |
| [Front-end/host](Front-end/host/) | Trang chủ sân, mã xử lý trong Front-end/JS/host |
| [Front-end/admin](Front-end/admin/) | Trang quản trị, mã chính trong Front-end/JS/admin-module.js và Front-end/CSS/admin.css |
| Back-end/SportGo.Api | API .NET, controller, dịch vụ, repository và Dockerfile triển khai |
| Back-end/db/migrations | Lịch sử migration |
| docker | Compose, PostgreSQL, GoTrue, Mailpit, dữ liệu mẫu và kiểm thử local |
| scripts và docs/deployment | Kiểm tra CI và tài liệu triển khai |
| docs | Hướng dẫn Docker, tài liệu nhóm và bằng chứng học tập |

Xem [bàn giao Foundation](docs/technical/TEAM_HANDOVER.md), [thiết lập local](docs/technical/DEVELOPMENT_GUIDE.md), [phân module](docs/technical/MODULE_OWNERSHIP.md) và [Git workflow](docs/technical/GIT_WORKFLOW.md).

### Chạy trực tiếp ngoài Docker

Backend sử dụng ASP.NET Core 10, Dapper và Supabase PostgreSQL. Frontend chạy dưới dạng website tĩnh. Các phần bên dưới ghi lại phạm vi các buổi dự án trước khi tích hợp.

- Backend local mặc định ở `http://localhost:5292`. Chạy từ repo với `dotnet run --project Back-end/SportGo.Api --launch-profile http`.
- Mở `Front-end` bằng một HTTP static server ở cổng 5500. Dữ liệu sân và đơn đặt được đọc từ API.
- Cấu hình local và hosting nằm trong [hướng dẫn triển khai](docs/technical/DEPLOYMENT_GUIDE.md).
- Xem [tiến độ triển khai](docs/technical/IMPLEMENTATION_STATUS.md), [hợp đồng API](docs/technical/API_CONTRACT.md) và [kết quả kiểm thử](docs/technical/TEST_REPORT.md).

## 1. Giới thiệu

SportGo là website hỗ trợ người chơi tìm kiếm, so sánh và đặt lịch thuê sân thể thao trực tuyến tại TP.HCM. Dự án giải quyết tình trạng người chơi phải tìm thông tin trên nhiều kênh, liên hệ từng sân để hỏi giá và xác nhận lịch trống.

Website cho phép người dùng tìm sân theo môn thể thao, khu vực, khoảng giá và ngày giờ; xem thông tin chi tiết, kiểm tra lịch trống, đặt sân và lựa chọn dịch vụ bổ trợ trong cùng quy trình.

## 2. Khách hàng mục tiêu

- **Người thuê sân:** Sinh viên, người đi làm, nhóm bạn và đội thể thao tại TP.HCM.
- **Đơn vị cung cấp sân:** Chủ sân hoặc cụm sân cung cấp thông tin sân, bảng giá và lịch trống cho hệ thống.

Phạm vi đồ án hiện tại tập trung phát triển phần mềm dành cho người đặt sân. Phần mềm quản lý riêng cho chủ sân nằm ngoài phạm vi chính.

## 3. Chức năng chính

- Đăng ký, đăng nhập và quản lý hồ sơ người dùng.
- Xem danh mục sân theo môn thể thao.
- Tìm kiếm và lọc sân theo khu vực, giá và ngày giờ.
- Xem chi tiết sân, hình ảnh, bảng giá, tiện ích và chính sách hủy.
- Xem lịch trống và kiểm tra xung đột khung giờ.
- Đặt sân và lựa chọn dịch vụ bổ trợ.
- Thanh toán mô phỏng hoặc QR thủ công.
- Xem và hủy đơn đặt theo điều kiện đã công bố.

## 4. Thành viên

- Lê Hoài An – Business Analyst.
- Nguyễn Lê Vân Khánh – UI/UX Designer.
- Nguyễn Đặng Ngọc Minh – Front-end (User).
- Lê Diễm Quỳnh – Front-end (Admin).
- Ngô Quốc Hùng – Back-end (1).
- Ngô Khánh Linh – Back-end (2).
- Trần Nữ Huyền My – QA.

## 5. Công nghệ dự kiến

Công nghệ cụ thể sẽ được nhóm thống nhất và cập nhật sau khi hoàn tất phân tích yêu cầu và kiến trúc hệ thống.

## 6. Kế hoạch thực hiện

1. Khảo sát website tương tự và xác định yêu cầu.
2. Thiết kế giao diện và quy trình nghiệp vụ.
3. Phát triển các chức năng cốt lõi.
4. Tích hợp frontend, backend và cơ sở dữ liệu.
5. Kiểm thử, sửa lỗi và hoàn thiện sản phẩm.
6. Hoàn thiện tài liệu và chuẩn bị trình bày.

## 7. Liên kết tài liệu

- Yêu cầu dự án: `REQUIREMENTS.md`
- Kế hoạch dự án: `PROJECT_PLAN.md`
- Hướng dẫn sử dụng AI: `AGENTS.md`
- Nhật ký sử dụng AI: `AI_USAGE_LOG.md`
- Phân tích website đối thủ: `docs/business/competitor-analysis.md`
- Quy trình nghiệp vụ: `docs/business/business-workflow.md`

## 8. Phạm vi MVP

Phiên bản đầu tiên sử dụng dữ liệu sân mẫu và ưu tiên hoàn thiện quy trình tìm kiếm, xem lịch trống, đặt sân và quản lý đơn. Thanh toán được triển khai ở mức mô phỏng hoặc QR thủ công; không xem đây là tích hợp thanh toán thực tế.

## Tài liệu các buổi học

[Buổi 2](docs/archive/README-buoi-2.md) và [Buổi 3](docs/archive/README-buoi-3.md) ghi lại cấu trúc và cách chạy ở từng thời điểm. Để chạy bản hiện tại, xem [Chạy bản tích hợp](#chạy-bản-tích-hợp).
