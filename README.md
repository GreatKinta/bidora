# Bidora · Đấu giá kín bằng VNĐ

## Tra cứu blockchain trong Terminal

Khi Docker đang chạy, mở `Blockchain.cmd` trên Windows hoặc chạy `npm run blockchain` trong thư mục Bidora. Có thể chạy trực tiếp `docker compose exec app node scripts/explorer.js` nếu máy chưa cài Node. Công cụ chỉ đọc mạng Hardhat của dự án.

| Mục | Cách dùng |
| --- | --- |
| 1–2 | Xem mạng, địa chỉ hợp đồng và 10 khối gần nhất |
| 3–4 | Nhập số khối hoặc mã Tx đầy đủ từ lịch sử trên web |
| 5–6 | Nhập số phiên để xem sự kiện và các lần cam kết giá |
| 7 | So sánh cam kết cuối, dữ liệu hợp đồng và mã tính lại sau khi mở giá |
| 8 | Xem cọc, tiền nộp thêm và phân bổ VNĐ mô phỏng |
| 9 | Theo dõi khối mới khi thao tác trên web. Nhấn Enter để quay lại |
| 0 | Thoát |

Ví dụ với phiên 8 trên máy demo, chạy `npm run blockchain -- 7 8` để kiểm chứng trực tiếp hoặc `npm run blockchain -- 8 8` để xem dòng tiền. Chọn mã phiên có dữ liệu trên máy của bạn. Khi chưa mở giá, công cụ chỉ hiển thị cam kết và chưa thể xác minh giá.

[Kịch bản thuyết trình và demo 5 tính năng blockchain bằng Word](docs/Huong-dan-demo-5-tinh-nang-blockchain.docx) gồm chuẩn bị tài khoản, từng bước thao tác, lời thuyết trình, số tiền đối chiếu và cách xử lý khi demo. Tạo lại tài liệu bằng `scripts/build-demo-guide.py` với Python có thư viện `python-docx`.

**[Bật nạp tiền thật qua SePay và Cloudflare Tunnel](SEPAY.md)** · Chuyển 10.000 đồng thật để nhận 10.000.000 đồng mô phỏng, chỉ dùng trong Bidora. Mặc định chế độ này tắt.

Bidora chạy trong Docker Desktop. Mỗi tài khoản có số dư VNĐ mô phỏng và PIN giao dịch riêng. Người dùng đăng nhập bằng email và mật khẩu. Không cần tiện ích ví, mua coin hay tự trả gas.

