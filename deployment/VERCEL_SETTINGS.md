# Vercel Project Settings

Project hiện có gắn domain https://sportgo-five.vercel.app. Production đang trả 404. Sau khi push, chọn đúng Root Directory, kiểm tra build log có node build.mjs và deployment dùng đúng SHA mới trước khi kiểm tra domain.
| Setting | Giá trị | Giải thích |
| --- | --- | --- |
| Project Name | Giữ project đang gắn sportgo-five.vercel.app | Chỉ tạo project mới khi đã quyết định chuyển domain |
| Framework Preset | Other | HTML đa trang, CSS và ES modules |
| Root Directory | SportGo_project/Front-end | Chứa vercel.json |
| Install Command | Bỏ trống | vercel.json đặt chuỗi rỗng để bỏ bước cài |
| Build Command | node build.mjs | Tạo bản tĩnh và nhúng origin công khai |
| Output Directory | dist | Chỉ chứa trang và asset public |
| Node.js Version | 22.x | Build tool, frontend chạy trong browser |
| Production Branch | main | Chọn snapshot đã duyệt |

SPORTGO_API_URL là origin HTTPS của Render, không /api. Đặt Production. Chỉ bật Preview khi chọn API phù hợp và cấp đúng origin preview trong CORS. Development qua Live Server dùng localhost:5292; chạy build local cần cung cấp một origin HTTPS. Trang đa HTML dùng /index.html, /profile.html, /host/index.html, /admin/index.html và các route trang thực. Không có SPA catch-all. [Vercel build](https://vercel.com/docs/builds/configure-a-build) · [Node versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
