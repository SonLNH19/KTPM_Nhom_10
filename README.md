# Thread Theory Store

Ứng dụng cửa hàng quần áo gồm giao diện React/Vite, API Express và cơ sở dữ liệu PostgreSQL. Thanh toán hiện chỉ là mô phỏng: ứng dụng không thu thập thông tin thẻ và không trừ tiền thật. Bản chạy phát triển dùng Docker Compose để khởi động cả ba dịch vụ.

## Chạy dự án bằng Visual Studio Code

### Cần chuẩn bị

- Cài Visual Studio Code.
- Cài Docker Desktop và mở ứng dụng này trước khi chạy.
- Trong Docker Desktop, bảo đảm Docker Engine đã khởi động.
- Cài tiện ích Docker cho VS Code nếu muốn xem log và trạng thái container ngay trong giao diện. Tiện ích này không bắt buộc.

### Khởi động

1. Mở thư mục dự án `KTPM_Nh-m_10-main` bằng VS Code (**File → Open Folder**).
2. Mở terminal tích hợp (**Terminal → New Terminal**).
3. Chạy lệnh:

   ```powershell
   docker compose up --build
   ```

4. Đợi lần chạy đầu tải image và cài thư viện. Khi các dịch vụ đã khởi động, mở [http://localhost:5000](http://localhost:5000).
5. Giữ terminal chạy trong khi sử dụng. Ở chế độ phát triển, thay đổi frontend sẽ tự cập nhật trang; thay đổi backend sẽ làm API khởi động lại.

Từ lần sau, nếu không đổi thư viện, Dockerfile hoặc cấu hình Compose, có thể chạy `docker compose up`.

### Kết nối PostgreSQL bằng pgAdmin

Database ứng dụng đã được khởi tạo và đang chạy riêng trên máy này. Trong pgAdmin, tạo Server với Host `localhost`, Port `5433`, Maintenance database `thread`, Username `thread`, Password `thread`. Schema gồm 14 bảng, có 28 sản phẩm mẫu; dữ liệu được lưu trong Docker volume `postgres_data`. Không dùng `docker compose down -v` nếu muốn giữ dữ liệu.

### Tài khoản quản trị bản demo

- Email: `admin@thread.local`
- Mật khẩu: `admin123`

Tài khoản này chỉ dành cho máy cá nhân chạy local. Trước khi đưa ứng dụng ra mạng công cộng, hãy tạo file `.env` từ `.env.example` và đổi `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` thành giá trị riêng.

### Dừng ứng dụng

Nhấn `Ctrl+C` trong terminal, sau đó chạy:

```powershell
docker compose down
```

Dữ liệu PostgreSQL và ảnh tải lên được lưu trong Docker volumes, nên dừng container theo cách trên không xóa chúng.

## Các chức năng chính

- Duyệt, tìm kiếm, lọc và sắp xếp sản phẩm.
- Đăng ký, đăng nhập, lưu địa chỉ và danh sách yêu thích.
- Quản lý giỏ hàng, mã giảm giá và đơn hàng với thanh toán mô phỏng.
- Giao diện quản trị để quản lý sản phẩm, đơn hàng, đánh giá, khách liên hệ, người đăng ký bản tin và thống kê.
- Gửi bản tin được mô phỏng và lưu trong cơ sở dữ liệu; không gửi email thật.

## Chạy bản dựng production-style

Lệnh dưới đây bỏ qua `compose.override.yaml`, biên dịch frontend rồi phục vụ bản dựng từ Express:

```powershell
docker compose -f compose.yaml up --build
```

Mở [http://localhost:5000](http://localhost:5000). Cần dựng lại image sau khi sửa mã nguồn.

## Kiểm tra

Từ terminal VS Code, chạy:

```powershell
npm test
```

Lệnh này chạy kiểm thử API và frontend. Để kiểm tra riêng việc biên dịch frontend:

```powershell
npm run build --prefix frontend
```

### Kiểm thử tích hợp với PostgreSQL thật

Ứng dụng dùng PostgreSQL thật khi chạy bằng Docker Compose. Database ứng dụng mở ở `localhost:5433` để pgAdmin có thể kết nối. Các test tích hợp dùng database riêng `thread_test` ở cổng `5434`, vùng lưu trữ tạm và không chia sẻ volume với ứng dụng. Test chỉ chấp nhận database có tên kết thúc bằng `_test` hoặc `test`.

1. Mở Docker Desktop và đợi Docker Engine chạy.
2. Khởi động database kiểm thử:

   ```powershell
   docker compose -f compose.test.yaml up -d --wait
   ```

3. Chạy test với PostgreSQL:

   ```powershell
   npm run test:integration
   ```

4. Dừng và xóa container database kiểm thử:

   ```powershell
   docker compose -f compose.test.yaml down
   ```

   Dữ liệu kiểm thử nằm trong vùng tạm của container và sẽ bị xóa khi container dừng/xóa. Không dùng database phát triển hoặc production cho test.

Để chạy cả test mock/UI hiện có lẫn test tích hợp PostgreSQL, dùng `npm run test:all` khi test database đã khởi động.

## Cấu trúc thư mục

- `frontend/` — giao diện React/Vite.
- `backend/local-server.js` — API Express và kết nối PostgreSQL.
- `backend/migrate.js` — áp dụng migration chưa chạy và ghi lịch sử vào `schema_migrations`.
- `database/` — các migration SQL và [hướng dẫn database](database/README.md).
- `tests/` — kiểm thử API.

## Xử lý sự cố thường gặp

- **Không kết nối được Docker**: mở Docker Desktop, đợi Docker Engine sẵn sàng rồi thử lại.
- **Cổng 5000 đang được sử dụng**: dừng ứng dụng khác đang dùng cổng đó trước khi chạy dự án.
- **Trang mở nhưng không tải dữ liệu**: xem log `api` và `db` trong terminal hoặc Docker Desktop; đợi PostgreSQL báo healthy rồi tải lại trang.
- **Không đăng nhập được tài khoản demo**: kiểm tra log API; tài khoản admin được tạo khi API khởi động và chỉ được thêm nếu email chưa tồn tại.

## Ghi chú dữ liệu

Ảnh sản phẩm mẫu dùng ảnh danh mục có sẵn trong `frontend/public`; một số sản phẩm trong cùng danh mục dùng chung ảnh. Ảnh sản phẩm tải lên được lưu riêng trong Docker volume.