[Demo từng bước](DEMO.md) · [Kiểm thử](Kiem-thu.md) · [Tải bản phát lại 8 tình huống blockchain](https://github.com/GreatKinta/bidora/raw/refs/heads/main/docs/Bidora-Blockchain.html)

## Khởi động

Trên Windows, mở `Mo-Bidora.cmd` hoặc chạy lệnh sau trong thư mục dự án.

```sh
docker compose up -d --build --wait
docker compose exec app npm run wallets
```

Mở [Bidora](http://127.0.0.1:3080) và [hộp thư thử nghiệm Mailpit](http://127.0.0.1:8025). Lệnh thứ hai hiển thị mật khẩu khởi tạo tài khoản mẫu. Nếu đã đổi mật khẩu, dùng mật khẩu hiện tại. Chỉ chia sẻ màn hình sau khi đóng cửa sổ chứa mật khẩu.

## Dòng tiền khi tắt SePay

- Mỗi người dùng có ngân hàng giả lập với 100.000.000 đồng và số dư Bidora ban đầu bằng 0. Sau khi xác minh email và KYC mô phỏng, vào **Quản lý ví** để tạo PIN và yêu cầu nạp tiền. Admin tạo PIN riêng và duyệt yêu cầu tại cùng mục. Mã QR chỉ chứa thông tin đối chiếu nội bộ.
- Khi nạp hoặc rút, hệ thống giữ số tiền tương ứng ở nguồn. Admin duyệt để chuyển sang đích hoặc từ chối để trả về nguồn. Mỗi tài khoản chỉ có một yêu cầu đang chờ.
- Mọi giá trị của phiên là số đồng nguyên. Hợp đồng `BidoraVND` kế thừa luật đấu giá trong `Bidora.sol` và dùng `DemoBank` làm sổ số dư. Chỉ hợp đồng đấu giá có quyền ghi nợ và ghi có cho giao dịch đấu giá. Không có token, tỷ giá hay kết nối ngân hàng thật.
- Người mua cọc một lần. Sau khi thắng, số tiền cần thanh toán bằng giá trúng trừ cọc. Khi giải ngân, phí sàn là phần nguyên của số tiền sau hoàn chia cho 50. Người bán nhận phần còn lại. Người dùng nhận tiền từ hợp đồng vào Bidora trước khi rút về ngân hàng mô phỏng.

## Vai trò blockchain

Trình duyệt tạo salt 32 byte và băm mã mạng, địa chỉ hợp đồng, phiên, địa chỉ người đặt, giá VNĐ và salt. Máy chủ lưu bản sao mã hóa. Khi mở giá, hợp đồng kiểm tra dữ liệu với cam kết cuối cùng. Bằng giá thì ưu tiên cam kết có hiệu lực đã xác nhận trước. Lịch sử thay đổi cam kết công khai, giá được công bố khi mở. Cơ chế này hạn chế khả năng theo dõi giá của đối thủ. Người tham gia vẫn có thể thông đồng ngoài hệ thống.

Backend xác thực PIN, kiểm tra quyền và ký bằng địa chỉ Hardhat nội bộ. Hệ thống cấp gas thử nghiệm riêng. Hợp đồng ghi nhận tiền qua sự kiện Debited và Credited. Biên lai đối soát cọc, tiền thanh toán thêm, hoàn tiền, phí và phần của người bán. Địa chỉ giao hàng và hồ sơ KYC do backend quản lý.

Đây là đồ án chạy cục bộ với khóa Hardhat thử nghiệm công khai. Backend có khả năng ký thay người dùng. PIN được kiểm tra tại backend. Chỉ dùng dữ liệu giả, không công bố dịch vụ ra Internet. Mặc định email nằm trong Mailpit. Xem `.env.example` nếu cần cấu hình SMTP.

## Dữ liệu Docker

### Mở SQLite trong DBeaver trên Windows

Khi có `compose.override.yaml` từ mẫu `compose.sqlite.example.yaml`, ứng dụng dùng trực tiếp `database/bidora.db` trong thư mục dự án. Chọn SQLite trong DBeaver, trỏ Path tới tệp này và dùng chế độ chỉ đọc. Có thể bật Auto-refresh trong tab Data. Tránh chỉnh sửa tệp từ Windows khi dịch vụ đang chạy.

Để chuyển một bản cài mặc định, dừng app, dùng SQLite backup sao chép `/data/bidora.db` từ volume sang `database/bidora.db`, kiểm tra dữ liệu rồi mới sao chép mẫu thành `compose.override.yaml` và chạy `docker compose up -d --no-deps app`. Kiểm tra `docker compose exec app printenv DATABASE_URL` trả về `file:/database/bidora.db`. Không ghi đè tệp đang sử dụng.

Giữ tệp override khi khởi động lại. Bản SQLite cũ trong volume sẽ không cập nhật sau chuyển đổi. Khi sao lưu, dừng ứng dụng và sao lưu cả thư mục `database` lẫn hai volume. Tệp override và thư mục dữ liệu chỉ lưu trên máy.

### Cấu hình mặc định

Hai volume `bidora_vnd-data` và `bidora_vnd-chain` lưu cơ sở dữ liệu và nhật ký blockchain. Dùng `docker compose stop` để dừng và `docker compose up -d` để chạy lại. Sao lưu cả hai cùng lúc khi đã dừng. Tránh xóa volume.

Các volume ETH cũ được giữ riêng. Phiên, số dư và tệp mở giá cũ không dùng cho mạng VNĐ. Công cụ `scripts/import-accounts.js` dành cho lần chuyển dữ liệu đầu tiên với database đích trống đã tạo schema và volume cũ gắn chỉ đọc tại `/old`. Công cụ giữ tài khoản, mật khẩu đã băm, hồ sơ KYC và vi phạm, tạo địa chỉ nội bộ và yêu cầu thiết lập PIN mới. Bản cài mới độc lập không cần bước này.
