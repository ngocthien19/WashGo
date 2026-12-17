# WashGo — Frontend

Ứng dụng web cho hệ thống giặt sấy kết hợp locker WashGo. Khách hàng tìm dịch vụ, đặt đơn và theo dõi giao nhận; Merchant, Shipper và Admin sử dụng không gian làm việc riêng để vận hành hệ thống.

Repository này chứa **frontend**. Backend và cơ sở dữ liệu được chạy, cấu hình và triển khai riêng.

## Mục lục

- [Chức năng chính](#chức-năng-chính)
- [Công nghệ](#công-nghệ)
- [Yêu cầu môi trường](#yêu-cầu-môi-trường)
- [Cài đặt và chạy local](#cài-đặt-và-chạy-local)
- [Cấu hình môi trường](#cấu-hình-môi-trường)
- [Chạy bằng Docker](#chạy-bằng-docker)
- [Build và triển khai](#build-và-triển-khai)
- [Kiểm thử](#kiểm-thử)
- [CI](#ci)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Quy ước phát triển](#quy-ước-phát-triển)
- [Xử lý lỗi thường gặp](#xử-lý-lỗi-thường-gặp)

## Chức năng chính

| Vai trò | Chức năng |
| --- | --- |
| Customer | Khám phá dịch vụ và locker, tạo đơn, sử dụng ưu đãi/điểm thưởng, theo dõi đơn, thanh toán, đánh giá, khiếu nại và quản lý hồ sơ. |
| Merchant | Theo dõi hoạt động cửa hàng, xử lý đơn, phân công Shipper, quản lý dịch vụ, locker liên kết, lưu giữ/giao lại đồ và báo cáo. |
| Shipper | Theo dõi nhiệm vụ giao nhận, thực hiện bàn giao, xem lịch sử và quản lý hồ sơ/trạng thái làm việc. |
| Admin | Quản lý tài khoản, Merchant, đơn hàng, locker, dịch vụ, khuyến mãi, đánh giá, khiếu nại, tài chính và cài đặt hệ thống. |

Ứng dụng hỗ trợ tiếng Việt/tiếng Anh, giao diện sáng/tối, bố cục responsive và thông báo thời gian thực. Quyền truy cập và điều kiện thực hiện nghiệp vụ được xác nhận bởi backend.

Các luồng locker hiện phục vụ mô phỏng bằng PIN/QR, chưa tích hợp phần cứng thực tế. Kết quả thanh toán được xác nhận qua trạng thái backend; tham số chuyển hướng từ cổng thanh toán không tự chứng minh giao dịch thành công.

## Công nghệ

| Nhóm | Công nghệ |
| --- | --- |
| Giao diện | React 19, JavaScript, Vite 8 |
| Thiết kế | Tailwind CSS 4, Base UI/shadcn, Lucide, Framer Motion |
| Điều hướng và trạng thái | React Router, Redux Toolkit, Redux Persist |
| Form và validation | React Hook Form, Yup |
| API và thời gian thực | Axios, SignalR, Socket.IO Client |
| Bản đồ và QR | Leaflet/React Leaflet, qrcode.react, React QR Scanner, barcode-detector |
| Đa ngôn ngữ | i18next, react-i18next |
| Kiểm thử | Vitest, React Testing Library, Playwright |
| Đóng gói và CI | Docker, Nginx, GitHub Actions, Gitleaks, npm audit |

Phiên bản dependency cụ thể nằm trong [package.json](package.json) và [package-lock.json](package-lock.json).

## Yêu cầu môi trường

- **Node.js 22.12 trở lên thuộc nhánh 22.x**, đồng bộ với Node 22 trong Docker/CI.
- npm đi kèm Node.js và Git.
- Backend WashGo đang chạy nếu cần sử dụng nghiệp vụ thật; địa chỉ local mặc định là `http://localhost:5000`.
- Docker Engine/Docker Desktop cùng Docker Compose v2 nếu chạy bằng container hoặc chạy kiểm tra security/Docker smoke.
- PowerShell 7 (`pwsh`) nếu chạy các script CI `.ps1`.

## Cài đặt và chạy local

Mở terminal tại thư mục `wash-go`, nơi chứa `package.json`:

```sh
npm ci
```

Tạo file cấu hình local từ mẫu bằng một trong hai lệnh:

```powershell
# PowerShell
Copy-Item .env.example .env.local
```

```sh
# macOS / Linux
cp .env.example .env.local
```

Kiểm tra `API_PROXY_TARGET` trong `.env.local`, sau đó chạy:

```sh
npm run dev
```

Truy cập **http://localhost:5173**. Khởi động lại Vite sau khi thay đổi biến môi trường.

Trong development, trình duyệt gọi `/api`; Vite chuyển tiếp yêu cầu tới backend và bỏ tiền tố `/api`. Proxy hỗ trợ HTTP và WebSocket. Chạy frontend không tự khởi động backend hoặc cơ sở dữ liệu.

## Cấu hình môi trường

Tham khảo đầy đủ trong [.env.example](.env.example).

| Biến | Mặc định trong cấu hình mẫu | Mục đích |
| --- | --- | --- |
| `VITE_API_URL` | `/api` | Địa chỉ gốc API mà frontend sử dụng. |
| `API_PROXY_TARGET` | `http://localhost:5000` | Backend đích của Vite khi chạy local. |
| `VITE_GOOGLE_CLIENT_ID` | Rỗng | Public Web OAuth client ID để đăng nhập Google; phải khớp cấu hình backend. |
| `VITE_REVERSE_GEOCODING_URL` | `https://photon.komoot.io/reverse` | Endpoint tương thích Photon để tra cứu địa chỉ từ tọa độ. |
| `VITE_GEOAPIFY_API_KEY` | Trống | Khi có key, dùng Geoapify thay Photon; key trình duyệt công khai, giới hạn origin/referrer trong Geoapify. |
| `FE_PORT` | `5173` | Cổng frontend trên máy host khi chạy Docker Compose. |
| `BACKEND_URL` | `http://host.docker.internal:5000` | Backend đích của Nginx trong container. |

Địa chỉ bản đồ: thêm `VITE_GEOAPIFY_API_KEY` vào `.env.local` để chạy local (khởi động lại Vite), và vào Vercel → Settings → Environment Variables → Config → Production/Preview rồi Redeploy. Không đưa key vào Git. Giới hạn key cho `http://localhost:5173` và domain FE đang dùng theo hướng dẫn Geoapify. `VITE_REVERSE_GEOCODING_URL` chỉ áp dụng khi không có key Geoapify; không đặt URL Geoapify vào biến Photon này. Leaflet và tile bản đồ vẫn giữ nguyên. Docker truyền key qua build argument cùng tên; thay key phải build lại.

Các biến `VITE_*` được đưa vào mã frontend tại **thời điểm build** và có thể được đọc từ trình duyệt. Không đặt client secret, khóa cổng thanh toán hoặc bí mật backend vào các biến này.

Với Google sign-in, thêm origin frontend vào **Authorized JavaScript origins** của OAuth client trên Google Cloud, ví dụ `http://localhost:5173`. Cấu hình này độc lập với CORS của backend.

Đối với thanh toán online:

- Backend tạo URL thanh toán và quyết định số tiền.
- URL trả về frontend là `/payment/return`, ví dụ `http://localhost:5173/payment/return`.
- Cấu hình `VNPAY_RETURN_URL` và `MOMO_REDIRECT_URL` ở backend theo origin frontend. URL IPN vẫn trỏ tới backend: `/payment/vnpay-ipn` và `/payment/momo-ipn`.
- Kiểm thử gateway thật cần cấu hình provider và đường callback/IPN phù hợp ở backend.

## Chạy bằng Docker

Tại thư mục chứa [docker-compose.yml](docker-compose.yml):

```sh
docker compose --env-file .env.local up -d --build
```

Truy cập **http://localhost:5173**, hoặc cổng đã đặt trong `FE_PORT`.

Image dùng Node để build và Nginx để phục vụ SPA. Nginx hỗ trợ deep link, chuyển tiếp `/api` tới backend và hỗ trợ WebSocket. Compose chỉ chạy frontend.

`BACKEND_URL` phải là origin không có path hoặc dấu `/` cuối. Khi backend chạy trên host, dùng `host.docker.internal`; `localhost` bên trong container chỉ chính container đó. Upstream HTTPS phải có chứng chỉ được tin cậy.

Docker cố định `VITE_API_URL=/api`. Google client ID và endpoint geocoding được truyền qua build arguments; thay đổi các giá trị này cần build lại:

```sh
docker compose --env-file .env.local up -d --build frontend
```

Các lệnh thường dùng:

```sh
docker compose logs -f frontend
docker compose down
```

Health check `/healthz` xác nhận frontend/Nginx sẵn sàng, không xác nhận backend hoạt động. Cấu hình Nginx nằm trực tiếp trong [Dockerfile](Dockerfile); `BACKEND_URL` được thay khi container khởi động.

## Build và triển khai

```sh
npm run build
npm run preview
```

Kết quả build nằm trong `dist/`. `preview` dùng để kiểm tra bản build local, không thay thế máy chủ production và không có Vite development proxy `/api`.

Ở cấu hình hiện tại, `.env.production` đặt endpoint staging `https://washgo-be-staging.onrender.com` cho bản build thông thường. Có thể ghi đè bằng `.env.production.local` hoặc biến môi trường khi build. Endpoint production có độ ưu tiên cao hơn `VITE_API_URL` trong `.env.local`; Docker ghi đè bằng `/api` qua môi trường build.

Khi triển khai static hosting:

1. Build với `VITE_API_URL` và `VITE_GOOGLE_CLIENT_ID` phù hợp môi trường đích.
2. Phục vụ `dist/` và cấu hình SPA fallback về `index.html`; dự án đã có [vercel.json](vercel.json) cho Vercel.
3. Cấu hình backend CORS và Google OAuth cho origin frontend.
4. Dùng HTTPS để hỗ trợ camera/vị trí; localhost là ngoại lệ phục vụ phát triển.

## Kiểm thử

| Lệnh | Mục đích |
| --- | --- |
| `npm run lint` | Kiểm tra ESLint. |
| `npm test` | Chạy unit/integration test. |
| `npm run test:watch` | Chạy Vitest ở chế độ theo dõi thay đổi. |
| `npm run test:ci` | Chạy unit/integration test và xuất JUnit. |
| `npm run test:coverage` | Đo V8 coverage trên toàn bộ mã JS/JSX trong `src`; yêu cầu line ≥ 70%, branch ≥ 60%. |
| `npm run test:e2e` | Chạy browser test với API giả lập. |
| `npm run test:e2e:ci` | Chạy Playwright với 2 workers. |
| `npm run build` | Kiểm tra khả năng biên dịch production. |

Coverage W-05 được cấu hình tại `vitest.config.js`, dùng `@vitest/coverage-v8` cùng phiên bản Vitest. Phạm vi gồm toàn bộ `src/**/*.{js,jsx}`, kể cả file chưa được test import; chỉ loại trừ file `*.test.js`, `*.test.jsx` và thư mục hỗ trợ kiểm thử `src/test/`. Tài nguyên tĩnh không thuộc mẫu JS/JSX; thư viện ngoài `src` không được tính. Không loại trừ trang giao diện hay nhánh lỗi để nâng tỷ lệ.

Lệnh coverage xuất báo cáo HTML tại `coverage/index.html`, số liệu tại `coverage/coverage-summary.json`, dữ liệu chi tiết tại `coverage/coverage-final.json` và LCOV tại `coverage/lcov.info`. Lệnh trả mã lỗi khi chưa đạt một trong hai ngưỡng, kể cả khi các test đều đạt. Khi ghi báo cáo đồ án, dùng số đo toàn bộ suite, kèm commit, thời điểm và cấu hình; không dùng kết quả chạy riêng một nhóm test làm số liệu toàn dự án.

Playwright tự khởi động Vite tại port **5180**, mode `e2e`. Trên Windows, mặc định dùng Microsoft Edge đã cài; trên nền tảng khác dùng Chromium của Playwright:

```sh
npx playwright install chromium
npm run test:e2e
```

Có thể chọn Chrome đã cài trên Windows:

```powershell
$env:PLAYWRIGHT_BROWSER_CHANNEL = 'chrome'
npm run test:e2e
```

Chạy một phạm vi kiểm thử:

```sh
npx vitest run src/pages/customer/Profile/profileSchema.test.js
npm run test:e2e -- tests/e2e/customer/customer-profile.spec.js --workers=1
```

Chạy các lệnh Playwright tuần tự để tránh dùng chung thư mục kết quả. E2E dùng API giả lập, không tạo đơn hoặc thanh toán thật; không thay thế kiểm thử tích hợp gateway/backend thực tế.

Các script bổ sung, chạy bằng PowerShell 7 tại thư mục dự án:

```powershell
./tools/ci/Analyze.ps1
./tools/ci/Security.ps1
./tests/ci/Run-DockerSmoke.ps1
```

Security scan và Docker smoke cần Docker đang hoạt động. Docker smoke dùng upstream giả lập và project riêng, mặc định port `5380`; có thể đổi bằng tham số `-Port`.

Báo cáo nằm trong các thư mục được Git bỏ qua: `tests/ci/results/`, `test-results/`, `playwright-report/` và `coverage/`. Khi đặt `CI=true`, Playwright bật HTML/JUnit reporter, retry và khởi động Vite mới theo cấu hình CI.

## CI

Workflow [Frontend CI](.github/workflows/frontend-ci.yml) chạy khi mở pull request vào `main`, push lên `main` hoặc được kích hoạt thủ công.

Các bước kiểm tra gồm:

1. Build production với Node.js 22.
2. Kiểm tra whitespace, cú pháp PowerShell và ESLint.
3. Chạy unit/integration test.
4. Chạy browser test trên Chromium, chia 3 shards.
5. Quét lịch sử Git bằng Gitleaks và dependency bằng npm audit, bao gồm dependency phát triển và gián tiếp.
6. Build image và kiểm tra Nginx/proxy với upstream giả lập sau khi các bước trước thành công.

Secret bị phát hiện, lỗ hổng High/Critical hoặc lỗi không hoàn tất scan sẽ làm pipeline thất bại. Artifact được giữ 14 ngày. Workflow hiện kiểm tra và đóng gói, chưa tự publish image hoặc deploy ứng dụng.

## Cấu trúc thư mục

```text
wash-go/
├── .github/workflows/    # GitHub Actions
├── public/              # Tài nguyên static
├── src/
│   ├── apis/            # API client theo vai trò và API dùng chung
│   ├── assets/          # Ảnh, logo và tài nguyên giao diện
│   ├── components/      # Thành phần dùng chung và UI
│   ├── hooks/           # React hooks
│   ├── i18n/            # Bản dịch tiếng Việt/tiếng Anh
│   ├── layouts/         # Bố cục theo vai trò
│   ├── pages/           # Trang Admin, Customer, Merchant, Shipper, Auth
│   ├── redux/           # Store và slices
│   ├── routes/          # Router và kiểm tra quyền truy cập
│   ├── test/            # Hỗ trợ unit/integration test
│   └── utils/           # Tiện ích HTTP, auth, dữ liệu và nghiệp vụ
├── tests/
│   ├── ci/              # Docker smoke và tài nguyên kiểm tra CI
│   └── e2e/             # Browser test theo vai trò và helpers
├── tools/ci/            # Script phân tích và security scan
├── .env.example         # Cấu hình mẫu
├── docker-compose.yml   # Chạy container frontend
├── Dockerfile           # Build frontend và cấu hình Nginx
└── package.json         # Scripts và dependencies
```

## Quy ước phát triển

- Dùng `npm ci` để cài đúng lockfile; cập nhật `package-lock.json` khi đổi dependency.
- Import từ `src` qua alias `~/`; đặt API client trong `src/apis` thay vì gọi HTTP rải rác trong giao diện.
- Dùng component UI và bản dịch chung; bổ sung cả tiếng Việt lẫn tiếng Anh cho nội dung mới.
- Giá, điểm thưởng, hoa hồng, quyền thao tác và trạng thái thanh toán phải theo hợp đồng backend.
- Giữ unit/integration test cạnh module; browser test đặt trong `tests/e2e` theo vai trò. Không dùng tài khoản thật hoặc ghi dữ liệu backend thật trong test tự động.
- Chạy lint, kiểm thử liên quan và build trước khi đưa thay đổi lên review. Không tắt security gate để bỏ qua phát hiện.

## Xử lý lỗi thường gặp

| Hiện tượng | Cách kiểm tra |
| --- | --- |
| API local lỗi kết nối/proxy | Kiểm tra backend đang chạy, `API_PROXY_TARGET` và khởi động lại Vite sau khi đổi `.env.local`. |
| Google báo origin không được phép | Kiểm tra client ID giữa FE/BE và Authorized JavaScript origins trên Google Cloud. |
| Đã đổi `VITE_*` nhưng Docker vẫn dùng giá trị cũ | Build lại image; restart container không thay đổi cấu hình đã nhúng trong JavaScript. |
| Container không gọi được backend trên host | Dùng `host.docker.internal` thay vì `localhost` trong `BACKEND_URL`; kiểm tra cổng backend được publish. |
| Refresh trang con bị 404 | Cấu hình SPA fallback về `index.html` trên hosting. |
| Playwright không tìm thấy trình duyệt | Cài Chromium hoặc chọn đúng browser channel đã cài bằng `PLAYWRIGHT_BROWSER_CHANNEL`. |
| Camera/vị trí không hoạt động | Dùng HTTPS hoặc localhost, kiểm tra quyền trình duyệt và thao tác cho phép của người dùng. |
| Security gate thất bại | Xem artifact Gitleaks/npm audit, xử lý secret hoặc nâng dependency liên quan; không bỏ qua scan. |
