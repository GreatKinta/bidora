# Kiểm thử Bidora

Bản bàn giao đã được chạy thử trên Docker Desktop với Linux containers. Hai dịch vụ là app và chain. Bộ thử tích hợp dùng SQLite tạm và một tiến trình Hardhat riêng.

## Kiểm thử có thể chạy lại bằng Test.cmd

| Nhóm | Nội dung đã thử | Kết quả |
|---|---|---|
| Phân quyền hợp đồng | Ví chưa liên kết, người bán tự đặt giá, gọi sai quyền đăng ký, mở trùng | Đạt |
| Giữ kín giá | Sai tiền cọc, sai giai đoạn, sửa giá, sao chép cam kết, mở hai lần | Đạt |
| Thanh toán | Người khác trả thay, sai số tiền, hoàn hai lần, rút hai lần, đối chiếu số dư | Đạt |
| Hai khoản phạt | Một người không mở, người thắng bỏ cọc, một người nhận lại cọc sau khi mở phiên mới | Đạt |
| Đồng giá | Cam kết trước được ưu tiên dù mở sau | Đạt |
| Không có người thắng | Không có người tham gia hoặc giá dưới khởi điểm | Đạt |
| Tài khoản | Đăng ký, đăng nhập, chữ ký sai, phát lại chữ ký, trùng ví, khóa và mở đăng nhập, cấp ETH cho ví mới | Đạt |
| Hồ sơ | Quyền chỉnh sửa, gửi lại sau từ chối, tải ảnh, đối chiếu giao dịch thật, xác nhận trùng | Đạt |
| Đấu giá lại | Giữ nguyên hồ sơ, yêu cầu sửa giá phải duyệt lại, ngăn mở lại tài sản đã bán | Đạt |
| Khởi động lại | Dừng đột ngột Hardhat ở giai đoạn mở giá và sau thanh toán. So sánh khối, sự kiện, vị trí thời gian, nonce và số dư | Đạt |
| Kiểm tra nonce | Thử giá trị 0, lệch cao và thấp, sai ví, cùng chain ID nhưng khác khối, có giao dịch chờ | Đạt |
| Số dư ETH | Đối chiếu số dư ví thử mới với RPC và xác minh quyền truy cập API số dư | Đạt |

## Kiểm tra giao diện đã thực hiện riêng

- Edge chạy ẩn ở các độ rộng 360, 390, 768, 1024 và 1440 px. Kiểm tra tràn ngang ở trang chủ, thử chuyển sản phẩm nổi bật, mở bộ lọc, tìm kiếm, lưu yêu thích và vào biểu mẫu tài khoản.
- Bốn phiên trình duyệt độc lập cho Admin, người bán, hai người mua. Đã gửi ảnh, mở phiên, đặt cọc, lưu và nạp tệp JSON, mở giá, thanh toán, nhận lại cọc và rút tiền về ví.
- Đã thử đổi tài khoản ví khi nhập giá, chọn tệp của người khác và mở sai giá rồi thử lại đúng hạn.

Bài thử trình duyệt sử dụng giao diện ví EIP-1193 mô phỏng, chuyển giao dịch tới tài khoản Hardhat, không thao tác trực tiếp tiện ích MetaMask. Phần chọn mạng, cấp quyền và cửa sổ ký của tiện ích thật cần được thử trên hồ sơ trình duyệt trình diễn. Kiểm thử này không thay thế kiểm toán hợp đồng, kiểm tra chịu tải hay nhận diện mọi thỏa thuận ngoài hệ thống.
