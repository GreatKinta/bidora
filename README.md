# Bidora V2 · Sàn đấu giá kín trên Ethereum

**[Hướng dẫn từng bước kết nối MetaMask và demo hai phiên đấu giá](DEMO.md)** · [Kết quả kiểm thử](Kiem-thu.md)

Đồ án chạy cục bộ trong Docker Desktop. Mở [Bidora](http://127.0.0.1:3080) khi ba dịch vụ đang chạy. Sau khi đăng nhập, chọn **Hardhat tích hợp** để demo không cần tiện ích hoặc **MetaMask** để tự ký. Xem [hướng dẫn chuyển chế độ](DEMO.md). Các bước cài tiện ích chỉ dành cho chế độ MetaMask. Không dùng ví chứa tiền thật.

## Demo tương tác về blockchain

[Tải bản phát lại ngoại tuyến](https://github.com/GreatKinta/bidora/raw/refs/heads/main/docs/Bidora-Blockchain.html) rồi mở bằng trình duyệt. Chọn một trong tám tình huống, bấm **Tiếp theo** hoặc **Tự chạy**. Bấm dòng **Xem biên lai** để đọc sự kiện, nonce, phí gas và mã giao dịch. Ở tình huống đầu tiên, so sánh bước 9 và 10 để phân biệt ghi có và rút tiền, sau đó xem bước 15 để đối chiếu phí với cọc bị phạt.

Để tạo lại bản phát từ mã nguồn trong PowerShell, chạy tại thư mục dự án với Docker Desktop đang mở.

```powershell
docker compose build
docker run --rm --network none -v "${PWD}/docs:/app/dist" bidora-local:2 node scripts/blockchain-demo.cjs
```

Script triển khai hợp đồng V2 riêng cho mỗi tình huống trên Hardhat trong bộ nhớ, kiểm tra số dư và tạo `docs/Bidora-Blockchain.html`. Các giao dịch cấp quyền ban đầu nằm ngoài 78 bước minh họa. Script dùng ví thử, chạy mã sao lưu của trình duyệt, mô phỏng chữ ký dịch vụ và hồ sơ, không gọi API của sàn. Các mã giao dịch thay đổi sau mỗi lần tạo lại. Chỉ thực hiện trên dữ liệu demo.

## Mở trên Windows

1. Mở Docker Desktop ở chế độ Linux containers. Nhấp đúp **Mo-Bidora.cmd** trong thư mục project. Nếu chuyển sang máy khác, clone kho GitHub và chạy lệnh build bên dưới lần đầu.
2. Nhấp **Tai-khoan-demo.cmd** để xem mật khẩu khởi tạo và các khóa thử nghiệm. Tắt chia sẻ màn hình trước khi mở. Tài khoản Admin là `admin@bidora.local`, người bán mẫu là `seller@bidora.local`. Mật khẩu demo sinh ngẫu nhiên khi tạo volume, dùng chung cho hai tài khoản mẫu.
3. Trong MetaMask, thêm mạng **Bidora Hardhat** với RPC `http://127.0.0.1:8545`, chain ID `31337`, ký hiệu **ETH**. Nếu đã có mạng 31337, kiểm tra URL RPC. Nhập khóa thử nghiệm Admin cho thao tác duyệt. Có thể dùng khóa A, B, C hoặc tự tạo các ví thử nghiệm mới.
4. Mỗi người dùng tự đăng ký bằng email và mật khẩu từ 8 ký tự. Vào **Đấu giá của tôi → Liên kết MetaMask**, chọn đúng ví rồi ký thông điệp. Nếu số dư ví bằng 0 khi liên kết lần đầu trên mạng này, Hardhat cấp 10 ETH mô phỏng. Tài khoản A, B, C là **ví thử**, chưa có tài khoản web. Đăng ký riêng cho từng người. Dùng OTP tại [Mailpit](http://127.0.0.1:8025) và gửi KYC giả lập trong **Xác minh & bảo mật** để Admin duyệt.
5. Khi đổi vai, đăng xuất trên web rồi chọn đúng tài khoản trong MetaMask. Các tab cùng hồ sơ trình duyệt dùng chung cookie. Muốn đăng nhập nhiều người cùng lúc, dùng các hồ sơ trình duyệt khác nhau.

## Lệnh Docker Compose

Chạy tại thư mục chứa `compose.yaml`. Không cần cài Node.js, Solidity hoặc SQLite trên máy chủ. Trình duyệt và tiện ích MetaMask nằm ngoài container.

```powershell
docker compose up -d --build --wait --wait-timeout 120
docker compose ps
docker compose exec -T app npm run wallets
```

Cổng 3080 phục vụ React và API Express. Cổng 8545 phục vụ Hardhat. Cổng 8025 phục vụ Mailpit. Cả ba chỉ được công bố lên địa chỉ loopback. SQLite, mật khẩu khởi tạo và khóa ký phiên JWT nằm trong volume `bidora_bidora-data`. Dùng `docker compose logs --tail 50 app` để kiểm tra API.

## Lưu phiên và số dư qua lần khởi động

Docker Compose dùng hai volume. `bidora_bidora-data` lưu tài khoản và hồ sơ. `bidora_bidora-chain` lưu nhật ký mạng Hardhat. Dùng `docker compose stop` rồi `docker compose up -d --wait` để dừng và mở lại. Khi sao lưu, dừng cả hai dịch vụ và sao lưu cả hai volume cùng lúc. Lệnh `docker compose down -v` xóa dữ liệu. Nếu chọn tải JSON dự phòng, giữ tệp ở nơi riêng tư.

Hardhat khôi phục các giao dịch, khoản cấp ETH và mốc tua giờ trước khi mở cổng RPC. Khi phát lại, hệ thống đối chiếu mã khối, mã giao dịch, trạng thái và biên nhận. Nếu phát hiện sai lệch, xem `docker compose logs --tail 50 chain app` và kiểm tra đúng cặp volume. Đồng hồ vẫn chạy trong thời gian máy tắt. Phiên có thể sang giai đoạn tiếp theo. Thời gian khởi động tăng theo số khối.

Lần nâng cấp từ bản chỉ lưu trong RAM sẽ khởi tạo mạng lưu bền mới. Dữ liệu trên chuỗi đã biến mất khi tắt bản cũ không thể khôi phục từ SQLite của ứng dụng. Dùng JSON thuộc đúng phiên và mạng hiện tại. Khi thay đổi hợp đồng, thử ở một dự án Compose riêng, giữ nguyên dữ liệu cũ.

**Số dư và giao dịch.** Trang tài khoản và chi tiết phiên hiển thị ETH của ví đã liên kết, số được rút từ hợp đồng và nonce tiếp theo. Số dư hiển thị tối đa 6 chữ số thập phân, di chuột để xem đầy đủ. Trước khi gửi giao dịch, Bidora đối chiếu tài khoản, mạng, mã khối và nonce do RPC của ví trả về với Hardhat. Nếu lệch, kiểm tra hoạt động ví, địa chỉ RPC và tải lại. Khi khớp, Bidora đề xuất nonce hiện tại, người dùng vẫn xác nhận trong MetaMask. Tiện ích có thể dùng giá trị nội bộ khác, nên hãy đối chiếu số trong cửa sổ xác nhận. Không có thao tác gửi lại tự động.

## Quy trình V2

Phiên cũ mang nhãn **V1** và giữ nguyên hợp đồng, lịch sử, số dư cùng phương thức thanh toán trực tiếp. Khi nâng cấp từ mạng đã lưu bền, ứng dụng triển khai hợp đồng mới, đánh số tiếp và thêm chín phiên mẫu. Những tài khoản thường từ bản cũ cần xác minh email và danh tính trước khi đăng bán hoặc đặt giá mới. Xem [kịch bản demo](DEMO.md) để đổi vai và thử từng nhánh.

| Bước | Điều kiện và kết quả |
|---|---|
| Đăng ký và xác minh | OTP 6 số trong 5 phút, tối đa 5 lần nhập, gửi lại sau 60 giây. Một CCCD giả lập gắn với một người dùng và một ví hiện hành. Admin duyệt KYC ban đầu bằng số CCCD mô phỏng 12 chữ số. Không cần ảnh. Sau khi hoàn tất nghĩa vụ đang mở, đổi ví ngay trong **Quản lý ví** bằng chữ ký MetaMask hoặc xác nhận Hardhat. KYC không đổi. ETH và quyền rút tiền cũ vẫn thuộc địa chỉ cũ. |
| Chốt phiên V2 | Sau khi chốt, trang đấu giá hiển thị kết quả và cho người thua nhận lại cọc. Nếu có người thắng, mục Đơn hàng hiển thị đơn chờ thanh toán cho người mua, người bán và Admin. Nhập địa chỉ, thanh toán, vận chuyển, nhận hàng, tranh chấp và đánh giá đều ở trang đơn. Hạn thanh toán giữ nguyên. |
| Đặt cọc và mở giá | Trình duyệt mã hóa bằng AES-256-GCM với khóa dẫn xuất từ mật khẩu riêng bằng PBKDF2-SHA256, 600.000 vòng. Máy chủ lưu bản mã và ký xác nhận. Trình duyệt kiểm tra khôi phục trước khi cho cam kết. Sao lưu tự động mỗi lần đặt hoặc sửa giá. Khóa chỉ được giữ trong bộ nhớ tab theo phiên đấu và ví. Sau khi tải lại trang hoặc đăng xuất, nhập lại mật khẩu. JSON tùy chọn chứa bí mật dạng rõ, phải giữ riêng. Nếu mất cả tệp và mật khẩu, không thể mở giá bằng bản sao. |
| Hủy và tạm dừng | Admin hủy trước khi thanh toán. Mỗi cọc được ghi có một lần. Khi tiếp tục, hạn còn lại dịch theo thời gian dừng. Quá 48 giờ thì hủy và hoàn cọc. |
| Thanh toán và giao hàng | Người mua nhập địa chỉ rồi trả giá trúng trừ cọc. Hợp đồng giữ toàn bộ tiền. Người bán có 72 giờ gửi mã vận đơn và địa chỉ trả hàng. Không gửi thì hoàn đủ, đã khai mã nhưng chưa bàn giao thì chờ Admin kiểm tra. |
| Theo dõi | Admin mô phỏng nhà vận chuyển. Từ lúc xác nhận bàn giao, quá 7 ngày chuyển tra soát. Thất lạc đã xác minh thì hoàn đủ. Người bán làm việc với đơn vị vận chuyển ngoài hệ thống. |
| Quyết toán | Sau khi giao thành công, người mua xác nhận hoặc chờ 48 giờ không tranh chấp. Hợp đồng ghi có số dư để các bên tự rút. Phí người bán = phần còn lại sau hoàn chia 50, làm tròn xuống theo wei. |
| Tranh chấp | Người mua đính kèm ảnh. Admin có thể chủ động đóng băng sau thanh toán. Hoàn một phần thì người mua giữ hàng. Khi hoàn đủ đối với hàng đã giao, phải trả hàng trong 72 giờ. Admin được gia hạn 48 giờ một lần, sau đó kiểm tra lần cuối. |
| Hàng giả | Trước quyết toán, hoàn cọc và bỏ vi phạm không mở giá. Sau quyết toán chỉ ghi nhận tố cáo, xử lý người bán và bồi thường riêng. Khóa bán 30 ngày lần đầu, vĩnh viễn khi tái phạm. Các phiên chưa thanh toán khác được tạm dừng chờ kiểm duyệt. |
| Uy tín | Người mua đánh giá 1–5 sao một lần khi kết thúc. Người bán có 7 ngày để báo cáo đánh giá. Điểm ban đầu 100, đơn thành công +1, lỗi người bán −15, không gửi hàng −20, hàng giả −60. Một đơn áp dụng một mức phạt cao nhất. |
| Tái phạm | Trong 90 ngày, lần đầu cảnh báo, các lần 2, 3, 4 lần lượt khóa 7 ngày, 30 ngày, vĩnh viễn. Tính riêng chuỗi không gửi hàng của người bán và chuỗi không mở giá hoặc bỏ thanh toán của người mua. Khi bị hạn chế vẫn phải hoàn tất nghĩa vụ cũ. |

Quỹ nhận toàn bộ cọc vi phạm. Với đơn đã thanh toán, hợp đồng chỉ chuyển cọc chưa mở vào quỹ khi quyết toán để còn có thể hoàn nếu phát hiện hàng giả. Thông tin cá nhân, địa chỉ và bằng chứng lưu trong SQLite cục bộ. Blockchain công khai ví, giao dịch, giá đã mở và mã băm tham chiếu. Không nhập giấy tờ hoặc thông tin giao nhận thật.

## Email và thời gian

Mặc định `MAIL_MODE=demo` chuyển thư tới [Mailpit](http://127.0.0.1:8025), hộp thư chung không có mật khẩu trên máy demo. Để gửi thư thật, sao chép `.env.example` thành `.env`, cấu hình SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM và đặt `MAIL_MODE=smtp`. Chỉ dùng địa chỉ được phép nhận thư. Chạy lại `docker compose up -d --wait`. Không đưa tệp .env vào Git.

Dịch vụ nền xử lý mốc đến hạn và gửi nhắc mở giá, thanh toán khi bắt đầu, trước hạn 1 giờ và 15 phút. Bỏ qua mốc đã qua, gộp mốc trùng trên phiên ngắn. OTP tính bằng giờ thật. Hạn đấu giá và giao hàng tính bằng giờ Hardhat. **Nút tua chỉ áp dụng cho phiên đang xem**. Lệnh `docker compose exec -T app npm run next -- 10` chỉ xem trước mốc tiếp theo của phiên 10. Admin cần xác nhận trên giao diện. Thay số bằng mã phiên thực tế. Cần giữ dịch vụ app và chain hoạt động để tự xử lý hoặc chờ đồng bộ sau khi mở lại.

### Tua riêng một phiên trên Docker

Trong trang chi tiết, Admin chọn **Demo · Tua tới mốc tiếp theo**. Kiểm tra mã phiên và hạn sắp tới trước khi xác nhận. Hệ thống đưa hạn đó về hiện tại, dời các hạn tiếp theo của phiên cùng một khoảng để giữ nguyên thời lượng từng giai đoạn. Hạn đã qua không thay đổi. Khi đơn đang giao hoặc phiên đang tạm dừng, chỉ mốc xử lý tương ứng được điều chỉnh. Trang chi tiết lưu lại từng lần tua theo số khối.

Đây là tiện ích mô phỏng cục bộ. Hardhat dùng sơ đồ lưu trữ từ trình biên dịch của hợp đồng đã nhận diện để chỉnh các trường thời hạn và ghi một khối trống. Nhật ký Docker phát lại các thay đổi khi khởi động. Thao tác này không phải giao dịch Ethereum và không áp dụng trên mạng thật. Các phiên khác tiếp tục chạy theo thời gian bình thường. Quy tắc chung về tài khoản, xử phạt và kiểm duyệt vẫn áp dụng. Khi nâng cấp, cập nhật cả app và chain.

## Theo dõi phiên và đối soát

Admin xem riêng **Duyệt sản phẩm** và **Duyệt KYC**. Mỗi mục hiển thị số yêu cầu đang chờ. **Tạo lại phiên mẫu** dùng ví Admin có sẵn trên Hardhat qua máy chủ, kể cả khi giao diện chọn MetaMask. Hệ thống chỉ bổ sung mẫu V2 chưa có phiên hoặc đơn đang xử lý, giữ nguyên các phiên cũ, số dư và đồng hồ.

Một đơn hoàn toàn bộ không được tính là đã bán. Đơn hoàn một phần tính một lần với giá trị còn lại. **Doanh thu phí sàn** ghi nhận phần phí đã phân bổ. Tiền phạt và tiền giữ hộ được theo dõi riêng. Biên lai đơn V2 dùng giao dịch đã ghi vào khối, gộp các sự kiện cùng mã giao dịch để tránh cộng gas nhiều lần. Lần rút đầu tiên sau khi ghi có có thể gộp tiền của nhiều đơn. Gas hiển thị chỉ gồm giao dịch của người thắng trong dòng thời gian, không gồm giao dịch thất bại hoặc hoạt động khác của ví.

RPC cục bộ `bidora_diagnostics` trả các bộ đếm từ lúc khởi động. Với `eth_call` ở khối mới nhất, `unknown` là mã hàm không được hỗ trợ trên hợp đồng đã nhận diện, `stack` là lỗi tràn ngăn xếp, `repeated` là lần lặp mô phỏng khởi tạo đã lỗi tràn ngăn xếp trong cùng khối, `reverted` là các lỗi gọi còn lại. Xem `docker compose logs chain` để tra mã hàm. Yêu cầu lỗi vẫn trả lỗi cho bên gọi. Bộ đếm không xác định ứng dụng nào đã gửi yêu cầu.

## Kiểm thử

Nhấp **Test.cmd** hoặc chạy hai lệnh sau khi đã build. Mỗi lệnh chạy trên một môi trường thử nghiệm tách biệt. Không tạo tài khoản giả hay tua thời gian trong mạng demo chính.

```powershell
docker compose run --rm --no-deps app npm test
docker compose run --rm --no-deps app npm run check
```

- **Hợp đồng** — quyền đăng ký và mở phiên, thời hạn, cọc sai, sửa giá, sao chép cam kết, đồng giá, không mở giá, bỏ thanh toán, mở lại, hoàn tiền, rút trùng và bảo toàn số tiền.
- **Tích hợp** — tài khoản mới, xác thực ví bằng thông điệp dùng một lần, từ chối chữ ký sai, cấp ETH thử nghiệm, đổi vai, từ chối hồ sơ, kiểm tra ảnh, xác minh giao dịch mở phiên, xử lý cọc, đổi điều kiện, khởi động lại API và phục hồi Hardhat giữa phiên và sau khi thanh toán.
- **Kiểm tra trực tiếp MetaMask** — dùng ví thử trong trình duyệt, từ chối một lần ký rồi thử lại, đổi tài khoản trong lúc nhập giá, thử chọn sai tệp và kiểm tra cả hai kịch bản ở trên.

## Kiến trúc và giới hạn

- `frontend/` chứa React, Vite, Tailwind CSS, ethers.js, phông Inter và biểu tượng Lucide. Web dùng cùng nguồn với API. Ảnh mẫu lưu tại chỗ.
- `backend/` chứa Express, Prisma và SQLite. API băm mật khẩu bằng bcrypt, xác thực bằng JWT trong cookie HttpOnly. Email có OTP xác minh, khôi phục và đổi mật khẩu. Khóa đăng nhập web của Admin khác với giới hạn quyền mua hoặc bán theo lịch sử vi phạm.
- `blockchain/contracts/Bidora.sol` quản lý danh sách ví, phiên, giá, tiền và sự kiện. Ví dịch vụ đăng ký địa chỉ đã xác minh. Admin duyệt và ký mở phiên, ví người bán nhận tiền và ví quỹ nhận phạt. Backend đối chiếu giao dịch với hồ sơ trước khi hiển thị. Cần tin tưởng Admin và dịch vụ xác minh khi nhập thông tin ban đầu.
- Ở V2, mỗi ví cọc một lần. Có thể tăng hoặc giảm giá đến trước hạn đặt giá. Mỗi lần sửa tạo cam kết mới và thay đổi thứ tự ưu tiên, chỉ cam kết cuối đã xác nhận được mở. Thời điểm và số lần cập nhật hiện công khai, giá và chuỗi ngẫu nhiên chỉ công khai khi mở. Phiên V1 vẫn giới hạn một lần. Giá trị băm gồm mã mạng, hợp đồng, mã phiên, địa chỉ ví, giá theo wei và 32 byte ngẫu nhiên. Giá hợp lệ cao nhất thắng, bằng giá ưu tiên cam kết cuối cùng được ghi nhận sớm hơn. Mọi người trong phiên nộp cùng mức cọc. Người thua hợp lệ ghi nhận tiền hoàn rồi tự rút.
- Đây là mô phỏng trên Hardhat với khóa thử nghiệm công khai, tài khoản mở khóa và RPC có quyền tua giờ. Không công bố các cổng ra Internet, không dùng cho tài sản thật. Không có giao nhận hàng thật hay xác minh danh tính ngoài đời. Một người vẫn có thể sở hữu nhiều ví hoặc thông đồng bên ngoài hệ thống. Không xem đây là hợp đồng đã kiểm toán.

## Nguồn hình minh họa

Ảnh sản phẩm từ [Unsplash](https://unsplash.com/license). Thông tin sản phẩm và mức giá là dữ liệu minh họa.

- [Ảnh 0.jpg](https://images.unsplash.com/photo-1563891726779-855610962d17)
- [Ảnh 1.jpg](https://images.unsplash.com/photo-1519458246479-6acae7536988)
- [Ảnh 4.jpg](https://images.unsplash.com/photo-1524805444758-089113d48a6d)
- [Ảnh 8.jpg](https://images.unsplash.com/photo-1523551296477-ea7506af63dc)
- [Ảnh 20.jpg](https://images.unsplash.com/photo-1690090903023-994d3d0e5554)
- [Ảnh 22.jpg](https://images.unsplash.com/photo-1698620316166-a6d5a173f01d)
- [Ảnh 25.jpg](https://images.unsplash.com/photo-1505740420928-5e560c06d30e)
- [Ảnh 26.jpg](https://images.unsplash.com/photo-1523275335684-37898b6baf30)
- [Ảnh 28.jpg](https://images.unsplash.com/photo-1542291026-7eec264c27ff)

Tham khảo cách trình bày [Catawiki](https://www.catawiki.com/en/help/lot-status-auction-planning/how-are-objects-ranked-and-sorted) và [Sotheby’s](https://www.sothebys.com/en/buy/auction/2026/important-watches-ge2604?lotFilter=AllLots).
