# Render Web Service

Service đang chạy tại https://sportgo-final-project.onrender.com. Giữ service hiện tại; thêm Cors__AllowedOrigins__0 với https://sportgo-five.vercel.app rồi áp dụng thay đổi. Blueprint mẫu chỉ dành cho tạo service mới.
| Setting | Giá trị nhập | Giải thích |
| --- | --- | --- |
| Name | Giữ tên service đang chạy | sportgo-api chỉ là tên khi tạo mới theo Blueprint |
| Language / Runtime | Docker | ASP.NET Core 10 |
| Branch | main | Nhánh hiện tại, cần chứa snapshot đã duyệt |
| Region | Singapore | Khớp render.yaml |
| Root Directory | SportGo_project/Back-end | Chứa SportGo.Api và certs |
| Dockerfile Path | ./SportGo.Api/Dockerfile | Tương đối với Root Directory |
| Docker Build Context | . | Bao gồm CA và project |
| Docker Command | Để trống | ENTRYPOINT dotnet SportGo.Api.dll |
| Build Command | N/A | Dockerfile restore và publish |
| Instance Type | Free | Free có thể ngủ và khởi động lại khi nhận traffic |
| Health Check Path | /api/health | Liveness; thử /api/health/database riêng |
| Auto Deploy | Off | Deploy thủ công bản đã duyệt |

Dockerfile đặt Production, chạy non-root và mặc định dùng port runtime 8080 khi không có PORT. Render cung cấp PORT và app bind 0.0.0.0. Render kết thúc HTTPS trước Kestrel. Source không có HTTPS redirection hay trust forwarded headers toàn cục. Địa chỉ IP trên request sau ingress có thể là proxy, cần xác minh trước khi nghiệm thu VNPay. Không chạy migration khi startup. [Render monorepo](https://render.com/docs/monorepo-support) · [Render services](https://render.com/docs/web-services) · [Render Free](https://render.com/docs/free)
