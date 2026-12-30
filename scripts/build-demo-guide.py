from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT = Path(__file__).resolve().parents[1]
doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Inches(8.5), Inches(11)
sec.top_margin = sec.bottom_margin = Inches(.7)
sec.left_margin = sec.right_margin = Inches(.8)
for name in ['Normal', 'Title', 'Subtitle', 'Heading 1', 'Heading 2']:
    style = doc.styles[name]
    style.font.name = 'Arial'
    style.font.color.rgb = RGBColor(0, 0, 0)
doc.styles['Normal'].font.size = Pt(11)
doc.styles['Normal'].paragraph_format.space_after = Pt(7)
doc.styles['Normal'].paragraph_format.line_spacing = 1.12
for name in ['Heading 1','Heading 2']:
    doc.styles[name].paragraph_format.space_before = Pt(8)
    doc.styles[name].paragraph_format.space_after = Pt(5)
doc.styles['Title'].font.size = Pt(23)
doc.styles['Heading 1'].font.size = Pt(19)
doc.styles['Heading 2'].font.size = Pt(13)
sec.header.paragraphs[0].text = 'BIDORA  /  HƯỚNG DẪN THUYẾT TRÌNH VÀ THAO TÁC'
sec.header.paragraphs[0].runs[0].font.size = Pt(9)
foot = sec.footer.paragraphs[0]
foot.text = 'Bidora • Ethereum Hardhat • Trang '
field = OxmlElement('w:fldSimple'); field.set(qn('w:instr'), 'PAGE'); foot._p.append(field)

