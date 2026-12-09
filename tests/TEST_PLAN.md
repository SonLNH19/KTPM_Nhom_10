# Kế hoạch kiểm thử chức năng cơ bản

## 1. Mục tiêu và phạm vi

Kiểm tra các luồng người dùng chính của Thread Theory Store ở mức kiểm thử chức năng: dữ liệu hợp lệ, dữ liệu không hợp lệ, trạng thái chưa đăng nhập, phân quyền và tình huống tồn kho. Thanh toán chỉ là mô phỏng; không kiểm thử giao dịch tiền thật.

Phạm vi gồm xác thực, danh mục sản phẩm, giỏ hàng, đặt/hủy đơn, tài khoản, quản trị và hỗ trợ khách hàng. Kiểm thử giao diện tập trung vào hiển thị và phản hồi thao tác; kiểm thử API tập trung vào mã trạng thái, nội dung trả về và thay đổi dữ liệu.

## 2. Môi trường kiểm thử

- Node.js và npm theo cấu hình dự án; cài dependency bằng `npm ci` ở thư mục gốc và `npm ci` trong `frontend/`.
- Chạy test mock/UI bằng `npm test`.
- Chạy test tích hợp với database riêng bằng `docker compose -f compose.test.yaml up -d --wait` rồi `npm run test:integration`.
- Database tích hợp được làm sạch và nạp schema/sản phẩm mẫu trước mỗi test.
- Để kiểm thử thủ công toàn luồng trên ứng dụng, chạy Docker Compose phát triển và mở `http://localhost:5000`.
- Ca coupon hợp lệ cần tạo coupon thử nghiệm gắn với tài khoản test vì SQL khởi tạo hiện không tạo coupon mẫu.
- Dùng riêng tài khoản test; không dùng dữ liệu khách hàng thật.
- Bộ Postman tự động chạy qua Newman trên PostgreSQL test cô lập ở cổng 5434 và API test ở cổng 5011; xem `tests/postman/README.md`.

## 3. Test case đề xuất

Trạng thái **Có test** nghĩa là repo đã có test tương ứng và lệnh test hiện tại chạy đạt. **Chưa có test** nghĩa là test case cần bổ sung; không khẳng định rằng chức năng đã thất bại.

| ID | Nhóm | Dữ liệu / thao tác | Kết quả mong đợi | Hiện trạng |
|---|---|---|---|---|
| AUTH-01 | Đăng ký | Tên, email mới, mật khẩu đủ 6 ký tự | Tạo tài khoản, đăng nhập và xem được hồ sơ | Đạt: mock và PostgreSQL |
| AUTH-02 | Đăng ký | Thiếu tên/email/mật khẩu | API từ chối, không tạo tài khoản | Có test |
| AUTH-03 | Đăng ký | Mật khẩu dưới 6 ký tự | API trả 400, không tạo tài khoản | Có test |
| AUTH-04 | Đăng ký | Email đã tồn tại | API trả 409, tài khoản cũ không bị thay đổi | Có test |
| AUTH-05 | Đăng nhập | Mật khẩu sai hoặc email không tồn tại | Trả 401, không cấp phiên đăng nhập | Có test |
| AUTH-06 | Phân quyền | Gọi API hồ sơ khi chưa đăng nhập | Trả 401 | Có test |
| AUTH-07 | Đăng xuất | Thu hồi token tab hiện tại rồi gọi API hồ sơ | Tab đó mất quyền truy cập; token ở tab khác vẫn hoạt động | Có API và Postman test |
| UI-01 | Trang chủ | Mở trang chủ | Hiển thị danh mục và khu vực sản phẩm nổi bật | Có test |
| CAT-01 | Danh mục | Lọc theo danh mục, từ khóa, khoảng giá và tồn kho | Chỉ trả sản phẩm thỏa bộ lọc; tổng số trang phù hợp | Đạt một phần: PostgreSQL lọc danh mục/giá/tồn |
| CAT-02 | Tìm kiếm | Từ khóa không có kết quả | Hiển thị trạng thái rỗng, trang không lỗi | Có Postman test |
| CART-01 | Giỏ hàng | Thêm sản phẩm và cập nhật số lượng | Số lượng và tổng tiền cập nhật đúng | Có test store |
| CART-02 | Giỏ hàng | Chọn biến thể trên trang chi tiết rồi thêm vào giỏ | Gửi đúng mã biến thể; hai biến thể là hai dòng riêng | Có test một phần (UI/store) |
| CART-03 | Giỏ hàng | Xóa một sản phẩm/biến thể | Chỉ dòng đã chọn bị xóa | Có test store |
| CHECK-01 | Checkout | Giỏ trống | API từ chối tạo phiên thanh toán | Có test |
| CHECK-02 | Checkout | Chưa có địa chỉ giao hàng | API từ chối tạo phiên thanh toán | Có Postman test |
| CHECK-03 | Checkout | Coupon hợp lệ/không hợp lệ | Coupon hợp lệ áp dụng đúng phần trăm; coupon sai bị từ chối | Có Postman test trên PostgreSQL |
| CHECK-04 | Checkout | Tồn kho biến thể đổi về 0 trước khi xác nhận | Giao dịch rollback, không tạo đơn, tồn kho/giỏ không đổi | Đạt: PostgreSQL |
| CHECK-05 | Checkout | Xác nhận thành công, gửi lại cùng session | Chỉ tạo một đơn; trừ tồn kho đúng một lần; giỏ được xóa | Đạt: PostgreSQL |
| ORDER-01 | Đơn hàng | Người dùng xem đơn của mình | Chỉ thấy đơn thuộc tài khoản đang đăng nhập | Có Postman test |
| ORDER-02 | Hủy đơn | Hủy đơn đang xử lý | Đơn chuyển sang cancelled và tồn kho sản phẩm/biến thể được hoàn lại | Đạt: PostgreSQL |
| ORDER-03 | Hủy đơn | Hủy đơn đã giao/đã hủy hoặc của người khác | API từ chối; trạng thái và tồn kho không đổi | Có Postman test |
| ADMIN-01 | Phân quyền | Khách gọi API quản trị | Trả 403; dữ liệu không bị thay đổi | Đạt: mock và PostgreSQL |
| ADMIN-02 | Sản phẩm | Quản trị viên tạo/sửa/xóa sản phẩm | Dữ liệu trả về và database khớp nhau | Đạt: PostgreSQL/API |
| ADMIN-03 | Cập nhật lỗi | API lưu sản phẩm trả lỗi | Form giữ lại dữ liệu nhập, không đóng/reset | Có test UI một phần |
| REV-01 | Đánh giá | Người đã mua gửi đánh giá pending; người chưa mua bị từ chối | Đánh giá pending không hiện công khai; chỉ người mua được đánh giá | Có Postman test |
| REV-02 | Kiểm duyệt | Admin duyệt đánh giá | Đánh giá xuất hiện ở trang sản phẩm và ghi nhận đã mua | Có Postman test |
| SUPPORT-01 | Liên hệ | Gửi biểu mẫu liên hệ hợp lệ | Tin nhắn được lưu và hiện trong khu vực quản trị | Có Postman test |
| SUPPORT-02 | Bản tin | Đăng ký/hủy đăng ký | Trạng thái người đăng ký được cập nhật | Có Postman test |

