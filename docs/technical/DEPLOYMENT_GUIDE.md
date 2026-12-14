# Chạy và triển khai SportGo

Để nhập cấu hình Production từng bước, xem [bộ tài liệu triển khai](../../deployment/DEPLOYMENT_GUIDE.md).

```text
SPORTGO_final-project/
├── render.yaml
└── SportGo_project/
    ├── Front-end/                 # Vercel
    │   ├── *.html, host/, admin/
    │   ├── CSS/, JS/, images/
    │   ├── build.mjs
    │   └── vercel.json
    └── Back-end/                  # Render
        ├── SportGo.Api/
        │   ├── Controllers/, Services/, Repositories/
        │   ├── Program.cs
        │   └── Dockerfile
        └── certs/prod-ca-2021.crt
```

## Local

1. Sử dụng .NET SDK 10. Tại `SportGo_project/Back-end`, cấu hình `.env` dựa trên `.env.example`. Giữ giá trị tuyệt mật trong máy.
2. Chạy `dotnet restore SportGo_project/Back-end/SportGo.Api` và `dotnet run --project SportGo_project/Back-end/SportGo.Api --launch-profile http`.
3. Xác minh `/api/health`, `/api/health/database` và `/swagger` trên cổng 5292.
4. Dùng Live Server hoặc một HTTP static server với root là `SportGo_project/Front-end`, cổng 5500. Khởi chạy từ `localhost` hoặc `127.0.0.1`.

Development đọc DATABASE_URL trong `.env` nếu chưa có cấu hình môi trường cho kết nối. URI được chuyển bằng Npgsql builder với thông tin đăng nhập giải mã một lần. CA đi kèm được sao vào output và publish. Nếu dùng User Secrets để cấu hình thủ công, truyền JSON qua stdin vào `dotnet user-secrets set --project SportGo_project/Back-end/SportGo.Api` và kiểm tra mã thoát. Không ghi giá trị secret vào tham số CLI.

## Render

| Render Field | Value |
| --- | --- |
| Service Type | Web Service |
| Name | sportgo-api |
| Runtime | Docker |
| Region | Singapore |
| Branch | develop cho tích hợp sau khi Leader công bố nhánh, main cho bản ổn định được duyệt |
| Root Directory | `SportGo_project/Back-end` |
| Dockerfile Path | `./SportGo.Api/Dockerfile` |
| Docker Build Context | `.` tương đối với Root Directory |
| Docker Command | Để trống, dùng ENTRYPOINT trong Dockerfile |
| Health Check Path | `/api/health` |
| Instance Type | Free |
| Auto-Deploy | Off đến khi xác minh lần triển khai đầu |

Docker build context phải chứa cả `SportGo.Api/` và `certs/prod-ca-2021.crt`. Khi chạy từ root repo, lệnh tương đương là `docker build -f SportGo_project/Back-end/SportGo.Api/Dockerfile SportGo_project/Back-end`. Render diễn giải cả Dockerfile và context từ Root Directory. [Render monorepo settings](https://render.com/docs/monorepo-support)

Dùng Web Service, runtime Docker, Root Directory `SportGo_project/Back-end`, Dockerfile `SportGo.Api/Dockerfile` và build context là root Backend. Health Check Path là `/api/health`. Xác minh thêm `/api/health/database` sau mỗi lần deploy. Kestrel nhận cổng `PORT` từ Render và HTTPS kết thúc ở ingress.

Gói Free phù hợp cho demo. Render ghi nhận thời gian chờ khởi động lại sau 15 phút không có request và giới hạn 750 giờ mỗi workspace mỗi tháng. IPN cần URL HTTPS công khai có thể phản hồi đúng hạn, bao gồm khi dịch vụ đang khởi động. Kiểm tra hạn mức dự án trước khi triển khai. [Render Free web services](https://render.com/docs/free)

| Biến | Giá trị |
| --- | --- |
| ASPNETCORE_ENVIRONMENT | Production, đã đặt trong Dockerfile |
| PORT | Render cung cấp, Kestrel lắng nghe 0.0.0.0 |
| ConnectionStrings__DefaultConnection | Connection string Npgsql dùng Session Pooler, ưu tiên tài khoản DB có quyền tối thiểu |
| Database__RootCertificate | Tùy chọn để chỉ định file CA nếu khác CA đi kèm |
| Supabase__Url | URL HTTPS của project |
| Supabase__PublishableKey | Publishable key của project |
| SUPABASE_SERVICE_ROLE_KEY | Service-role key chỉ dành cho backend Admin để tạo/xóa tài khoản; lưu trong Render Environment, không đưa vào repository |
| Cors__AllowedOrigins__0 | Origin HTTPS của Vercel |
| VnPay__TmnCode | Mã Merchant Sandbox |
| VnPay__HashSecret | Secret Merchant Sandbox |
| VnPay__Url | URL PAY Sandbox trong tài liệu chính thức |
| VnPay__ReturnUrl | URL HTTPS tới `booking-history.html` trên Vercel |

Đăng ký IPN URL với VNPay là `https://<api-host>/api/payments/vnpay/ipn`. Return URL chỉ phục vụ giao diện. [Đặc tả VNPay PAY](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html)

## Vercel

Chọn Root Directory `SportGo_project/Front-end`, preset **Other** và Node.js 22.x trở lên cho bước build. File `vercel.json` đặt Build Command là `node build.mjs` và Output Directory là `dist`. Thêm biến `SPORTGO_API_URL` với giá trị là origin HTTPS Render, ví dụ `https://sportgo-api.onrender.com` nếu đó là URL thực tế. Giá trị không có hậu tố `/api`. Script đưa origin công khai này vào các trang tĩnh khi build. [Vercel project configuration](https://vercel.com/docs/project-configuration/vercel-json)

1. Deploy Render trước và lấy URL thật từ Dashboard. Có thể dùng cấu hình thủ công ở trên hoặc import Blueprint `render.yaml` nếu chưa tạo Web Service. Nếu service đã có, dùng cấu hình thủ công để tránh tạo thêm service.
2. Deploy Vercel với `SPORTGO_API_URL`.
3. Trên Render, đặt `Cors__AllowedOrigins__0` thành origin HTTPS chính xác của Vercel, không kèm đường dẫn hoặc dấu slash cuối, rồi áp dụng lại deployment. Với domain phụ, dùng index tiếp theo.
4. Mở trang chủ, `/profile.html`, `/host/` và `/admin/` trên Vercel để kiểm tra. Chỉ nhập DB credentials và secret thanh toán ở Render.

## Xác minh sau triển khai

Render kết thúc TLS ở ingress và chuyển HTTP tới Kestrel. Không thêm redirect HTTPS vòng lặp trong container. Endpoint health ứng dụng kiểm tra process, database health phải xác minh riêng. Forwarded headers/IP của khách cần đánh giá trên Render trước khi dựa vào IP cho nghiệp vụ hoặc logging. Kiểm tra CA và TLS trong container Linux khi có Docker.

Xác minh HTTPS, health, danh mục và luồng Auth qua cả hai URL thực. Chạy thử Customer đặt sân, kiểm tra Host gửi và Admin duyệt, xác minh callback Sandbox và đối chiếu với trạng thái booking. Hiện mới xác minh publish local. Cần quyền triển khai từ chủ dự án và cấu hình Merchant trước khi chạy bước công khai.
