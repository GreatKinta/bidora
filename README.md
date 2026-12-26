# Bidora · Sàn đấu giá kín trên Ethereum

**[Hướng dẫn từng bước kết nối MetaMask và demo hai phiên đấu giá](DEMO.md)** · [Kết quả kiểm thử](Kiem-thu.md)

Đồ án chạy cục bộ trong Docker Desktop. Mở [Bidora](http://127.0.0.1:3080) khi hai container đang chạy. Dùng hồ sơ trình duyệt riêng với MetaMask và tài khoản thử nghiệm. Không dùng ví chứa tiền thật.

## Mở trên Windows

1. Mở Docker Desktop ở chế độ Linux containers. Nhấp đúp **Mo-Bidora.cmd** trong thư mục project. Nếu chuyển sang máy khác, giải nén trước và chạy lệnh build bên dưới lần đầu.
2. Nhấp **Tai-khoan-demo.cmd** để xem mật khẩu khởi tạo và các khóa thử nghiệm. Tắt chia sẻ màn hình trước khi mở. Tài khoản Admin là `admin@bidora.local`, người bán mẫu là `seller@bidora.local`. Mật khẩu demo sinh ngẫu nhiên khi tạo volume, dùng chung cho hai tài khoản mẫu.
3. Trong MetaMask, thêm mạng **Bidora Hardhat** với RPC `http://127.0.0.1:8545`, chain ID `31337`, ký hiệu **ETH**. Nếu đã có mạng 31337, kiểm tra URL RPC. Nhập khóa thử nghiệm Admin cho thao tác duyệt. Có thể dùng khóa A, B, C hoặc tự tạo các ví thử nghiệm mới.
4. Mỗi người dùng tự đăng ký bằng email và mật khẩu từ 8 ký tự. Vào **Đấu giá của tôi → Liên kết MetaMask**, chọn đúng ví rồi ký thông điệp. Nếu số dư ví bằng 0 khi liên kết lần đầu trên mạng này, Hardhat cấp 10 ETH mô phỏng. Tài khoản A, B, C là **ví thử**, chưa có tài khoản web. Đăng ký riêng cho từng người.
5. Khi đổi vai, đăng xuất trên web rồi chọn đúng tài khoản trong MetaMask. Các tab cùng hồ sơ trình duyệt dùng chung cookie. Muốn đăng nhập nhiều người cùng lúc, dùng các hồ sơ trình duyệt khác nhau.

## Lệnh Docker Compose

Chạy tại thư mục chứa `compose.yaml`. Không cần cài Node.js, Solidity hoặc SQLite trên máy chủ. Trình duyệt và tiện ích MetaMask nằm ngoài container.

```powershell
docker compose up -d --build --wait --wait-timeout 120
docker compose ps
docker compose exec -T app npm run wallets
```

Cổng 3080 phục vụ React và API Express. Cổng 8545 phục vụ Hardhat. Cả hai chỉ được công bố lên địa chỉ loopback. SQLite, mật khẩu khởi tạo và khóa ký phiên JWT nằm trong volume `bidora_bidora-data`. Dùng `docker compose logs --tail 50 app` để kiểm tra API.

## Lưu phiên và số dư qua lần khởi động

Docker Compose dùng hai volume. `bidora_bidora-data` lưu tài khoản và hồ sơ. `bidora_bidora-chain` lưu nhật ký mạng Hardhat. Dùng `docker compose stop` rồi `docker compose up -d --wait` để dừng và mở lại. Khi sao lưu, dừng cả hai dịch vụ và sao lưu cả hai volume cùng lúc. Lệnh `docker compose down -v` xóa dữ liệu. Giữ riêng từng tệp JSON mở giá ở máy người tham gia.

Hardhat khôi phục các giao dịch, khoản cấp ETH và mốc tua giờ trước khi mở cổng RPC. Khi phát lại, hệ thống đối chiếu mã khối, mã giao dịch, trạng thái và biên nhận. Nếu phát hiện sai lệch, xem `docker compose logs --tail 50 chain app` và kiểm tra đúng cặp volume. Đồng hồ vẫn chạy trong thời gian máy tắt. Phiên có thể sang giai đoạn tiếp theo. Thời gian khởi động tăng theo số khối.

Lần nâng cấp từ bản chỉ lưu trong RAM sẽ khởi tạo mạng lưu bền mới. Dữ liệu trên chuỗi đã biến mất khi tắt bản cũ không thể khôi phục từ SQLite của ứng dụng. Dùng JSON thuộc đúng phiên và mạng hiện tại. Khi thay đổi hợp đồng, thử ở một dự án Compose riêng, giữ nguyên dữ liệu cũ.

**Số dư và giao dịch.** Trang tài khoản và chi tiết phiên hiển thị ETH của ví đã liên kết, số được rút từ hợp đồng và nonce tiếp theo. Số dư hiển thị tối đa 6 chữ số thập phân, di chuột để xem đầy đủ. Trước khi gửi giao dịch, Bidora đối chiếu tài khoản, mạng, mã khối và nonce do RPC của ví trả về với Hardhat. Nếu lệch, kiểm tra hoạt động ví, địa chỉ RPC và tải lại. Khi khớp, Bidora đề xuất nonce hiện tại, người dùng vẫn xác nhận trong MetaMask. Tiện ích có thể dùng giá trị nội bộ khác, nên hãy đối chiếu số trong cửa sổ xác nhận. Không có thao tác gửi lại tự động.

## Demo trong khoảng 5 đến 10 phút

| Bước | Thao tác | Kết quả cần thấy |
|---|---|---|
| 1 | Đăng ký người bán, liên kết ví riêng. Chọn Đăng bán, điền thông tin và ảnh JPG, PNG hoặc WebP ≤ 1,7 MB. Dùng giá 1 ETH, cọc 0.2 ETH, mỗi bước 10 phút. | Hồ sơ chờ duyệt. Có thể dùng ảnh tại frontend/public/lots. |
| 2 | Admin vào Quản trị. Thử từ chối kèm lý do rồi cho người bán sửa. Admin bấm Duyệt và mở phiên, ký bằng MetaMask. | Mã phiên mới và địa chỉ người bán đúng hồ sơ. |
| 3 | A, B và C lần lượt nhập 1.2, 1.5 và 1.8 ETH. Tải tệp JSON rồi gửi cam kết. | Mỗi ví cọc 0.2 ETH. Trước giờ mở giá chỉ có cam kết trên chuỗi. |
| 4 | Admin vào chi tiết phiên, bấm Demo · Tua tới mốc tiếp theo. Từng người mua chọn tệp của mình và xác nhận mở giá. | Giá được công khai và kiểm tra trên hợp đồng. |
| 5 | Tua thêm một mốc, chốt kết quả. C thanh toán 1.6 ETH. A và B nhận lại cọc rồi nhấn Rút về ví. | Người bán được rút 1.8 ETH. Tổng thu chi khớp 2.2 ETH, chưa tính phí mạng. |
| 6 | Tạo phiên khác. A không mở giá, B mở giá 2 ETH, C mở giá 1.5 ETH. B không thanh toán. Tua hết hạn rồi chốt. | Quỹ nhận quyền rút 0.4 ETH, C nhận lại 0.2 ETH. Trang Minh bạch liệt kê hai vi phạm. |
| 7 | Người bán chọn Đề nghị đấu giá lại. Admin xác nhận. | Mã phiên mới, giữ hồ sơ, giao dịch cũ độc lập. Nếu sửa điều kiện thì phải duyệt lại. |

Thay nút tua bằng `docker compose exec -T app npm run next -- 10` cho phiên số 10. Thay 10 bằng mã phiên thực tế. **Tua thời gian tác động đến toàn bộ mạng**, kể cả các phiên khác. Ưu tiên tạo phiên 10 phút để trình diễn. Khi đã hết hạn, cần gửi giao dịch chốt. Hợp đồng không tự phát giao dịch.

Tệp mở giá chứa **giá và chuỗi bí mật**. Giữ riêng từng tệp và sao lưu an toàn. Chỉ mở giá khi tới giai đoạn tương ứng. Có thể thử lại trước hạn. Mất tệp, quên mở hoặc không mở hợp lệ khi hết hạn sẽ mất toàn bộ tiền cọc. Không gửi tệp cho Admin.

## Kiểm thử

Nhấp **Test.cmd** hoặc chạy hai lệnh sau sau khi đã build. Mỗi lệnh chạy trên một môi trường thử nghiệm tách biệt. Không tạo tài khoản giả hay tua thời gian trong mạng demo chính.

```powershell
docker compose run --rm --no-deps app npm test
docker compose run --rm --no-deps app npm run check
```

- **Hợp đồng** — quyền đăng ký và mở phiên, thời hạn, cọc sai, sửa giá, sao chép cam kết, đồng giá, không mở giá, bỏ thanh toán, mở lại, hoàn tiền, rút trùng và bảo toàn số tiền.
- **Tích hợp** — tài khoản mới, xác thực ví bằng thông điệp dùng một lần, từ chối chữ ký sai, cấp ETH thử nghiệm, đổi vai, từ chối hồ sơ, kiểm tra ảnh, xác minh giao dịch mở phiên, xử lý cọc, đổi điều kiện, khởi động lại API và phục hồi Hardhat giữa phiên và sau khi thanh toán.
- **Kiểm tra trực tiếp MetaMask** — dùng ví thử trong trình duyệt, từ chối một lần ký rồi thử lại, đổi tài khoản trong lúc nhập giá, thử chọn sai tệp và kiểm tra cả hai kịch bản ở trên.

## Kiến trúc và giới hạn

- `frontend/` chứa React, Vite, Tailwind CSS, ethers.js, phông Inter và biểu tượng Lucide. Web dùng cùng nguồn với API. Ảnh mẫu lưu tại chỗ.
- `backend/` chứa Express, Prisma và SQLite. API băm mật khẩu bằng bcrypt, xác thực bằng JWT trong cookie HttpOnly. Email được dùng làm tên đăng nhập, không có luồng gửi thư. Chức năng khóa đăng nhập chỉ ảnh hưởng đến web. Người đã nộp cọc vẫn có quyền thực hiện các nghĩa vụ trên hợp đồng.
- `blockchain/contracts/Bidora.sol` quản lý danh sách ví, phiên, giá, tiền và sự kiện. Ví dịch vụ đăng ký địa chỉ đã xác minh. Admin duyệt và ký mở phiên, ví người bán nhận tiền và ví quỹ nhận phạt. Backend đối chiếu giao dịch với hồ sơ trước khi hiển thị. Cần tin tưởng Admin và dịch vụ xác minh khi nhập thông tin ban đầu.
- Mỗi ví cam kết một lần. Giá trị băm gồm mã mạng, hợp đồng, mã phiên, địa chỉ ví, giá theo wei và 32 byte ngẫu nhiên. Giá hợp lệ cao nhất thắng, bằng giá ưu tiên cam kết được ghi nhận trước. Mọi người trong phiên nộp cùng mức cọc. Người thua hợp lệ ghi nhận tiền hoàn rồi tự rút.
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
