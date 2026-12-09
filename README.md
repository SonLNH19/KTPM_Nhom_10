# Thread Theory Store

Cửa hàng quần áo trực tuyến: giao diện **React 19 + Vite**, API **Express**, cơ sở dữ liệu **PostgreSQL 16**, chạy bằng **Docker Compose**. Dự án kèm bộ kiểm thử đơn vị, tích hợp và 179 ca kiểm thử API bằng Postman/Newman.

> Thanh toán chỉ là mô phỏng: không thu thập thông tin thẻ, không trừ tiền thật. Bản tin cũng chỉ được lưu vào database, không gửi email thật.

## Chức năng

**Khách hàng**
- Duyệt, tìm kiếm, lọc, sắp xếp sản phẩm theo danh mục; xem chi tiết, biến thể, gợi ý sản phẩm.
- Đăng ký, đăng nhập (JWT gửi qua header `Authorization: Bearer`, có refresh token và thu hồi token khi đăng xuất).
- Giỏ hàng, mã giảm giá, đặt hàng, hủy đơn, xem lịch sử đơn.
- Sổ địa chỉ, danh sách yêu thích, đánh giá và hỏi đáp sản phẩm, thông báo trong ứng dụng.
- Liên hệ hỗ trợ, đăng ký/hủy đăng ký bản tin.

**Quản trị** (`/secret-dashboard`, cần tài khoản admin)
- Quản lý sản phẩm (tạo, sửa, xóa, tải ảnh, đánh dấu nổi bật) và đơn hàng (cập nhật trạng thái).
- Duyệt đánh giá, quản lý khách hàng (đặt lại mật khẩu), tin nhắn liên hệ, người đăng ký, gửi bản tin.
- Thống kê doanh thu.

## Công nghệ

| Phần | Thư viện chính |
|---|---|
| Frontend | React 19, React Router 7, Zustand, Tailwind CSS 3, Framer Motion, Recharts, Axios |
| Backend | Express 4, `pg`, `jsonwebtoken`, `bcryptjs` |
| Database | PostgreSQL 16 (Docker), migration SQL tự chạy khi API khởi động |
| Kiểm thử | Vitest, Testing Library, Supertest, Newman |
| CI | GitHub Actions: test, lint, build, `npm audit` |

## Chạy nhanh (Docker)

Cần cài **Docker Desktop** và mở nó trước (Docker Engine phải đang chạy).

```powershell
docker compose up --build
```

Mở <http://localhost:5000>. Lần đầu sẽ mất vài phút để tải image và cài thư viện. Từ lần sau, nếu không đổi dependency/Dockerfile/Compose, chỉ cần `docker compose up`.

Chế độ này dùng `compose.override.yaml`: frontend chạy Vite dev server (tự cập nhật khi sửa code), backend chạy bằng nodemon (tự khởi động lại khi sửa code).

Dừng: `Ctrl+C`, rồi `docker compose down`. Dữ liệu và ảnh tải lên nằm trong Docker volume nên không mất. **Không** dùng `docker compose down -v` nếu muốn giữ dữ liệu.

### Tài khoản admin demo

| Email | Mật khẩu |
|---|---|
| `admin@thread.local` | `admin123` |

