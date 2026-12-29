# Kiểm thử Bidora

Bản bàn giao đã được chạy thử trên Docker Desktop với Linux containers. Ba dịch vụ gồm app, chain và Mailpit. Bộ thử tích hợp dùng SQLite tạm và một tiến trình Hardhat riêng.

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

## Chuyển giữa Hardhat tích hợp và MetaMask

- Bộ tích hợp kiểm tra xác minh email trước khi tạo ví, cấp 10 ETH, ngăn liên kết trùng, từ chối giả mạo người ký, sai hợp đồng, phương thức, quyền quản trị, nonce và mạng. Kiểm tra mở phiên theo đúng hồ sơ, cam kết, đọc mã cam kết, mở giá, thanh toán, đổi từ ví ngoài sau KYC và rút tiền người bán cùng quỹ.
- Trên Edge với Docker thử riêng, đã chạy đăng ký, KYC, mua hàng và giải ngân không cần tiện ích. Đã thử Admin mở phiên, tải lại trang và kiểm tra màn hình 390 px.
- Để kiểm tra chuyển chế độ, dùng cùng địa chỉ thử ở cả hai chế độ. Bấm hủy một lần khi cọc, kiểm tra số lượt không tăng. Đặt cọc bằng Hardhat, chuyển qua MetaMask để mở giá rồi trở về Hardhat thanh toán. Đã chạy kịch bản này với nhà cung cấp EIP-1193 mô phỏng. Cửa sổ ký của tiện ích thật cần kiểm tra riêng.

## Bổ sung trong V2

- Hợp đồng kiểm tra quyền ký xác nhận sao lưu, thanh toán, giới hạn mua mới, hủy sau chốt, hoàn cọc đúng một lần, tạm dừng và tiếp tục, giải ngân đúng hạn, khiếu nại sát hạn, hoàn một phần và bảo toàn tổng tiền.
- Các nhánh trả hàng gồm hoàn sau nhận, từ chối nhận, mất hàng, không gửi trong 72 giờ, nhận chứng từ gửi trễ, giới hạn một lần gia hạn và thu hồi trước khi giao. Kiểm tra hàng giả trước và sau quyết toán.
- Kiểm thử JavaScript kiểm tra mã hóa, giải mã, sai mật khẩu, sai phiên, thay đổi bản mã, mã lỗi từ ví và nonce. Kiểm thử tích hợp dùng thư ghi vào thư mục tạm của container, kiểm tra OTP dùng một lần, đổi và đặt lại mật khẩu, KYC, trùng CCCD, đổi ví và giữ quyền rút của địa chỉ cũ, hạn chế tái phạm, thư nhắc, quyền xem địa chỉ, đánh giá, giao hàng, tranh chấp, tổng phí và khôi phục sau khởi động lại.
- Thử riêng trên bản sao hai volume V1. Kiểm tra đủ 9 phiên cũ cùng 9 phiên V2. Chromium dùng ví EIP-1193 mô phỏng nối với Hardhat, đăng ký, đọc thư từ Mailpit, nộp KYC (phiên bản cũ), ký ví, sao lưu và khôi phục giá, mở giá, thanh toán ký quỹ và mở danh sách đơn trên màn hình 390 px. Đã thử nhập vận đơn, xác nhận giao, nhận hàng và đánh giá, đối chiếu số dư người bán 2.94 ETH khi giá trúng 3 ETH.

Bài thử trình duyệt tách khỏi Test.cmd. Để kiểm tra thủ công, làm theo [DEMO.md](DEMO.md). Tiện ích MetaMask thật, SMTP bên ngoài, kiểm tra tải và kiểm toán hợp đồng độc lập chưa nằm trong bộ thử này.

## Đối soát và công cụ demo

- `npm run check` kiểm tra trạng thái hoàn một phần, hoàn đủ, số tiền giữ hộ, gộp sự kiện trùng giao dịch, rút gộp và phân biệt địa chỉ hợp đồng.
- Sau mỗi lần tua, đối chiếu thời hạn và nhật ký của các phiên khác, kể cả khi tua hạn gửi hàng hoặc kiểm duyệt. Xác nhận thời gian mạng không nhảy đến hạn của phiên. Khởi động lại để kiểm tra phát lại nhật ký.
- Kiểm tra miễn một lần khóa tạm do không gửi hàng cho tài khoản mẫu. Giữ lịch sử để tính mức phạt lần sau.
- Kiểm tra yêu cầu tua thiếu xác nhận, bản xem trước cũ sau khi có giá mới, quyền tạo mẫu, tạo lặp và khôi phục chuỗi sau khi tạo mẫu.
- Kiểm tra mã hàm RPC không hợp lệ trả lỗi, không tạo khối, hàm đọc hợp lệ vẫn hoạt động. Mô phỏng lỗi StackOverflow bằng hàm giả để kiểm tra việc gọi lại khi đổi khối.
- Kiểm tra giao diện trên bản sao Docker ở 390 px và màn hình máy tính. So sánh biên lai với tiền đã nộp, tiền hoàn, gas và khối rút. Thử in PDF, chuyển tab xét duyệt, tạo lại mẫu, hủy và xác nhận tua.

## Quản lý ví

- Kiểm tra biểu mẫu KYC chỉ có số CCCD mô phỏng. Từ chối số sai định dạng, số trùng và dữ liệu chứa ảnh. Kiểm tra Admin xem và duyệt hồ sơ lần đầu.
- Đổi Hardhat → MetaMask → Hardhat → MetaMask bằng trình duyệt với ví mô phỏng. Kiểm tra địa chỉ, cách ký, lịch sử và trạng thái KYC sau mỗi lần đổi.
- Kiểm tra từ chối ví cũ của tài khoản khác, chặn đổi khi có cọc trong phiên đang mở, chặn phát lại chữ ký, hiển thị số dư riêng và lịch sử đổi ví.
- Kiểm tra giao diện 390 px và máy tính, cảnh báo sai địa chỉ và ẩn nút rút khi hợp đồng không có tiền ghi có. Việc chuyển chế độ ký giữ nguyên địa chỉ tài khoản.