pages = [
('Hướng dẫn demo blockchain trong Bidora', [
('p','Trong 17 phút, hãy dẫn người xem từ thao tác trên web đến quy tắc trong Solidity, rồi kiểm tra kết quả trực tiếp trên Hardhat. Dùng phiên #008 để xem lại hoặc tạo hai phiên thử để thao tác trực tiếp.'),
('h','Chuẩn bị ba cửa sổ trước giờ trình bày'),
('n','Mở http://127.0.0.1:3080/#lot/8 để xem phiên đã hoàn tất. Nếu thao tác trực tiếp, dùng các hồ sơ trình duyệt riêng cho Admin, người bán và từng người mua. Hai tab cùng hồ sơ dùng chung phiên đăng nhập.'),
('n','Mở thư mục Bidora trong VS Code. Nhấn Ctrl + P, gõ Bidora.sol:125 rồi Enter. Khi đã mở tệp, nhấn Ctrl + G để nhảy đến dòng khác. Các tệp Solidity nằm trong blockchain/contracts, các tệp JSX nằm trong frontend.'),
('n','Nhấn Ctrl + J và chọn PowerShell trong thư mục có compose.yaml. Chạy lần lượt hai lệnh bên dưới. Kiểm tra app và chain đang chạy. Nhấn Ctrl + C để dừng xem log trước khi nhập lệnh khác.'),
('c','docker compose ps\ndocker compose logs -f --tail 20 chain'),
('p','Log có thể chứa nhiều truy vấn nền. Khi cần chứng minh số tiền của một giao dịch, dùng lệnh đọc biên lai ở trang 8.'),
('h','Thiết lập phiên thực hành'),
('p','Admin dùng admin@bidora.local, người bán mẫu dùng seller@bidora.local. Chuẩn bị tài khoản đã xác minh, có PIN và đủ quyền. Người mua A cần ít nhất 20 triệu, B cần 1 triệu và C cần 1 triệu VNĐ mô phỏng. Dùng số dư sẵn có.'),
('p','Tạo phiên A bán thành công và phiên B thử phạt. Mỗi phiên khởi điểm 10 triệu, cọc 1 triệu, đặt 30 phút cho mỗi giai đoạn. Mở phiên B khi bắt đầu phần phạt. Chỉ tua đúng mã thử nghiệm vì thao tác có thể làm mất cọc.'),
('h','Lời mở đầu'),
('q','“Em sẽ cho thấy một mức giá được giữ kín ra sao, tiền đi đâu sau khi chốt và cách kiểm tra con số trên biên lai bằng chính giao dịch mà Hardhat đã ghi nhận.”'),
]),
('Từ nút xác nhận đến hợp đồng thông minh', [
('p','Dành 2 phút giới thiệu đường đi của một giao dịch. Dùng bảng này để mở sẵn các tệp trước buổi demo. Dòng trên máy theo bản đang làm việc. Cột GitHub theo mã nguồn tại commit 78bb7de. Nếu dòng thay đổi, nhấn Ctrl + F tìm cụm từ ở cột cuối.'),
('table',[['Tệp và thao tác','Máy / GitHub','Tìm trong mã nguồn'],
['Detail.jsx · băm giá','305 / 296','const hash = digest'],
['Detail.jsx · sửa giá','327 / 318',"tx('updateBid'"],
['Detail.jsx · đặt cọc','329 / 320',"tx('commit'"],
['Detail.jsx · mở giá','566 / 558',"tx('reveal'"],
['Orders.jsx · trả tiền','656 / 256',"tx('pay'"],
['Orders.jsx · nhận hàng','864 / 417',"tx('receiveGoods'"],
['Receipt.jsx · sao chép Tx','210 / 103','Copy value={t.hash}'],
['local-wallet.js · ký','118 / 113','signer.sendTransaction'],
['local-wallet.js · chờ','125 / 120','await tx.wait()'],
['chain.js · đọc sự kiện','387 / 387',"chain.queryFilter('*')"]]),
('h','Bước 1   Chỉ nơi người dùng xác nhận'),
('p','Trên web, mở phiên A ở vai trò người mua. Trong Detail.jsx, chỉ lệnh gọi commit. Tiếp theo mở backend/local-wallet.js để chỉ hai dòng trích dưới đây.'),
('c','const tx = await signer.sendTransaction({\nconst receipt = await tx.wait()'),
('q','“Sau khi kiểm tra PIN và quyền, máy chủ ký bằng ví nội bộ. Lệnh đầu gửi giao dịch. Lệnh sau chờ biên lai để biết giao dịch đã được đưa vào khối.”'),
('h','Bước 2   Chỉ nơi giao diện đọc kết quả'),
('p','Mở backend/chain.js dòng 387, rồi Receipt.jsx ở dòng sao chép Tx.'),
('q','“Ứng dụng đọc sự kiện của hợp đồng để tạo lịch sử. Mỗi dòng có mã Tx để tra lại giao dịch. Mạng Hardhat do hệ thống quản lý và dùng ETH thử nghiệm cho phí mạng.”'),
]),
('1   Đặt giá kín và mở cam kết cuối cùng', [
('p','4 phút   •   Phiên A   •   Đối chiếu phiên #008 tại các khối 22, 23 và 26'),
('h','Bước 1   Người mua A đặt 18 triệu'),
('p','Nhập 18000000, tạo mật khẩu sao lưu và xác nhận PIN. Ghi số dư trước và sau. Mở Detail.jsx dòng 305, 329 và Bidora.sol dòng 125–134. Chỉ tham số bytes32 digest và dòng thu cọc.'),
('c','_take(l.deposit,true);\nemit Committed(id,msg.sender);'),
('q','“Trình duyệt kết hợp giá với salt ngẫu nhiên, mạng, hợp đồng, phiên và ví. Hợp đồng nhận mã băm. Người quan sát thấy có lượt đặt và tiền cọc, còn giá vẫn kín.”'),
('h','Bước 2   Cập nhật lên 20 triệu'),
('p','Nhập 20000000 và xác nhận. Ví chỉ giảm 1 triệu sau cả hai lần. Cho B đặt 19 triệu nếu có tài khoản thứ hai. Mở Lịch sử trên blockchain, rồi Detail.jsx dòng 327 và Bidora.sol dòng 136–146.'),
('c','o.digest=digest;\no.order=l.bids + ++revisions[id];\nemit BidUpdated(id,msg.sender,previous,digest);'),
('q','“Hợp đồng thay cam kết và cập nhật thứ tự ưu tiên. Người mua không phải cọc thêm. Nếu hai giá bằng nhau, cam kết còn hiệu lực được xác nhận sớm hơn sẽ thắng.”'),
('h','Bước 3   Mở giá rồi chốt'),
('p','Admin chọn Demo · Tua tới mốc tiếp theo → Xác nhận tua. A và B mở bản mới nhất bằng mật khẩu sao lưu. Kiểm tra số lượt đã mở trước khi tua tiếp và chốt. Mở Detail.jsx dòng 566 và Bidora.sol dòng 148–162.'),
('c','require(o.digest==keccak256(abi.encode(block.chainid,address(this),\n    id,msg.sender,price,salt)),"mismatch");\nif(price>l.best || (price==l.best && o.order<l.rank)){'),
('q','“Hợp đồng tính lại mã băm. Nếu giá hoặc salt khác với cam kết cuối, giao dịch bị từ chối. Trong các giá mở hợp lệ, A thắng với 20 triệu.”'),
('p','Để giữ kín giá khi chiếu màn hình, chỉ mở JSON sau giai đoạn nhận giá. Tệp tải xuống chứa tag, price và salt ở dạng đọc được. Bản sao trên máy chủ được mã hóa.'),
]),
('2   Hoàn cọc và xử lý vi phạm', [
('p','3 phút   •   Chỉ ra hai kết quả khác nhau của cùng một khoản cọc 1 triệu'),
('h','Bước 1   Người thua hợp lệ được hoàn cọc'),
('p','Trong phiên A, Admin kiểm tra đã chốt và A thắng 20 triệu. B đã mở 19 triệu nên có quyền nhận lại cọc. Mở tài khoản B để kiểm tra khoản hoàn và rút về ví nếu đang nằm trong hợp đồng. Mở Bidora.sol dòng 195–206.'),
('c','require(eligible && o.order>0 && !o.refunded,"no refund");\no.refunded=true;\nbalance[who]+=l.deposit;\nemit Refunded(id,who,l.deposit);'),
('q','“Hợp đồng kiểm tra điều kiện hoàn và đánh dấu đã hoàn để cùng một lượt đặt không thể nhận lại tiền hai lần.”'),
('h','Bước 2   Không mở giá ở phiên B'),
('p','Dùng một phiên riêng chỉ có C tham gia. C đặt 25 triệu, cọc 1 triệu. Admin tua sang mở giá rồi qua hết hạn mà C không mở. Bấm Chốt kết quả nếu phiên chưa được xử lý. Kiểm tra 0 lượt mở trên 1 lượt đặt và khoản phạt 1 triệu.'),
('p','Mở Bidora.sol dòng 168–176 và 222–227. Trong ví dụ này không có giá nào được mở, nên hợp đồng thu khoản phạt ngay lúc chốt.'),
('c','uint pending=(l.bids-l.opened)*l.deposit;\nif(l.opened==0) collect(id);'),
('q','“Một người đặt, không ai mở, nên có một khoản cọc bị phạt. Nếu vẫn có người mở hợp lệ, khoản cọc chưa mở có thể được thu ở bước sau.”'),
('h','Bước 3   Giải thích trường hợp thắng rồi bỏ thanh toán'),
('p','Mở Bidora.sol dòng 178–182. Muốn thử trực tiếp, dùng phiên thứ ba đã có người thắng. Để quá hạn thanh toán và kiểm tra sự kiện Defaulted. Giữ phiên A để demo giao hàng.'),
('c','penalize(l.deposit);\nemit Defaulted(id,l.winner,l.deposit);'),
('q','“Người thắng bỏ thanh toán mất cọc khi giao dịch xử lý quá hạn được thực thi. Worker hoặc người thao tác phải gửi giao dịch để hợp đồng kiểm tra thời gian.”'),
]),
('3   Giữ tiền cho đến khi nhận hàng', [
('p','3 phút   •   Phiên A   •   Đối chiếu các khối 30, 33, 36 và 40 của phiên #008'),
('h','Bước 1   Người mua thanh toán phần còn thiếu'),
('p','A mở Đấu giá của tôi → Đơn hàng, chọn đúng mã vừa chốt. Nhập địa chỉ giả và thanh toán 19 triệu. Chuyển sang người bán để chỉ ra khoản của đơn này chưa được giải ngân. Mở Orders.jsx dòng 656 và Bidora.sol dòng 185–193.'),
('c','_take(l.best-l.deposit,false);\nl.state=State.Sold;\nticket(id,msg.sender,bytes32(0),proof);\nmove(id,Stage.Packing,block.timestamp+72 hours,0);\nemit Paid(id,msg.sender,l.best);'),
('q','“Giá trúng 20 triệu đã bao gồm cọc 1 triệu. Hợp đồng chỉ thu thêm 19 triệu. Sự kiện Paid ghi tổng giá trúng. Trạng thái lúc này là chờ đóng gói, người bán có 72 giờ gửi hàng.”'),
('h','Bước 2   Chỉ nơi ghi nợ và cập nhật vận chuyển'),
('p','Mở BidoraVND.sol dòng 79–84 để chỉ cách hợp đồng gọi sổ số dư DemoBank. Người bán chọn Gửi mã vận đơn, nhập hãng giả lập, mã DEMOA001 và địa chỉ nhận trả. Admin lần lượt Xác nhận bàn giao và Xác nhận giao thành công.'),
('c','ledger.collect(msg.sender, amount);'),
('q','“Hợp đồng ghi nợ VNĐ mô phỏng. Admin đóng vai đơn vị vận chuyển và cập nhật trạng thái qua luồng shipping ở Bidora.sol dòng 263. Blockchain ghi nhận thông tin mà đơn vị này cung cấp.”'),
('h','Bước 3   A xác nhận sau khi kiểm tra hàng'),
('p','Chọn Đã nhận và đồng ý giải ngân. Mở Orders.jsx dòng 864 rồi Bidora.sol dòng 250–253. Xem điều kiện trước lệnh settle.'),
('c','require(msg.sender==lots[id].winner && orders[id].stage==Stage.Delivered,"buyer");\nsettle(id,0,0);'),
('q','“Chỉ người thắng mới xác nhận được khi đơn đã giao. Nếu có khiếu nại trước giải ngân, tiền tiếp tục được giữ. Nếu hết 48 giờ mà không có tranh chấp, worker có thể kích hoạt giải ngân.”'),
('p','Khi được hỏi về nhánh khác, mở dispute dòng 254 hoặc expire dòng 342. Muốn thử tranh chấp, dùng đơn riêng trước khi đồng ý giải ngân.'),
]),
('4   Kiểm tra phí sàn và tiền người bán', [
('p','2 phút   •   Dùng phần Quyết toán và Biên lai của đơn hàng đã giải ngân'),
('h','Bước 1   Đối chiếu số tiền trên web'),
('p','Chọn đơn của phiên A hoặc xem lại đơn #008 bằng tài khoản có quyền. Đọc cọc và phần thanh toán thêm trước, sau đó chỉ tổng phân bổ.'),
('table',[['Khoản tiền của phiên #008','VNĐ mô phỏng'],['Tiền cọc đã thu','1.000.000'],['Thanh toán thêm','19.000.000'],['Tổng đã nộp','20.000.000'],['Hoàn người mua','0'],['Phí sàn 2%','400.000'],['Người bán nhận','19.600.000']]),
('q','“Hai khoản thu cộng lại bằng 20 triệu. Tổng phần người bán và phí sàn cũng bằng 20 triệu. Biên lai cho phép kiểm tra cả hai phía.”'),
('h','Bước 2   Chỉ công thức trong hợp đồng'),
('p','Mở Bidora.sol dòng 235–248. Đặt con trỏ tại dòng 239 rồi chỉ các tài khoản được ghi có. Các dòng sau trích từ hàm settle.'),
('c','uint net=l.best-back;\nuint fee=net/50;\nbalance[treasury]+=fee;\nfees+=fee;\nbalance[l.seller]+=net-fee;\nbalance[l.winner]+=back;'),
('q','“Hợp đồng trừ khoản hoàn trước rồi chia nguyên cho 50 để lấy phí 2%. Nếu hoàn 5 triệu thì phí còn 300 nghìn, người bán nhận 14,7 triệu. Đây là ví dụ giả định.”'),
('h','Bước 3   Chuyển từ công thức sang chứng từ'),
('c','emit Settled(id,back,net-fee,fee,fault);'),
('q','“Năm giá trị này lần lượt là mã phiên, tiền hoàn, tiền bán ròng, phí và mã lỗi. Em sẽ đọc chính sự kiện này từ node để kiểm tra con số trên web.”'),
]),
('5   Tìm giao dịch cần kiểm chứng', [
('p','3 phút cho hai trang tiếp theo   •   Dùng phiên #008 đã hoàn tất trên Hardhat của máy demo'),
('h','Bước 1   Chọn đúng sự kiện'),
('p','Mở http://127.0.0.1:3080/#lot/8 và kéo đến Lịch sử trên blockchain. Trong Đơn hàng, xem Nhật ký giao dịch chuỗi khối ở biên lai. Đối chiếu các mốc đã đọc từ node dưới đây.'),
('table',[['Khối','Sự kiện','Điều cần chỉ'],['11','Created','Mở phiên #008'],['22','Committed','Cam kết và cọc'],['23','BidUpdated','Thay cam kết'],['26','Revealed','Mở giá 20 triệu'],['29','Finalized','Chốt giá 20 triệu'],['30','Paid','Đã thanh toán đủ'],['33 và 36','Status','Vận chuyển rồi giao'],['40','Settled','Phân bổ tiền']]),
('q','“Mỗi dòng cho biết một bước đã xảy ra ở khối nào. Em chọn khối 40 vì cần kiểm tra khoản giải ngân. Khối 30 ghi nhận việc người mua đã thanh toán.”'),
('h','Bước 2   Sao chép mã giao dịch đầy đủ'),
('p','Bấm Tx của giao dịch xác nhận nhận hàng tại khối 40. Mở Receipt.jsx dòng 210. Nhãn hiển thị rút gọn, còn nút sao chép dùng toàn bộ t.hash.'),
('c',"""<Copy value={t.hash} label={'Tx ' + short(t.hash)} />"""),
('q','“Mã Tx định danh giao dịch để truy vấn biên lai. Mã băm cam kết được dùng ở bước mở giá. Hai giá trị này phục vụ hai mục đích khác nhau.”'),
('h','Bước 3   Chuyển sang Terminal'),
('p','Mở PowerShell trong thư mục Bidora. Trang sau có sẵn mã Tx của #008. Nếu đã tạo phiên mới, thay giá trị trong nháy đơn ở dòng đầu bằng mã Tx vừa sao chép. Mã phiên, khối và số tiền sẽ thay đổi theo giao dịch mới.'),
]),
('Đọc biên lai trực tiếp từ Hardhat', [
('p','Chọn toàn bộ khối lệnh dưới đây, dán vào PowerShell trong thư mục Bidora và nhấn Enter. Giữ nguyên hai dòng bao quanh đoạn JavaScript. Lệnh chỉ đọc dữ liệu.'),
('c',"""$tx = '0xc996cbeebb6d120ce745184229b7308ec825ea095dba4aaf6bc8c536d08d5d05'
@'
const {JsonRpcProvider, Interface} = require("ethers")
const rpc = new JsonRpcProvider(process.env.RPC)
const abi = new Interface(require("./.local/contractVND.json").abi)
async function show() {
  const r = await rpc.getTransactionReceipt(process.argv[2])
  if (!r) return console.log("Khong tim thay Tx")
  console.log("Tx", r.hash)
  console.log("Block", r.blockNumber, "Status", r.status)
  console.log("Contract", r.to)
  for (const log of r.logs) {
    const e = abi.parseLog(log)
    if (e) console.log(e.name, e.args.map(String))
  }
}
show().catch(console.error)
'@ | docker compose exec -T app node - $tx"""),
('h','Kết quả cần chỉ khi dùng giao dịch mẫu'),
('c',"""Block 40 Status 1
Contract 0x8464135c8F25Da09e49BC8782676a84730C318bC
Settled [ '8', '0', '19600000', '400000', '0' ]"""),
('p','Đối chiếu mã Tx với web. Status 1 ở dòng Block cho biết giao dịch đã thực thi thành công. Sự kiện tên Status ở các dòng tiếp theo mô tả trạng thái đơn hàng. Tìm dòng Settled để đối chiếu với Bidora.sol dòng 248.'),
('q','“Em truy vấn biên lai từ node bằng mã giao dịch, rồi dùng ABI của hợp đồng để giải mã sự kiện. Phiên 8 hoàn 0 đồng, người bán nhận 19,6 triệu, sàn nhận 400 nghìn và mã lỗi bằng 0. Kết quả khớp với biên lai trên web.”'),
('h','Nếu không tìm thấy giao dịch'),
('p','Kiểm tra Docker Compose đang chạy đúng dự án. Mã mẫu thuộc mạng cục bộ đã dùng để demo. Nếu mạng được tạo lại, lấy Tx mới ở một đơn đã giải ngân. Nếu chỉ thấy Paid, hãy chọn lại giao dịch giải ngân. Nếu PowerShell chờ nhập tiếp, kiểm tra dấu đóng của khối lệnh nằm sát đầu dòng.'),
]),

('Câu hỏi thường gặp và xử lý khi demo', [
('h', 'Vì sao dùng VNĐ mà vẫn có blockchain'),
('p', 'VNĐ trên giao diện là đơn vị kế toán mô phỏng trong hợp đồng DemoBank. BidoraVND sử dụng số dư này để thu cọc và thanh toán, còn giao dịch Ethereum vẫn chạy trên Hardhat. Đây không phải token VNĐ được ngân hàng bảo chứng.'),
('h', 'Bỏ MetaMask thì ai ký và trả gas'),
('p', 'Backend kiểm tra PIN rồi ký bằng khóa ví nội bộ. Gas vẫn tồn tại trên Ethereum và được hệ thống cấp bằng ETH thử nghiệm trên mạng Hardhat. Người dùng không cần tự mua ETH hoặc cài tiện ích.'),
('h', 'Mất bản mở giá thì xử lý thế nào'),
('p', 'Khôi phục bản sao mã hóa bằng mật khẩu sao lưu riêng, chọn đúng phiên, ví và phiên bản cam kết cuối cùng. JSON tải về là tùy chọn dự phòng. Hợp đồng cần giá và salt khớp cam kết để chấp nhận mở giá.'),
('h', 'Hết hạn mà trạng thái chưa đổi'),
('p', 'Đợi worker xử lý rồi tải lại trang. Nếu Admin có nút chốt hoặc xử lý quá hạn thì thao tác đúng phiên. Không tua tiếp nhiều lần khi chưa kiểm tra giai đoạn hiện tại và tác động được xem trước.'),
('h', 'Không thấy nút đặt hoặc mở giá'),
('p', 'Kiểm tra vai trò người mua, trạng thái email và KYC, ví, PIN, quyền tham gia, thời hạn và số dư. Admin và chính người bán không được đặt giá cho phiên của mình. Không dùng chung hồ sơ trình duyệt cho nhiều vai trò.'),
('h', 'Các dấu hiệu hoàn thành bài demo'),
('p', 'Phiên A có cam kết cập nhật, mở đúng giá 20 triệu, đã thanh toán và giải ngân. Biên lai cân bằng 20 triệu, phí 400 nghìn, người bán nhận 19,6 triệu. Phiên B chứng minh mất 1 triệu vì không mở giá. Mỗi kết quả có giao dịch blockchain để đối chiếu.'),
('h', 'Lời kết bài trình bày'),
('q', '“Trong phạm vi đồ án, hợp đồng thực thi cam kết giá, khóa và phân bổ tiền theo trạng thái. Backend phụ trách tài khoản, bằng chứng, vận chuyển mô phỏng và kết nối SePay. Giá trị của blockchain thể hiện ở quy tắc có thể kiểm tra và lịch sử giao dịch có thể đối soát.”'),
('p', 'Tài liệu đối chiếu mã nguồn gồm DEMO.md, blockchain/contracts/Bidora.sol, blockchain/contracts/BidoraVND.sol, frontend/Advance.jsx, frontend/Orders.jsx và frontend/Receipt.jsx. Kịch bản cần được tập dượt trên các phiên riêng trước khi trình bày chính thức.'),
])]

