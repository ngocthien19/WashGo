# Hướng dẫn đóng góp — WashGo Frontend

Tài liệu này ghi lại các quy ước mà nhóm áp dụng khi phát triển frontend WashGo (React, Vite, Redux, Vitest, Playwright). Mọi thay đổi gửi vào repository cần tuân theo các quy ước dưới đây.

## 1. Nhánh

| Nhánh | Vai trò |
|---|---|
| `main` | Bản ổn định, tự động triển khai lên Vercel (https://washgo-tth.vercel.app). |
| `<loại>/<thành-viên>/<chức-năng>` | Nhánh làm việc, tách từ `main` mới nhất. Ví dụ: `feat/ngocthien/customer_payment`, `fix/ngochuu/password_whitespace`. |

- `<loại>` dùng cùng tập giá trị với commit: `feat`, `fix`, `test`, `style`, `docs`, `refactor`, `perf`, `chore`, `ci`.
- Mỗi nhánh chỉ phục vụ một chức năng hoặc một lỗi; nên gộp trong 1–2 ngày.
- Luôn `git pull` nhánh `main` trước khi tách nhánh mới; gộp `main` vào nhánh của mình và tự giải quyết xung đột trước khi yêu cầu review.
- Không push trực tiếp lên `main`; thay đổi đi vào `main` qua Pull Request.

## 2. Commit message

Theo [Conventional Commits](https://www.conventionalcommits.org/):

```
<loại>(<phạm-vi>): <mô tả ngắn bằng tiếng Anh, thể mệnh lệnh>
```

Ví dụ: `feat(merchant): add actual quantity confirmation dialog`, `fix(auth): block whitespace in password fields`, `test(e2e): cover admin assignment flow`.

- Một commit chứa một thay đổi có ý nghĩa; không dùng message vô nghĩa như `update`, `fix`, `done`.
- Không commit `dist/`, `coverage/`, `test-results/`, `playwright-report/` hoặc báo cáo trong `tests/ci/results/`.

## 3. Pull Request và review

- PR nhắm vào `main`; tiêu đề theo cùng định dạng với commit.
- Mỗi PR cần ít nhất một thành viên khác tác giả xem xét trước khi gộp.
- Workflow **Frontend CI** phải đạt toàn bộ các job (production build, phân tích mã và ESLint, unit/integration, E2E 3 shard, quét bảo mật, đóng gói Docker) trước khi gộp.
- Thay đổi giao diện nên kèm ảnh chụp trước/sau trong PR; thay đổi phụ thuộc hợp đồng API cần ghi rõ endpoint backend liên quan.

## 4. Tổ chức mã nguồn

| Thư mục | Nội dung |
|---|---|
| `src/pages/<vai trò>/` | Trang của Admin, Customer, Merchant, Shipper và Auth |
| `src/components/` | Thành phần dùng chung và UI cơ sở |
| `src/layouts/` | Bố cục theo vai trò |
| `src/apis/` | API client theo vai trò; mọi lời gọi HTTP đi qua lớp này |
| `src/redux/` | Store và slice |
| `src/routes/` | Router và kiểm tra quyền truy cập |
| `src/i18n/` | Bản dịch tiếng Việt/tiếng Anh và thông điệp đồng bộ mã lỗi backend |
| `src/utils/` | Tiện ích HTTP, xác thực, định dạng, kiểm tra dữ liệu |
| `src/hooks/` | React hook dùng chung |
| `tests/e2e/<vai trò>/` | Kịch bản Playwright theo vai trò, fixture và helper |

## 5. Quy ước lập trình

Quy ước được kiểm tra tự động bằng ESLint (`eslint.config.js`). Các điểm chính:

- Thụt lề 2 dấu cách; chuỗi dùng nháy đơn; không dùng dấu chấm phẩy cuối câu lệnh.
- Luôn có ngoặc nhọn cho khối lệnh (`curly: all`), kiểu ngoặc `1tbs`.
- JSX: mỗi dòng tối đa một thuộc tính khi thẻ có nhiều thuộc tính; thụt lề JSX 2 dấu cách; JSX nhiều dòng đặt trong ngoặc tròn.
- Tuân thủ quy tắc React Hooks (`rules-of-hooks` là lỗi, `exhaustive-deps` là cảnh báo cần xem xét).
- Component đặt tên `PascalCase`; hook bắt đầu bằng `use`; biến và hàm `camelCase`.
- Import từ `src` qua alias `~/`; không gọi HTTP trực tiếp trong component mà đặt trong `src/apis`.
- Dùng component và bản dịch dùng chung; nội dung mới phải có đủ tiếng Việt và tiếng Anh. Lỗi từ backend hiển thị theo mã lỗi (`meta.code`), không hiển thị chuỗi thô.
- Form dùng `react-hook-form` và `yup`; dùng lại quy tắc chung, ví dụ số điện thoại gồm đúng 10 chữ số bắt đầu bằng 0, mật khẩu không chứa khoảng trắng.
- Giá, điểm thưởng, hoa hồng, quyền thao tác và trạng thái thanh toán lấy theo dữ liệu backend; không tự tính lại ở frontend.
- Thao tác ghi gửi kèm `expectedVersion` khi API yêu cầu và xử lý trường hợp dữ liệu đã bị thay đổi.

## 6. Kiểm thử và kiểm tra trước khi mở PR

```bash
npm ci
npm run lint            # 0 lỗi
npm run test            # Vitest
npm run test:coverage   # ngưỡng: lines ≥ 70%, branches ≥ 60%
npm run test:e2e        # Playwright (Chromium, API giả lập)
npm run build
```

- Unit/integration test đặt cạnh module với hậu tố `.test.js`/`.test.jsx` hoặc trong thư mục `__tests__`.
- Kịch bản E2E đặt trong `tests/e2e/<vai trò>/`, dùng API giả lập; không dùng tài khoản thật và không ghi dữ liệu vào backend thật.
- Mỗi lỗi được sửa cần có test hồi quy tương ứng.
- Không báo một bước kiểm tra là đạt nếu chưa thực sự chạy.

## 7. Bảo mật và cấu hình

- Không commit `.env`; chỉ cập nhật `.env.example`. Biến `VITE_*` được nhúng vào bundle công khai nên không chứa secret.
- Dùng `npm ci` để cài đúng lockfile; khi đổi phụ thuộc phải cập nhật `package-lock.json` và bảo đảm `npm audit` không có lỗ hổng High/Critical.
- Không đưa secret hoặc dữ liệu người dùng thật vào prompt khi dùng công cụ AI. Mã do AI đề xuất phải qua lint, kiểm thử và review như mã do người viết.
- Không tắt hoặc nới lỏng các cổng kiểm tra bảo mật (gitleaks, npm audit) để vượt qua CI.
