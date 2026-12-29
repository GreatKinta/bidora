# Demo Bidora từ đăng ký đến xử lý bỏ cọc

**Mục tiêu:** Tự tạo một người bán và ba người mua. Admin mở phiên thứ nhất để bán thành công, sau đó mở phiên thứ hai để chứng minh cách xử lý vi phạm. Chỉ dùng ETH thử nghiệm ở mạng Hardhat 31337.

## Chọn Hardhat tích hợp hoặc MetaMask

Sau khi đăng nhập, dùng bộ chọn phía trên trang. Bidora ghi nhớ lựa chọn theo tài khoản và mạng trong tab này. MetaMask là mặc định. Nếu tiện ích còn yêu cầu cũ, từ chối yêu cầu đó nếu có thể, tải lại trang và kiểm tra lịch sử trước khi thử lại. Chuyển chế độ không gửi lại giao dịch.

- **Admin, người bán mẫu và ví thử mặc định của Hardhat** có thể chọn **Hardhat tích hợp** để ký bằng đúng địa chỉ đã liên kết. Khi duyệt sản phẩm, kiểm tra thông tin rồi xác nhận ngay trên Bidora. Không cần mở tiện ích.
- **Người mới** xác minh OTP, chọn **Hardhat tích hợp → Tạo ví Hardhat**, xác nhận để được cấp 10 ETH thử nghiệm, rồi nộp KYC giả lập. Với địa chỉ do ứng dụng cấp, có thể chuyển sang MetaMask và nhập chính ví thử đó. Đọc số sau chữ **Ví demo #** rồi thay số 5 trong lệnh `docker compose exec -T app npm run wallets -- 5`. Chỉ chạy trong thư mục dự án, tắt chia sẻ màn hình và đối chiếu địa chỉ trước khi nhập khóa thử. Không gửi khóa vào chat.
- **Ví riêng do MetaMask tạo** cần MetaMask để ký. Hai nút ở đầu trang chỉ chọn cách ký, địa chỉ đã được duyệt vẫn giữ nguyên. Nếu tiện ích đang chọn ví cũ, bấm **Dùng Hardhat tích hợp** để tiếp tục với địa chỉ tích hợp hiện tại, hoặc **Liên kết lại ví cũ** để mở trang quản lý.
- Vào [Đấu giá của tôi → Quản lý ví](http://127.0.0.1:3080/#account/wallet). Mỗi thẻ ghi loại ví, số dư trên Hardhat và tiền có thể rút. Nút rút chỉ xuất hiện khi hợp đồng có tiền ghi có. Nút ghi rõ cách ký và tiền luôn trả về địa chỉ của thẻ đó.
- Để dùng lại địa chỉ cũ, chọn **Dùng lại ví này** trên thẻ tương ứng. Với MetaMask, chọn đúng địa chỉ trong tiện ích rồi bấm **Ký bằng MetaMask**. Với ví tích hợp, xác nhận yêu cầu. Muốn dùng địa chỉ khác, chọn **Liên kết địa chỉ MetaMask khác** hoặc **Chuyển sang ví Hardhat** nếu chưa có ví tích hợp.
- Xác nhận đổi địa chỉ có hiệu lực ngay, tự chọn cách ký tương ứng và giữ nguyên KYC, điểm uy tín cùng các hạn chế hiện có. Không cần Admin duyệt đổi ví. Hoàn tất phiên, đơn và hồ sơ đăng bán đang xử lý trước khi đổi. ETH vẫn thuộc địa chỉ cũ. Dùng thẻ ví cũ để rút khoản đã ghi có, hoặc liên kết lại địa chỉ trước để nhận cọc chưa yêu cầu.
- Hai chế độ dùng chung Hardhat 31337. Chuyển cách ký trên cùng địa chỉ giữ nguyên cam kết và bản sao lưu. Mỗi giao dịch tích hợp cần xác nhận trên trang. Đối chiếu số dư và lịch sử ở mục Minh bạch.

Chỉ dùng trong Docker cục bộ. Ví tích hợp dùng khóa thử công khai, máy chủ ký giao dịch theo phiên đăng nhập. Không dùng tiền thật, địa chỉ ví thật hoặc công khai cổng dịch vụ.

## Video demo V2

[Xem hoặc tải video có chú thích tiếng Việt, 2 phút 45 giây](docs/Bidora-V2-Demo.mp4). Các ảnh chụp từ những phiên thử độc lập trên Hardhat dùng ví mô phỏng và Mailpit. Video không có âm thanh.

| Mốc | Nội dung |
|---|---|
| 00:00 | Đăng ký, OTP và liên kết ví |
| 00:20 | KYC mô phỏng và Admin duyệt hồ sơ |
| 00:35 | Đăng bán, kiểm duyệt, cam kết và sao lưu giá |
| 00:55 | Hủy phiên, hoàn cọc và email nhắc hạn |
| 01:10 | Khôi phục tệp, mở giá, thanh toán và giao hàng |
| 01:40 | Xác nhận, tính phí sàn và đánh giá |
| 01:55 | Tranh chấp và hoàn một phần |
| 02:10 | Trả hàng và hoàn đủ |
| 02:25 | Vi phạm, rút tiền, tự động giải ngân và đối chiếu |

**Chỉ dùng số CCCD mô phỏng** gồm 12 chữ số, ví dụ `000000000124` nếu chưa có người dùng. Không nhập số thật. Video cũ có bước chụp ảnh đã được bỏ khỏi ứng dụng.

## 1. Kiểm tra hệ thống

Trên máy đã cài project, mở [Bidora](http://127.0.0.1:3080). Nếu web chưa chạy, mở Docker Desktop rồi nhấp đúp **Mo-Bidora.cmd**. Khi clone từ GitHub lần đầu, mở PowerShell tại thư mục chứa compose.yaml và chạy:

```powershell
docker compose up -d --build --wait --wait-timeout 120
docker compose ps
```

Kiểm tra `app`, `chain` và `mailpit` đều chạy. Mở [hộp thư demo](http://127.0.0.1:8025). Trong suốt buổi demo dùng cùng địa chỉ **127.0.0.1** cho website. Trình duyệt coi localhost và 127.0.0.1 là hai địa chỉ riêng về cookie và quyền ví.

Để tạm dừng, dùng `docker compose stop`. Mở lại bằng `docker compose up -d --wait` và chờ cả hai dịch vụ sẵn sàng. Hardhat khôi phục dữ liệu từ volume nên có thể dùng lại tệp mở giá của đúng phiên. Thời gian vẫn trôi khi Docker tắt. Giữ cả hai volume, tránh dùng `down -v`.

## 2. Chuẩn bị MetaMask trên máy tính

1. Tạo một hồ sơ trình duyệt Chrome hoặc Edge riêng cho đồ án. Cài tiện ích từ [trang chính thức MetaMask](https://metamask.com/download). Nếu chưa có ví trong hồ sơ này, tạo ví thử theo hướng dẫn của tiện ích. Không nhập ví thật hoặc gửi cụm từ khôi phục cho ai.
2. Mở tiện ích. Tại **Tokens**, chọn **All networks → Manage networks → Add a custom network**. Tên nút có thể khác theo ngôn ngữ. Xem [hướng dẫn thêm mạng](https://support.metamask.com/configure/networks/how-to-add-a-custom-network-rpc/).
3. Điền bảng sau và bấm **Save**. Nếu mạng 31337 đã tồn tại, kiểm tra RPC mặc định rồi chọn mạng đó.

| Trường | Giá trị |
|---|---|
| Network name | Bidora Hardhat |
| Default RPC URL | http://127.0.0.1:8545 |
| Chain ID | 31337 |
| Currency symbol | ETH |
| Block explorer URL | Để trống |

4. **Tắt chia sẻ màn hình.** Trong thư mục dự án, nhấp đúp **Tai-khoan-demo.cmd** và nhấn một phím. Có thể dùng `docker compose exec -T app npm run wallets` thay thế. Dòng đầu có mật khẩu dùng cho hai tài khoản mẫu. Những dòng tiếp theo gồm tên vai, địa chỉ công khai và khóa riêng thử nghiệm.
5. Trong MetaMask, bấm tên tài khoản phía trên → **Add wallet → Import an account**. Chọn nhập bằng **Private key**, dán giá trị cuối dòng **Admin** và chọn **Import**. Đổi tên tài khoản thành **Admin**. Làm tương tự cho **D**, **A**, **B**, **C**. Nếu muốn rút tiền từ quỹ thì nhập thêm ví **Quỹ**. [Hướng dẫn nhập tài khoản](https://support.metamask.com/start/use-an-existing-wallet/).
6. Kiểm tra địa chỉ từng ví với cột địa chỉ trong cửa sổ lệnh. Đóng cửa sổ trước khi trình chiếu. Không đưa khóa, mật khẩu hoặc tệp mở giá lên GitHub. Chỉ dán khóa vào tiện ích MetaMask, không dán vào website. Những khóa Hardhat này công khai và không an toàn cho tài sản thật.

## 3. Tạo tài khoản trên Bidora

| Vai | Email gợi ý | Ví MetaMask | Thao tác |
|---|---|---|---|
| Người bán mới | ban@example.test | D | Đăng ký |
| Người mua A | a@example.test | A | Đăng ký |
| Người mua B | b@example.test | B | Đăng ký |
| Người mua C | c@example.test | C | Đăng ký |
| Quản trị viên | admin@bidora.local | Admin | Đăng nhập bằng mật khẩu vừa xem |

Ví **Người bán mẫu** đã liên kết với seller@bidora.local nên không dùng để đăng ký mới. Các email gợi ý có thể thay đổi nếu đã dùng. Không cần đăng ký tài khoản web cho quỹ.

Với từng tài khoản mới:

1. [Chuyển đúng ví trong MetaMask](https://support.metamask.com/configure/accounts/switching-accounts-in-metamask/). Trên web bấm **Đăng ký**, nhập họ tên, email và mật khẩu từ 8 ký tự. Mở Mailpit, chọn thư gửi tới đúng email và nhập OTP 6 số trong 5 phút. Nếu đóng hộp thoại, vào **Đấu giá của tôi → Xác minh & bảo mật**.
2. Bấm **Đấu giá của tôi → Liên kết MetaMask**. Nếu MetaMask hỏi cấp quyền, chọn đúng tài khoản và kết nối với 127.0.0.1:3080. Kiểm tra tên miền, địa chỉ và mã mạng trong yêu cầu ký rồi bấm **Sign / Ký**. Đây là chữ ký xác minh ví, chưa đặt cọc.
3. Đợi web hiện địa chỉ rút gọn. Đối chiếu đầu và cuối địa chỉ với ví đang chọn. Ví mới có số dư bằng 0 được cấp 10 ETH mô phỏng khi liên kết lần đầu. Ví Hardhat đã có sẵn ETH không cần cấp thêm.
4. Trong **Xác minh & bảo mật**, nhập số CCCD mô phỏng 12 chữ số riêng cho từng tài khoản, sau đó bấm **Gửi Admin xét duyệt**. Không cần họ tên, ngày sinh hay ảnh trong bước này.
5. Dùng biểu tượng đăng xuất ở góc phải, đổi ví, rồi đăng ký vai tiếp theo. Khi quay lại vai đã tạo, dùng **Đăng nhập**, không đăng ký lại.

6. Đăng nhập Admin, mở **Quản trị → Duyệt KYC**. Kiểm tra và duyệt từng hồ sơ. Người dùng cần hoàn tất bước này trước khi đăng bán hoặc tham gia phiên V2.

**Khi đổi vai**, làm theo thứ tự sau. Đăng xuất web → đổi tài khoản MetaMask → đăng nhập web tương ứng → kiểm tra địa chỉ. Nếu MetaMask vẫn đưa địa chỉ cũ cho website, mở quyền kết nối của trang trong tiện ích và cấp quyền cho ví mới. Nhiều tab cùng hồ sơ trình duyệt dùng chung phiên đăng nhập.

## 4. Đăng sản phẩm và duyệt phiên

1. Dùng tài khoản người bán và ví D. Chọn **Đăng bán**. Đặt tên “Laptop demo 01”, chọn danh mục Công nghệ, mô tả tình trạng và chọn ảnh `frontend/public/lots/8.jpg`.
2. Điền giá khởi điểm **1**, tiền cọc **0.2**, thời lượng **60 / 60 / 60 phút**. Dùng dấu chấm cho số thập phân. Thời lượng dài giúp có thời gian chuyển vai. Có thể tua trên mạng cục bộ.
3. Bấm **Gửi xét duyệt**. Trong **Đấu giá của tôi → Sản phẩm của tôi**, hồ sơ phải hiện **Chờ duyệt**.
4. Đổi sang Admin trên cả web và MetaMask. Vào **Quản trị → Duyệt sản phẩm**. Kiểm tra sản phẩm, địa chỉ ví D, giá và cọc. Muốn demo từ chối, nhập lý do, bấm **Từ chối**, sau đó người bán chọn **Sửa và gửi duyệt lại**.
5. Admin bấm **Duyệt và mở phiên**, ký **Confirm / Xác nhận** trên MetaMask. Vào **Hồ sơ → Xem phiên**. Ghi lại mã phiên thật và sao chép URL để mở lại nhanh khi đổi vai.

### Nâng cấp dữ liệu demo cũ

Khi cập nhật từ V2 cũ, dùng `docker compose up -d --build --wait` để cập nhật cả chain và app. Trên Hardhat cục bộ, node phát lại lịch sử, nhận diện đúng mã V2 gốc với bộ ví demo, thay mã thực thi tại cùng địa chỉ và ghi một khối nâng cấp vào nhật ký. Các ô lưu trữ cũ được giữ nguyên. Cách này chỉ dành cho Hardhat. Không dùng bản node cũ để đọc volume đã nâng cấp. V1 giữ nguyên quy tắc cũ.

## 5. Bán thành công, giữ tiền và giao hàng

1. Trong phiên vừa tạo, A đặt 1.2 ETH, B đặt 1.5 ETH, C đặt 1.8 ETH. Từng người đặt và xác nhận mật khẩu sao lưu từ 10 ký tự. Bật **Tải thêm tệp JSON** cho B nếu muốn thử mở bằng tệp. Bấm **Cam kết và cọc**. Trình duyệt tự mã hóa, lưu và kiểm tra bản sao trước khi yêu cầu ký. Xác nhận 0.2 ETH và kiểm tra 3 cam kết.
   - Trước hạn, A chọn **Cập nhật giá kín**, nhập 1.4 ETH và xác nhận. A có thể giảm xuống 1.3 ETH. Chỉ trả gas. Mỗi lần cập nhật tính lại thứ tự ưu tiên khi bằng giá. Số người đặt vẫn là 3.
   - Khóa chỉ giữ trong bộ nhớ của tab cho tài khoản, ví và phiên tương ứng. Tải lại trang hoặc đăng nhập lại thì dùng mật khẩu của bản sao đang có hiệu lực. Nếu ký thất bại, cam kết trước đó vẫn có hiệu lực.
   - Vào **Lịch sử giá của tôi**, chọn **Hiện tại**, bấm **Xem giá kín** rồi **Tải lại tệp mở giá** nếu cần. Giữ riêng JSON vì tệp chứa giá và mã bí mật.
2. Admin chọn **Demo · Tua tới mốc tiếp theo** để xem trước hạn của **riêng phiên đang xem**. Bấm **Giữ nguyên** để hủy, hoặc **Xác nhận tua** sau khi kiểm tra. Nếu có khối mới, hãy xem lại danh sách. Kiểm tra Mailpit có nhắc mở giá. Nếu dùng phiên kéo dài trên 1 giờ, có thể quan sát cả nhắc trước hạn 1 giờ và 15 phút bằng cách chờ đồng hồ chạy bình thường.
3. A bấm **Khôi phục giá mới nhất**. B chọn **Dùng tệp JSON dự phòng** và nạp tệp. C tải lại trang rồi nhập mật khẩu và khôi phục. Kiểm tra giá trước khi chọn **Xác nhận mở giá** và ký. Chờ đủ 3/3.
4. Admin tua lần hai rồi **Chốt kết quả**. Phiên kết thúc. A và B nhận lại cọc tại trang kết quả. C chọn **Vào đơn hàng để thanh toán** hoặc vào [Đấu giá của tôi → Đơn hàng](http://127.0.0.1:3080/#account/orders). Chọn đúng đơn, nhập người nhận, số điện thoại và địa chỉ giả, trả thêm 1.6 ETH trước hạn. Hợp đồng giữ 1.8 ETH.
5. D vào **Đơn hàng**, chọn **Gửi mã vận đơn**, nhập hãng, mã minh họa và địa chỉ nhận trả. Trong **Quản trị → Đơn hàng**, Admin chọn **Xác nhận bàn giao** rồi **Xác nhận giao thành công**. Mỗi thao tác cần nhập nội dung xác nhận.
6. C chọn **Đã nhận và đồng ý giải ngân** và xác nhận bằng ví. Hoặc Admin tua 48 giờ sau khi giao nếu không có tranh chấp. Kiểm tra D được ghi có **1.764 ETH**, quỹ nhận **0.036 ETH**. D bấm rút bằng ví D. C đánh giá người bán 1–5 sao.

## 6. Không mở giá, bỏ thanh toán và mở lại

Tạo sản phẩm khác với cọc 0.2 ETH. Lần này A cam kết 2.5 ETH nhưng không mở, B mở đúng 2 ETH, C mở 1.5 ETH. Sau khi hết thời gian mở giá, chốt để thấy B thắng. B không thanh toán. Admin vào **Đơn hàng** và tua qua hạn thanh toán. Quỹ nhận thêm 0.4 ETH khi xử lý xong, C nhận lại 0.2 ETH. Admin xem **Uy tín** và **Minh bạch**. D vào **Sản phẩm của tôi** để đề nghị mở lại. Admin duyệt, kiểm tra mã phiên mới và lịch sử phiên cũ.

## 7. Các tình huống nâng cao

Mỗi nhánh dưới đây dùng một phiên độc lập. Có thể mở song song nhiều phiên và tua từng phiên riêng. Tránh thử hàng giả trên tài khoản cần tiếp tục dùng để bán.

- **Hủy trước thanh toán**. Admin chọn **Hủy phiên và hoàn cọc**, ghi lý do. Mỗi người đã cọc kiểm tra số dư có thể rút, kể cả người chưa mở giá.
- **Không giao hoặc mất hàng**. Không gửi mã vận đơn và tua 72 giờ để kiểm tra hoàn đủ tiền. Nếu đã bàn giao, tua 7 ngày để xem trạng thái tra soát. Admin chọn **Xác minh thất lạc** và gửi ảnh bằng chứng.
- **Hoàn một phần**. Với giá trúng 2 ETH, sau khi giao, người mua chọn **Mở tranh chấp** và tải ảnh lỗi. Admin chọn **Phân xử** nhập 0.5. Người mua giữ hàng và nhận lại 0.5 ETH, nhà bán nhận 1.47 ETH, phí 0.03 ETH. Nhập 0 nếu bác khiếu nại.
- **Hoàn toàn bộ sau giao hàng**. Admin nhập đủ giá trúng. Người mua có 72 giờ nhập vận đơn trả. Admin xác nhận bàn giao, sau đó xác nhận đã nhận hàng trả hoặc xác minh người bán từ chối nhận bằng ảnh. Hợp đồng hoàn đủ, phí bằng 0. Khi hàng sai, lỗi hoặc sai mô tả, người bán chịu phí trả hàng bên ngoài hợp đồng.
- **Trả muộn**. Tua đến hạn trả. Admin xem chứng từ, có thể xác nhận biên nhận đúng hạn, gia hạn 48 giờ một lần hoặc bác hoàn tiền nếu không trả. Sau gia hạn vẫn cần quyết định cuối cùng.
- **Hàng giả**. Trước thanh toán, Admin xác minh để hủy phiên. Sau thanh toán, chọn **Mở tranh chấp** rồi xác minh và xử lý hoàn đủ. Nếu hàng đang vận chuyển, đính kèm ảnh chứng minh thu hồi trước khi hoàn. Kiểm tra các phiên bị dừng của cùng người bán. Duyệt lại trong 48 giờ hoặc để tự hủy. Đơn đã quyết toán chỉ tiếp nhận tố cáo, xử phạt và ghi nhận bồi thường.
- **Khôi phục tài khoản**. Thử **Quên mật khẩu** ở hộp đăng nhập. Thử **Đổi mật khẩu** trong **Xác minh & bảo mật** với mật khẩu hiện tại và OTP mới. Đổi ví trong **Quản lý ví** bằng cách ký MetaMask hoặc xác nhận trên Hardhat.

## 8. Xử lý nhanh khi trình diễn

| Dấu hiệu | Cách kiểm tra |
|---|---|
| Không hiện yêu cầu ký | Mở biểu tượng MetaMask, mở khóa tiện ích và kiểm tra quyền của đúng website. |
| Báo sai ví | Đối chiếu tài khoản web, ví được cấp quyền cho trang, mạng 31337 và RPC cục bộ. |
| Lệch nonce | Kiểm tra đúng ví và mạng rồi đối chiếu mục **Nonce tiếp theo** với giao dịch đang chờ. Tải lại trang khi có xác nhận mới. Khi ví đề xuất số khác, kiểm tra lịch sử trước khi dùng Custom nonce. Không đặt cố định 10 hay 11. |
| Có ETH nhưng chưa rút được | **Số dư ví Hardhat** đã nằm trong ví. **Có thể rút từ hợp đồng** là khoản đã được hoàn hoặc ghi có sau khi bán. |
| Không thấy phiên vừa tạo | Admin kiểm tra giao dịch đã xác nhận. Mở Hồ sơ, chọn đúng mã và tải lại. |
| Nút thao tác chưa đổi | Chờ vài giây rồi tải lại. Kiểm tra giai đoạn trước khi tua tiếp. |
| Tệp sai phiên hoặc sai ví | Chọn lại đúng JSON. Không gửi giá tùy ý. Với V2, có thể dùng mật khẩu sao lưu riêng. Cam kết V1 cũ chưa có bản sao cần đúng tệp gốc. |
| Có số tiền hoàn nhưng ví chưa tăng | Bấm Rút sau khi nhận lại cọc, đợi xác nhận rồi tính cả phí gas. |
| RPC không kết nối | Kiểm tra Docker Desktop và `docker compose ps`. Không đặt lại mạng khi đang có phiên cần giữ. |

**Giới hạn cần trình bày:** Cam kết ràng buộc giá với ví và phiên. Người vi phạm mất cọc. Cơ chế này không chứng minh mỗi cá nhân chỉ có một ví và không loại bỏ mọi thỏa thuận ngoài hệ thống.

## Demo lại sau khi hết phiên

1. Vào **Quản trị → Tạo lại phiên mẫu**. Xác nhận để mở tối đa 9 phiên mới bằng ví Admin Hardhat cục bộ. Các phiên còn hoạt động và đơn chưa kết thúc vẫn được giữ nguyên.
2. Mở một đơn V2 đã thanh toán, xem **Biên lai** và **Dòng thời gian**. Bấm mã giao dịch để sao chép hoặc **In / Lưu PDF** để lưu bản đối soát.
3. Với đơn giá 3 ETH có cọc 0.2 ETH, người thắng nộp thêm 2.8 ETH. Nếu sau 72 giờ người bán chưa nhập vận đơn và không có tranh chấp, kiểm tra khoản hoàn 3 ETH, phí 0 ETH và tiền người bán 0 ETH. Sau khi người mua rút, tải lại để thấy số khối rút. Gas được tính riêng.
