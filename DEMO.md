# Demo Bidora bằng VNĐ mô phỏng

Mở [sàn đấu giá](http://127.0.0.1:3080). Dùng các hồ sơ trình duyệt riêng để giữ phiên đăng nhập khác nhau. Hai tab thường trong cùng trình duyệt dùng chung cookie.

## Chuẩn bị

1. Đăng nhập Admin bằng `admin@bidora.local` và người bán mẫu bằng `seller@bidora.local`. Dùng `Tai-khoan-demo.cmd` để xem mật khẩu khởi tạo nếu chưa đổi.
2. Đăng ký một tài khoản người mua. Mở [Mailpit](http://127.0.0.1:8025) lấy OTP 6 số trong 5 phút. Vào **Xác minh & bảo mật** và nhập 12 chữ số giả chưa dùng. Admin vào **Duyệt KYC**.
3. Từng tài khoản mở [Quản lý ví](http://127.0.0.1:3080/#account/wallet), nhập mật khẩu hiện tại và đặt PIN gồm 6 số. Sai 5 lần sẽ khóa xác nhận trong 5 phút.
4. Người mua nạp 50.000.000 đồng bằng cách nhập `50000000` rồi xác nhận PIN. Admin vào **Quản lý ví**, đối chiếu người gửi, số tiền và bấm **Duyệt**. Khi hoàn tất, người mua có 50 triệu tại Bidora và 50 triệu ở ngân hàng mô phỏng.

## Bán thành công

1. Người bán đăng ảnh JPG, PNG hoặc WebP tối đa 10 MiB. Đặt giá khởi điểm `10000000`, cọc `2000000`. Admin duyệt và mở phiên. Có thể chọn luôn phiên mẫu có cùng mức giá và cọc.
2. Người mua đặt `18000000`, tạo mật khẩu sao lưu riêng, xác nhận PIN. Ví còn 48 triệu. Thử sửa giá thành `20000000`. Ví vẫn còn 48 triệu. Không cần tải JSON mỗi lần. Giữ mật khẩu sao lưu để mở giá sau khi tải lại trang.
3. Admin tua riêng phiên sang mở giá. Người mua mở cam kết mới nhất. Admin tua đến hạn rồi chốt. Nếu chỉ có một người mở hợp lệ, người đó thắng.
4. Mở **Đơn hàng** phía người mua, nhập địa chỉ giả và thanh toán 18 triệu còn lại. Ví còn 30 triệu. Hợp đồng giữ đủ 20 triệu.
5. Người bán nhập mã vận đơn và địa chỉ trả hàng. Admin mô phỏng nhận kiện rồi giao thành công. Người mua xác nhận đã nhận hoặc chờ 48 giờ không tranh chấp.
6. Xem biên lai. Phí sàn 400.000 đồng, người bán được rút 19.600.000 đồng về Bidora. Muốn chuyển tiếp về ngân hàng mô phỏng, chọn **Rút về ngân hàng** và để Admin duyệt.

## Các trường hợp khác

- Thử không mở giá hoặc thắng nhưng bỏ thanh toán ở phiên khác. Tua qua hạn, xử lý quá hạn và xem khoản phạt bằng toàn bộ tiền cọc. Admin có thể mở lại từ hồ sơ cũ.
- Thử khiếu nại sau giao hàng. Nếu hoàn 5 triệu trên đơn 20 triệu, người mua giữ hàng, phí sàn 300.000 đồng và người bán nhận 14.700.000 đồng. Hoàn toàn bộ sau giao hàng cần quy trình trả hàng.
- Người bán có 72 giờ gửi hàng. Nếu quá hạn, hệ thống hoàn tiền và ghi nhận vi phạm. Quá 7 ngày vận chuyển thì tra soát.
- Khi hết mẫu, Admin chọn **Tạo lại phiên mẫu**. Thao tác tua của Admin chỉ điều chỉnh hạn của phiên được chọn. Worker cần chạy để gửi giao dịch xử lý quá hạn.
