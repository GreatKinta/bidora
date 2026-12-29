# Nạp tiền qua SePay cho Bidora

Người dùng chuyển tiền thật vào tài khoản ngân hàng bạn đã liên kết với SePay. Bidora nhân số tiền nhận được với 1.000 để cấp số dư **mô phỏng**. Chuyển 10.000 đồng thật nhận 10 triệu đồng để đấu giá. Toàn bộ tiền thật nằm tại ngân hàng của người nhận. Bidora không tự chuyển tiền thật cho người bán, không rút tiền thật và không tự hoàn chuyển khoản.

Chỉ dùng cho demo có sự đồng ý của người chuyển. Môi trường Hardhat dùng khóa thử nghiệm công khai, Admin và backend có quyền quản lý sổ mô phỏng. Không dùng số dư này làm căn cứ chi tiền thật hoặc giao tài sản thật.

## 1. Chuẩn bị

- Chạy Docker Desktop. Xử lý xong các yêu cầu nạp và rút mô phỏng đang chờ trước khi bật. Mỗi người chỉ có một yêu cầu đang chờ.
- Mở tệp `.env` trong thư mục chứa compose.yaml. Nếu tải dự án mới, sao chép `.env.example` thành `.env` trước. Không gửi tệp này, token hoặc secret qua chat. Không chia sẻ đầu ra đầy đủ của lệnh docker compose config vì có thể chứa bí mật.
- Đảm bảo SePay đã nhận được biến động số dư của đúng tài khoản. Dùng tài khoản ngân hàng thông thường, không dùng tài khoản ảo. Tên ngân hàng phải khớp trường gateway và số tài khoản phải khớp accountNumber trong webhook. Giữ cả số 0 ở đầu.

## 2. Tạo Cloudflare Tunnel