for idx, (title, blocks) in enumerate(pages):

    heading = doc.add_paragraph(title, 'Title' if idx == 0 else 'Heading 1')
    heading.paragraph_format.page_break_before = bool(idx)
    number = 0
    for kind, text in blocks:
        if kind == 'h': doc.add_paragraph(text, 'Heading 2')
        elif kind == 'c':
            p = doc.add_paragraph()
            p.paragraph_format.line_spacing = 1.05
            run = p.add_run(text)
            run.font.name = 'Consolas'
            run.font.size = Pt(9)
            run.font.color.rgb = RGBColor.from_string('143F66')
        elif kind == 'table':
            table = doc.add_table(rows=0, cols=len(text[0]))
            for ri, row in enumerate(text):
                cells = table.add_row().cells
                for ci, value in enumerate(row):
                    cells[ci].text = value
                    para = cells[ci].paragraphs[0]
                    para.paragraph_format.space_before = Pt(3)
                    para.paragraph_format.space_after = Pt(3)
                    for run in para.runs: run.font.size = Pt(10)
                    tcpr = cells[ci]._tc.get_or_add_tcPr()
                    borders = OxmlElement('w:tcBorders')
                    for edge in ['top','left','bottom','right']:
                        el = OxmlElement('w:'+edge); el.set(qn('w:val'),'single'); el.set(qn('w:sz'),'4'); el.set(qn('w:color'),'D9D9D9'); borders.append(el)
                    tcpr.append(borders)
                    if ri == 0:
                        sh = OxmlElement('w:shd'); sh.set(qn('w:fill'),'E8EEF4'); tcpr.append(sh)
                        for run in cells[ci].paragraphs[0].runs: run.bold = True
            # The following paragraph supplies spacing.
        else:
            if kind == 'n': number += 1; text = f'{number}. {text}'
            p = doc.add_paragraph(text)
            if kind == 'q':
                p.paragraph_format.left_indent = Inches(.15)
                for run in p.runs: run.italic = True

out = ROOT / 'docs' / 'Huong-dan-demo-5-tinh-nang-blockchain.docx'
for element in [doc.styles.element, doc.element]:
    for border in list(element.iter(qn('w:pBdr'))):
        border.getparent().remove(border)
doc.save(out)
print(out)
