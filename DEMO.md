# Demo Bidora từ đăng ký đến xử lý bỏ cọc

**Mục tiêu:** Tự tạo một người bán và ba người mua. Admin mở phiên thứ nhất để bán thành công, sau đó mở phiên thứ hai để chứng minh cách xử lý vi phạm. Chỉ dùng ETH thử nghiệm ở mạng Hardhat 31337.

## 1. Kiểm tra hệ thống

Trên máy đã cài project, mở [Bidora](http://127.0.0.1:3080). Nếu web chưa chạy, mở Docker Desktop rồi nhấp đúp **Mo-Bidora.cmd**. Khi clone từ GitHub lần đầu, mở PowerShell tại thư mục chứa compose.yaml và chạy:

```powershell
docker compose up -d --build --wait --wait-timeout 120
docker compose ps
```

Cả `app` và `chain` cần báo **healthy**. Trong suốt buổi demo dùng cùng địa chỉ **127.0.0.1** cho website. Trình duyệt coi localhost và 127.0.0.1 là hai địa chỉ riêng về cookie và quyền ví.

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

1. [Chuyển đúng ví trong MetaMask](https://support.metamask.com/configure/accounts/switching-accounts-in-metamask/). Trên web bấm **Đăng ký**, nhập họ tên, email và mật khẩu từ 8 ký tự. Sau khi tạo thành công, web tự đăng nhập.
2. Bấm **Đấu giá của tôi → Liên kết MetaMask**. Nếu MetaMask hỏi cấp quyền, chọn đúng tài khoản và kết nối với 127.0.0.1:3080. Kiểm tra tên miền, địa chỉ và mã mạng trong yêu cầu ký rồi bấm **Sign / Ký**. Đây là chữ ký xác minh ví, chưa đặt cọc.
3. Đợi web hiện địa chỉ rút gọn. Đối chiếu đầu và cuối địa chỉ với ví đang chọn. Ví mới có số dư bằng 0 được cấp 10 ETH mô phỏng khi liên kết lần đầu. Ví Hardhat đã có sẵn ETH không cần cấp thêm.
4. Dùng biểu tượng đăng xuất ở góc phải, đổi ví, rồi đăng ký vai tiếp theo. Khi quay lại vai đã tạo, dùng **Đăng nhập**, không đăng ký lại.

**Quy tắc đổi vai:** Đăng xuất web → đổi tài khoản MetaMask → đăng nhập web tương ứng → kiểm tra địa chỉ. Nếu MetaMask vẫn đưa địa chỉ cũ cho website, mở quyền kết nối của trang trong tiện ích và cấp quyền cho ví mới. Nhiều tab cùng hồ sơ trình duyệt dùng chung phiên đăng nhập.

## 4. Đăng sản phẩm và duyệt phiên

1. Dùng tài khoản người bán và ví D. Chọn **Đăng bán**. Đặt tên “Laptop demo 01”, chọn danh mục Công nghệ, mô tả tình trạng và chọn ảnh `frontend/public/lots/8.jpg`.
2. Điền giá khởi điểm **1**, tiền cọc **0.2**, thời lượng **60 / 60 / 60 phút**. Dùng dấu chấm cho số thập phân. Thời lượng dài giúp có thời gian chuyển vai. Có thể tua trên mạng cục bộ.
3. Bấm **Gửi xét duyệt**. Trong **Đấu giá của tôi → Sản phẩm của tôi**, hồ sơ phải hiện **Chờ duyệt**.
4. Đổi sang Admin trên cả web và MetaMask. Vào **Quản trị → Chờ duyệt**. Kiểm tra sản phẩm, địa chỉ ví D, giá và cọc. Muốn demo từ chối, nhập lý do, bấm **Từ chối**, sau đó người bán chọn **Sửa và gửi duyệt lại**.
5. Admin bấm **Duyệt và mở phiên**, ký **Confirm / Xác nhận** trên MetaMask. Vào **Hồ sơ → Xem phiên**. Ghi lại mã phiên thật và sao chép URL để mở lại nhanh khi đổi vai.

## 5. Phiên thứ nhất — thanh toán thành công

### 5.1. Đặt giá kín

Thực hiện với từng người mua. A nhập **1.2**, B nhập **1.5**, C nhập **1.8**.

1. Đăng nhập đúng tài khoản và mở đúng phiên. Trong giai đoạn **Đang nhận giá**, nhập giá vào ô **Giá kín của bạn (ETH)**.
2. Bấm **Lưu tệp mở giá**. Kiểm tra thư mục tải xuống. Mỗi tệp JSON chứa giá và chuỗi bí mật, tên tệp kèm mã phiên và phần đầu địa chỉ ví. Lưu riêng theo vai và phiên. Không mở nội dung khi trình chiếu.
3. Bấm **Cam kết và cọc 0.2 ETH** rồi xác nhận giao dịch trong MetaMask. Đợi dòng **Đã gửi cam kết**. Chỉ tải tệp về chưa có nghĩa là đã gửi giao dịch.
4. Khi cả ba người đã gửi, kiểm tra **Đã mở / Đã đặt = 0 / 3**. Giao dịch chỉ cho thấy khoản cọc giống nhau và cam kết, không hiển thị giá bí mật.

### 5.2. Chuyển mốc thời gian

Vào chi tiết phiên bằng Admin, bấm **Demo · Tua tới mốc tiếp theo** và xác nhận. Hoặc giữ nguyên tài khoản người mua rồi dùng PowerShell trong thư mục project:

```powershell
docker compose exec -T app npm run next -- 10
```

Thay **10** bằng mã phiên của bạn, bỏ dấu # và số 0 ở đầu. Chọn một cách cho mỗi mốc. Mỗi lần tua ảnh hưởng **toàn mạng**, kể cả các phiên khác. Đợi giao diện cập nhật hoặc tải lại. Không tua hai lần liên tiếp khi vẫn cần mở giá.

### 5.3. Mở giá và chốt kết quả

1. Khi hiện **Đang mở giá**, lần lượt A, B, C chọn **Chọn tệp mở giá**, nạp đúng JSON và bấm **Xác nhận mở giá**. Ký giao dịch trên MetaMask. Thử chọn nhầm tệp của người khác nếu muốn chứng minh web từ chối. Sau đó chọn đúng tệp.
2. Chỉ khi thấy **3 / 3** mới tua lần thứ hai. Bấm **Chốt kết quả** và xác nhận giao dịch. Người thắng phải là ví C với giá 1.8 ETH.
3. Vào tài khoản C với ví C, bấm **Thanh toán 1.6 ETH**, xác nhận. Kiểm tra trạng thái **Đã bán**. C đã cọc 0.2 ETH nên chỉ trả thêm 1.6 ETH.
4. A và B lần lượt chọn **Nhận lại cọc 0.2 ETH**, xác nhận rồi bấm **Rút 0.2 ETH về ví** và xác nhận lần nữa. Nút đầu ghi số được rút, nút sau chuyển ETH về ví.
5. Người bán đăng nhập với ví D và rút **1.8 ETH** trong **Đấu giá của tôi**. Vào **Minh bạch** để xem giao dịch. Nếu còn khoản khác chưa rút, nút Rút hiển thị tổng của tất cả phiên.

Đối chiếu, chưa tính gas: 3 × 0.2 + 1.6 = 2.2 ETH. Người bán nhận 1.8 ETH, hai người thua nhận lại tổng cộng 0.4 ETH.

## 6. Phiên thứ hai — không mở giá và bỏ cọc

Tạo sản phẩm mô phỏng khác, ví dụ “Điện thoại demo 02”, ảnh `frontend/public/lots/20.jpg`. Dùng cùng giá khởi điểm, tiền cọc và thời lượng. Admin duyệt, ghi mã phiên mới và ghi số tiền phạt hiện tại trên trang Minh bạch. **Không sử dụng lại phiên đã bán hoặc tệp JSON cũ.**

| Thời điểm | A | B | C |
|---|---|---|---|
| Nhận giá | Đặt 2.5 ETH | Đặt 2 ETH | Đặt 1.5 ETH |
| Sau lần tua 1 | Cố ý không mở | Mở đúng tệp | Mở đúng tệp |
| Sau lần tua 2 | Mất cọc khi chốt | Thắng, không thanh toán | Được hoàn cọc |
| Sau lần tua 3 | Không cần thao tác | Mất cọc khi xử lý quá hạn | Rút cọc nếu chưa rút |

1. Kiểm tra **0 / 3** trước lần tua 1 và **2 / 3** trước lần tua 2. Giá A không công khai nên không được xét thắng.
2. Sau lần tua 2, bấm **Chốt kết quả** và ký. B đứng đầu với 2 ETH. Quỹ tăng 0.2 ETH do A không mở. Không bấm Thanh toán cho B.
3. Tua lần 3 tới hạn thanh toán. Bấm **Chốt phiên và xử lý quá hạn**, ký và đợi trạng thái **Không bán được**. Quỹ tăng thêm 0.2 ETH. Chỉ hết giờ mà chưa chốt thì khoản phạt có thể chưa được ghi nhận.
4. C nhận lại cọc và rút 0.2 ETH. Người bán nhận 0 ETH. C không được tự động mua thay B.
5. Trang **Minh bạch** phải có hai vi phạm cho đúng mã phiên. Tổng tiền phạt tăng **0.4 ETH** so với trước phiên. Có thể để nguyên khoản phạt trong hợp đồng. Nếu cần rút thật trên mạng mô phỏng, giữ đăng nhập web Admin, đổi sang ví Quỹ rồi dùng **Rút bằng ví quỹ**. Tổng phạt là số lũy kế nên không giảm khi quỹ rút.

## 7. Mở lại phiên thất bại

Người bán vào **Đấu giá của tôi → Sản phẩm của tôi → Đề nghị đấu giá lại**. Admin vào **Quản trị → Chờ duyệt → Xác nhận mở lại**, ký giao dịch. Kiểm tra mã phiên mới và lịch sử cũ vẫn độc lập. Nếu muốn đổi giá hoặc thông tin sản phẩm, chọn **Sửa và gửi duyệt lại** thay cho việc tái sử dụng hồ sơ.

## 8. Xử lý nhanh khi trình diễn

| Dấu hiệu | Cách kiểm tra |
|---|---|
| Không hiện yêu cầu ký | Mở biểu tượng MetaMask, mở khóa tiện ích và kiểm tra quyền của đúng website. |
| Báo sai ví | Đối chiếu tài khoản web, ví được cấp quyền cho trang, mạng 31337 và RPC cục bộ. |
| Lệch nonce | Kiểm tra đúng ví và mạng rồi đối chiếu mục **Nonce tiếp theo** với giao dịch đang chờ. Tải lại trang khi có xác nhận mới. Khi ví đề xuất số khác, kiểm tra lịch sử trước khi dùng Custom nonce. Không đặt cố định 10 hay 11. |
| Có ETH nhưng chưa rút được | **Số dư ví Hardhat** đã nằm trong ví. **Có thể rút từ hợp đồng** là khoản đã được hoàn hoặc ghi có sau khi bán. |
| Không thấy phiên vừa tạo | Admin kiểm tra giao dịch đã xác nhận. Mở Hồ sơ, chọn đúng mã và tải lại. |
| Nút thao tác chưa đổi | Chờ vài giây rồi tải lại. Kiểm tra giai đoạn trước khi tua tiếp. |
| Tệp sai phiên hoặc sai ví | Chọn lại đúng JSON. Không gửi giá tùy ý. Nếu thất lạc tệp thì không thể phục hồi bí mật từ hợp đồng. |
| Có số tiền hoàn nhưng ví chưa tăng | Bấm Rút sau khi nhận lại cọc, đợi xác nhận rồi tính cả phí gas. |
| RPC không kết nối | Kiểm tra Docker Desktop và `docker compose ps`. Không đặt lại mạng khi đang có phiên cần giữ. |

**Giới hạn cần trình bày:** Cam kết ràng buộc giá với ví và phiên. Người vi phạm mất cọc. Cơ chế này không chứng minh mỗi cá nhân chỉ có một ví và không loại bỏ mọi thỏa thuận ngoài hệ thống.