Tài khoản được tạo khi API khởi động (chỉ khi email chưa tồn tại). Chỉ dùng trên máy local; trước khi đưa ra mạng công cộng, tạo `.env` từ `.env.example` và đổi `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.

### Bản dựng production

Bỏ qua `compose.override.yaml`, build frontend rồi để Express phục vụ file tĩnh:

```powershell
docker compose -f compose.yaml up --build
```

Mở <http://localhost:5000>. Sau khi sửa code cần build lại image.

### Deploy lên Vercel (miễn phí)

Vercel phục vụ frontend từ `frontend/dist` và chạy API dưới dạng serverless function ([api/index.js](api/index.js), cấu hình trong [vercel.json](vercel.json)). Vercel không có PostgreSQL miễn phí sẵn, nên dùng [Neon](https://neon.tech) (gói Free).

1. **Tạo database Neon**: đăng ký Neon, tạo project, copy hai chuỗi kết nối: bản *Pooled* (host có `-pooler`) cho Vercel và bản *Direct* cho bước 2. Cả hai phải có `?sslmode=require`.
2. **Tạo bảng và tài khoản admin** (chạy một lần từ máy mình, trong PowerShell):

   ```powershell
   $env:DATABASE_URL = "<chuỗi Direct của Neon>"
   $env:JWT_SECRET = "tam-thoi"
   $env:ADMIN_EMAIL = "<email admin>"
   $env:ADMIN_PASSWORD = "<mật khẩu mạnh>"
   npm start
   ```

   Khi thấy `Thread Theory running`, nhấn `Ctrl+C`. Migration và tài khoản admin đã được tạo trên Neon.
3. **Import vào Vercel**: đăng nhập [vercel.com](https://vercel.com) bằng GitHub → **Add New → Project** → chọn repo → Framework Preset **Other**, Root Directory là thư mục gốc repo (giữ nguyên nếu repo chỉ chứa dự án này).
4. **Environment Variables** trong Vercel:

   | Tên | Giá trị |
   |---|---|
   | `DATABASE_URL` | Chuỗi *Pooled* của Neon |
   | `JWT_SECRET` | Chuỗi ngẫu nhiên dài (ví dụ từ `node -e "console.log(crypto.randomUUID()+crypto.randomUUID())"`) |

5. Bấm **Deploy**. Sau đó mỗi lần push lên nhánh `main`, Vercel tự deploy lại.

Giới hạn trên Vercel: ảnh tải lên được lưu thẳng trong database (base64) vì serverless không có ổ đĩa lâu dài; mỗi request tối đa 4,5 MB nên ảnh tải lên nên nhỏ hơn khoảng 3 MB. Khi thêm migration mới, chạy lại bước 2 (hoặc `npm run db:migrate` với `DATABASE_URL` của Neon).

## Cổng và dịch vụ

| Dịch vụ | Cổng | Ghi chú |
|---|---|---|
| `web` | 5000 | Giao diện (dev: Vite, proxy `/api` sang `api`; production: Express phục vụ cả UI và API) |
| `api` | 5001 (trong mạng Docker) | Chỉ có ở chế độ dev |
| `db` | `127.0.0.1:5433` | Database `thread`, user/mật khẩu `thread`/`thread` |
| `test-db` | 5434 | Database kiểm thử `thread_test`, dữ liệu trong tmpfs (mất khi dừng) |
| API Postman | 5011 | API riêng nối vào `test-db`, xem [tests/postman/README.md](tests/postman/README.md) |

Kết nối pgAdmin: Host `localhost`, Port `5433`, Database `thread`, Username/Password `thread`. Schema có 14 bảng và 28 sản phẩm mẫu; chi tiết ở [database/README.md](database/README.md).

## Biến môi trường

Xem [.env.example](.env.example). Docker Compose đã có giá trị mặc định cho môi trường local.

| Biến | Ý nghĩa |
|---|---|
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL |
| `JWT_SECRET` | Khóa ký JWT — **bắt buộc đổi** khi triển khai |
| `PORT` | Cổng API (mặc định 5000; `.env.example` đặt 5001 cho dev cùng Vite) |
| `UPLOAD_DIR` | Thư mục lưu ảnh sản phẩm tải lên |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Tài khoản admin được tạo khi khởi động |
| `NODE_ENV` | `production` thì Express phục vụ `frontend/dist`; `test` thì không tự chạy server |
| `TEST_DATABASE_URL` | Database cho test tích hợp/Postman (tên phải kết thúc bằng `test`) |

## Chạy không dùng Docker cho ứng dụng

Cần Node.js 22 và một PostgreSQL đang chạy (có thể chỉ bật `db` bằng `docker compose up db`).

```powershell
npm install
npm install --prefix frontend
copy .env.example .env        # PORT=5001 vì Vite chuyển /api sang cổng này
npm run dev:backend           # API
npm run dev --prefix frontend # Vite dev server, mở địa chỉ nó in ra
```

## Lệnh npm

| Lệnh | Tác dụng |
|---|---|
| `npm run dev` | `docker compose up --build` |
| `npm start` | Chạy API (tự áp dụng migration) |
| `npm run dev:backend` | Chạy API với nodemon |
| `npm run db:migrate` | Chỉ chạy migration |
| `npm run build` | Cài dependency và build frontend |
| `npm test` | Test API (mock) + test frontend |
| `npm run test:integration` | Test tích hợp với PostgreSQL thật |
| `npm run test:all` | Cả hai loại trên |
| `npm run test:postman` | Seed dữ liệu rồi chạy bộ Postman bằng Newman |
| `npm run lint` / `npm run format` | ESLint / Prettier cho frontend và backend |

## Kiểm thử

**Test đơn vị và giao diện** — không cần database:

```powershell
npm test
```

**Test tích hợp với PostgreSQL** — dùng database riêng `thread_test` ở cổng 5434, không đụng dữ liệu ứng dụng. Test từ chối chạy nếu tên database không kết thúc bằng `test`.

```powershell
docker compose -f compose.test.yaml up -d --wait
npm run test:integration
docker compose -f compose.test.yaml down
```

**Test API bằng Postman/Newman** — 179 ca kiểm thử, cần API chạy ở cổng 5011 nối vào `test-db`. Hướng dẫn từng bước ở [tests/postman/README.md](tests/postman/README.md).

Kế hoạch kiểm thử và danh sách test case: [tests/TEST_PLAN.md](tests/TEST_PLAN.md). Tài liệu test case Postman: [docs/Postman_Test_Cases.docx](docs/Postman_Test_Cases.docx).

## Cấu trúc thư mục

```
.
├── backend/
│   ├── local-server.js     # Toàn bộ API Express và kết nối PostgreSQL
│   ├── migrate.js          # Áp dụng migration, ghi lịch sử vào schema_migrations
│   └── run-migrations.js   # Script cho `npm run db:migrate`
├── database/               # Migration SQL 001–004 và tài liệu schema
├── frontend/
│   ├── public/             # Ảnh danh mục/sản phẩm mẫu
│   └── src/
│       ├── pages/          # Các trang (Home, Shop, Cart, Admin, ...)
│       ├── components/     # Thành phần giao diện và các tab quản trị
│       ├── stores/         # State Zustand (user, cart, product, order, notification)
│       └── lib/            # Axios, lưu token, nhãn danh mục
├── tests/
│   ├── auth.flow.test.js   # Test API với Supertest
│   ├── integration/        # Test với PostgreSQL thật
│   ├── postman/            # Collection, environment, script seed
│   └── TEST_PLAN.md
├── docs/                   # Tài liệu test case
├── compose.yaml            # Bản production: db + web
├── compose.override.yaml   # Bản dev: thêm api, hot reload
├── compose.test.yaml       # Database kiểm thử
└── Dockerfile              # Multi-stage: dev, build, production
```

## API

Tất cả endpoint nằm dưới `/api`:

| Nhóm | Đường dẫn |
|---|---|
| Xác thực | `/auth/signup`, `/auth/login`, `/auth/logout`, `/auth/refresh-token`, `/auth/profile` |
| Sản phẩm | `/products`, `/products/:id`, `/products/featured`, `/products/category/:category`, `/products/recommendations`, `/products/:id/feature` |
| Giỏ hàng, mã giảm giá | `/cart`, `/cart/:id`, `/coupons`, `/coupons/validate` |
| Thanh toán, đơn hàng | `/payments/create-checkout-session`, `/payments/checkout-success`, `/orders`, `/orders/:id`, `/orders/:id/cancel`, `/orders/:id/status`, `/orders/admin` |
| Tài khoản | `/account/profile`, `/account/addresses`, `/account/wishlist`, `/account/reviews/:productId`, `/account/admin/customers` |
| Đánh giá, hỏi đáp | `/reviews`, `/reviews/:id`, `/questions/:productId`, `/questions/:id` |
| Hỗ trợ | `/support/contact`, `/support/subscribe`, `/support/unsubscribe`, `/support/subscribers`, `/support/newsletter/send` |
| Khác | `/notifications`, `/analytics`, `/health` |

Ví dụ request/response đầy đủ xem trong collection Postman.

## Xử lý sự cố

- **Không kết nối được Docker**: mở Docker Desktop, đợi Engine sẵn sàng rồi chạy lại.
- **Cổng 5000/5433/5434 đã bị dùng**: dừng chương trình đang chiếm cổng, hoặc đổi cổng trong file Compose.
- **Trang mở nhưng không có dữ liệu**: xem log `api` và `db`; đợi PostgreSQL báo healthy rồi tải lại trang.
- **Không đăng nhập được admin demo**: admin chỉ được tạo nếu email chưa tồn tại. Nếu đã đổi mật khẩu trước đó, mật khẩu trong `.env` không ghi đè.
- **Muốn reset toàn bộ dữ liệu**: `docker compose down -v` (xóa cả database và ảnh tải lên).

## Ghi chú

Ảnh sản phẩm mẫu dùng ảnh danh mục trong `frontend/public`; một số sản phẩm cùng danh mục dùng chung ảnh. Ảnh tải lên được lưu trong volume `product_images`.