## 4. Tiêu chí hoàn thành cơ bản

- Mỗi luồng quan trọng có ít nhất một ca thành công và một ca từ chối dữ liệu sai hoặc thiếu.
- Kiểm tra quyền truy cập với cả tài khoản thường và quản trị viên.
- Với đặt/hủy đơn, xác nhận đồng thời trạng thái đơn, giỏ hàng và tồn kho.
- Test API không phụ thuộc vào thứ tự chạy và dùng dữ liệu riêng có thể dọn sau khi chạy.
- Lệnh `npm test` chạy đạt trong môi trường sạch.
- Collection Postman có ít nhất 100 ca, mỗi ca kiểm tra phản hồi API; các ca quan trọng kiểm tra thêm quyền và dữ liệu lưu.

## 5. Kết quả rà soát repo hiện tại

Có 1 file kiểm thử API đăng nhập với 8 test, 6 file frontend mock/UI với 9 test và 8 test tích hợp PostgreSQL thật. Các test API/frontend kiểm tra hai bearer token độc lập và lưu token trong sessionStorage theo tab. Tất cả các nhóm test đã chạy đạt: **25/25 test**. Test tích hợp bao gồm migration, constraint tồn kho/JSONB, đăng ký/hồ sơ, lọc sản phẩm, CRUD sản phẩm, quyền admin, mua biến thể, xác nhận lặp lại, hoàn kho khi hủy và rollback khi tồn kho thay đổi.

Postman collection có **179 ca kiểm thử API tự động** trong `tests/postman/Thread-Theory-API.postman_collection.json`, kèm environment local và hướng dẫn chạy. Lượt xác nhận gần nhất: **179 request, 268 assertion, 0 lỗi**, gọi API nối PostgreSQL test riêng bằng Newman. Chạy `npm run test:postman` sau khi API test ở cổng 5011 đã khởi động; lệnh này reset riêng DB `thread_test`, nạp fixture và chạy collection.

Các test tích hợp cũ tập trung vào giao dịch PostgreSQL và tồn kho; các route còn lại được bổ sung ca API qua Postman trên cùng loại database test riêng. Seeder và cấu hình tích hợp chỉ chấp nhận tên DB kết thúc bằng `_test` hoặc bằng `test`.

Thanh toán và gửi email vẫn là hành vi mô phỏng được ghi rõ trong giao diện. Các ca thay đổi dữ liệu chạy trên PostgreSQL kiểm thử; mock chỉ dùng cho kiểm tra phản hồi nhanh và UI.

ESLint hiện chạy đạt cho frontend và backend bằng `npm run lint`; Prettier kiểm tra định dạng bằng `npm run format:check`. Mã nguồn frontend và backend đã được định dạng để dễ đọc hơn; sửa cấu hình JSX, các biến/import không dùng và dependency của một số `useEffect`. Bộ test giao diện hiện dùng mock và chưa thay thế kiểm thử trình duyệt end-to-end.