Trong [Cloudflare](https://one.dash.cloudflare.com/), tạo Cloudflare Tunnel loại cloudflared, đặt tên bidora-sepay. Chọn Docker. Sao chép riêng chuỗi token sau --token, không chạy thêm container từ lệnh mẫu.

Trong `.env`, điền hai dòng sau và giữ SEPAY_ENABLED=false trong khi kiểm tra định tuyến.

```dotenv
CLOUDFLARE_TUNNEL_TOKEN='THAY_BANG_TOKEN_CUA_TUNNEL'
COMPOSE_PROFILES=sepay
```

Chạy `docker compose up -d --build --wait` từ thư mục dự án. Sau khi tunnel kết nối, thêm Published application route với subdomain **sepay**, domain **dvanlong1102.id.vn**, loại **HTTP**, URL **app:3081**. Để trống Path. Cloudflare cấp HTTPS bên ngoài. Không trỏ tunnel tới cổng 3080, Mailpit hoặc Hardhat. Không bật trang đăng nhập hoặc CAPTCHA cho đường dẫn webhook.

Kiểm tra [trạng thái webhook](https://sepay.dvanlong1102.id.vn/health). Kết quả ban đầu là `{"enabled":false}`. Đường dẫn `/api/me` trên hostname này phải trả 404. Trang đấu giá vẫn chỉ chạy trên máy tại [Bidora](http://127.0.0.1:3080).

## 3. Cấu hình SePay

Trong SePay tạo webhook cho giao dịch tiền vào của đúng tài khoản. Chọn POST, JSON chuẩn, URL `https://sepay.dvanlong1102.id.vn/webhooks/sepay` và xác thực HMAC-SHA256. Dùng khóa riêng cho webhook này, ít nhất 32 ký tự. Không dùng API token thay khóa HMAC. Không thiết lập bộ lọc mã thanh toán khác. Ứng dụng tìm mã BID theo sau bởi 16 ký tự hex trong content. Nếu SePay trả code thì code phải trùng mã này. Không dùng cùng khóa cho webhook thử và thật.

Điền các biến còn lại vào `.env`. Ví dụ dưới đây cần thay bằng thông tin thực trước khi bật.

```dotenv
SEPAY_BANK='MBBank'
SEPAY_ACCOUNT='SO_TAI_KHOAN'
SEPAY_HOLDER='TEN CHU TAI KHOAN'
SEPAY_SECRET='KHOA_HMAC_CUA_WEBHOOK'
SEPAY_ENABLED=true
```

Chạy lại `docker compose up -d --wait`. Kiểm tra `/health` trả enabled true và tunnel báo Healthy. Đây chỉ là kiểm tra kết nối, chưa xác nhận đã nhận tiền. Giữ máy và Docker chạy, bật đồng bộ giờ hệ thống. Bidora kiểm tra chữ ký trước, rồi đối chiếu thời gian ký trong cửa sổ 5 phút với giờ UTC từ tiêu đề Date qua HTTPS của my.sepay.vn và www.google.com. Không gửi thông tin giao dịch tới hai nguồn giờ. Khi hai nguồn lệch nhau quá 5 giây hoặc không truy cập được sau khi hết bộ nhớ đệm 60 giây, webhook trả 503 để SePay gửi lại. Thời hạn QR vẫn dùng đồng hồ máy chủ. Bài kiểm thử tích hợp SePay cần mạng để đọc hai nguồn giờ.

## 4. Đối soát

1. Mở [Quản lý ví](http://127.0.0.1:3080/#account/wallet) bằng tài khoản đã duyệt KYC và tạo PIN. Chọn số tiền thật từ 10.000 đến 100.000 đồng. Hạn mức còn lại bằng phần nguyên số dư ngân hàng mô phỏng chia 1.000. Nếu chưa từng dùng, hạn mức tổng là 100.000 đồng thật. Hạn mức đã nạp không tự đặt lại.
2. Chọn **Tạo mã VietQR** và nhập PIN. Chỉ quét khi chủ động muốn chuyển tiền thật. Ảnh QR lấy từ vietqr.app với thông tin ngân hàng, tài khoản, số tiền và mã nạp. Đối chiếu tên người nhận trên ứng dụng ngân hàng, số tài khoản, tiền và nội dung. Không chuyển nếu có sai lệch.
3. Mỗi QR dùng một lần trong 15 phút theo giờ máy chủ. Khi nhận webhook đúng chữ ký, thời gian, ngân hàng, tài khoản, mã và số tiền, Bidora tự duyệt khoản VNĐ mô phỏng tương ứng trên Hardhat. Mã giao dịch SePay được lưu duy nhất. Nếu blockchain gián đoạn sau khi ghi nhận, hệ thống thử lại mỗi 5 giây.
4. Nếu đã chuyển mà chưa thấy cộng tiền, không chuyển lần hai. Admin xem **Quản lý ví**, so sánh mã và giao dịch với sao kê cùng lịch sử webhook trong SePay. Chuyển sai số tiền, quá hạn hoặc chuyển hai lần cần đối chiếu và hoàn thủ công qua ngân hàng nếu phù hợp. Không có nút duyệt thủ công giao dịch SePay. Hết hạn chỉ trả hạn mức mô phỏng.
5. Trước khi tắt, đợi xử lý hết các QR đang chờ, tắt webhook trên SePay và chạy `docker compose --profile sepay stop tunnel`. Đặt SEPAY_ENABLED=false và để trống COMPOSE_PROFILES, rồi chạy lại `docker compose up -d --wait`. Số dư mô phỏng giữ nguyên khi chuyển chế độ.

## Kiểm thử không chuyển tiền

Chạy `docker compose run --rm --no-deps app npm run check -- --sepay`. Bài kiểm thử tạo mạng, cơ sở dữ liệu và khóa HMAC tạm riêng, giả lập thông báo đã ký và không gọi ngân hàng.

Tài liệu [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/get-started/), [webhook SePay](https://developer.sepay.vn/vi/sepay-webhooks/tich-hop-webhook), [chữ ký HMAC](https://developer.sepay.vn/vi/sepay-webhooks/xac-thuc) và [tạo VietQR](https://developer.sepay.vn/vi/tien-ich-khac/tao-qr-code).
