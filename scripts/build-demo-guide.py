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
doc.styles['Title'].font.size = Pt(25)
doc.styles['Heading 1'].font.size = Pt(19)
doc.styles['Heading 2'].font.size = Pt(13)
sec.header.paragraphs[0].text = 'BIDORA  /  HƯỚNG DẪN THUYẾT TRÌNH VÀ THAO TÁC'
sec.header.paragraphs[0].runs[0].font.size = Pt(9)
foot = sec.footer.paragraphs[0]
foot.text = 'Bidora • Ethereum Hardhat • Trang '
field = OxmlElement('w:fldSimple'); field.set(qn('w:instr'), 'PAGE'); foot._p.append(field)

pages = [
('Demo năm tính năng blockchain trong Bidora', [
('p', 'Kịch bản thực hành khoảng 15–20 phút dành cho sinh viên thuyết trình với giảng viên. Tài liệu hướng dẫn trên phiên bản VNĐ hiện tại, dùng PIN và ví nội bộ. Các bước bên dưới là kịch bản để bạn thao tác, chưa phải biên bản đã chạy các phiên minh họa.'),
('h', 'Chuẩn bị trước buổi trình bày'),
('n', 'Mở http://127.0.0.1:3080. Chuẩn bị ba hồ sơ trình duyệt độc lập cho Admin, người bán và người mua A. Thêm hồ sơ thứ tư cho người mua B nếu muốn so sánh hai giá. Hai tab thông thường cùng hồ sơ dùng chung phiên đăng nhập.'),
('n', 'Admin dùng admin@bidora.local, người bán mẫu dùng seller@bidora.local. Dùng mật khẩu hiện tại của tài khoản. Tai-khoan-demo.cmd chỉ hiển thị mật khẩu khởi tạo, không bảo đảm còn đúng nếu đã đổi. Không trình chiếu khóa ví hay mật khẩu.'),
('n', 'Chuẩn bị tài khoản người mua đã xác minh email, hồ sơ CCCD mô phỏng được duyệt, có ví và PIN 6 số. Dùng số CCCD giả cho đồ án. Kiểm tra người bán còn quyền bán.'),
('n', 'Người mua A cần ít nhất 25 triệu VNĐ mô phỏng, người mua B cần ít nhất 2 triệu để đặt cọc. Kiểm tra Quản lý ví trước buổi demo. Khi bật SePay, chỉ dùng giao dịch nạp đã ghi nhận, không áp dụng hướng dẫn nạp ngân hàng mô phỏng cũ.'),
('n', 'Người bán tạo hai hồ sơ DEMO A và DEMO B. Mỗi hồ sơ đặt giá khởi điểm 10.000.000, cọc 2.000.000, các giai đoạn 10 phút. Admin duyệt mở phiên và ghi lại mã thực tế. DEMO A dùng cho bán thành công, DEMO B dùng để mất cọc.'),
('p', 'Trước mỗi lần tua, Admin kiểm tra đúng mã phiên trong hộp xác nhận. Tua sẽ làm hết hạn giai đoạn của phiên đã chọn. Chỉ tua sang chốt sau khi người cần mở giá đã mở thành công.'),
('h', 'Lời mở đầu'),
('q', '“Em trình bày năm ứng dụng blockchain gồm đấu giá kín, xử lý cọc, giữ tiền trung gian, phân bổ phí và truy xuất lịch sử. Người dùng thao tác bằng VNĐ mô phỏng, còn hợp đồng Solidity thực thi quy tắc trên Hardhat. Backend ký giao dịch bằng ví nội bộ sau khi xác thực PIN.”'),
]),
('1 Đấu giá kín và cập nhật giá', [
('p', 'Dùng DEMO A. Mục tiêu là chứng minh giá được giữ kín trong giai đoạn nhận giá và chỉ cam kết cuối cùng có hiệu lực. Thời lượng dự kiến 4 phút.'),
('n', 'Người mua A mở DEMO A trong Sàn đấu giá. Nhập 18.000.000 VNĐ, tạo mật khẩu sao lưu riêng rồi xác nhận PIN để cam kết và cọc 2.000.000. Ghi số dư trước và sau giao dịch. Nếu ban đầu có 30 triệu thì sau cọc còn 28 triệu, chưa tính các giao dịch khác.'),
('n', 'A chọn cập nhật giá kín thành 20.000.000 và xác nhận. Kiểm tra cọc vẫn chỉ là 2.000.000. Bản sao mở giá mới được lưu mã hóa theo luồng ứng dụng. Có thể tải JSON tự nguyện làm bản dự phòng.'),
('n', 'Nếu có B, B đặt 19.000.000 và cọc 2.000.000. Trong giai đoạn nhận giá, mở Lịch sử trên blockchain để chỉ ra sự kiện cam kết và cập nhật. Không hiển thị mật khẩu sao lưu, salt hoặc nội dung bản mở giá trước hạn.'),
('n', 'Admin bấm Demo · Tua tới mốc tiếp theo, kiểm tra đúng DEMO A rồi Xác nhận tua để vào giai đoạn mở giá. A mở bằng bản sao lưu mới nhất và mật khẩu. Nếu B tham gia, B cũng mở giá.'),
('n', 'Admin tua đến hết mở giá rồi bấm Chốt kết quả nếu cần. Kiểm tra A thắng 20.000.000. Ghi mã giao dịch và số khối của thao tác mở giá và chốt.'),
('h', 'Kết quả cần chỉ trên màn hình'),
('p', 'Trước mở giá có cam kết và lịch sử cập nhật. Sau mở giá xuất hiện mức giá công khai. A thắng với giá 20 triệu. Cập nhật không thu thêm cọc. Nếu bằng giá, hệ thống ưu tiên cam kết có hiệu lực được xác nhận trước, không lấy thời điểm đặt lần đầu làm ưu tiên cố định.'),
('h', 'Lời thuyết trình'),
('q', '“Trình duyệt băm mã mạng, địa chỉ hợp đồng, mã phiên, ví, giá và salt ngẫu nhiên. Hợp đồng lưu cam kết này. Khi mở, hợp đồng tính lại mã băm và chỉ chấp nhận dữ liệu trùng với cam kết cuối. Điều này hạn chế việc nhìn giá đối thủ để bám giá, còn thông đồng ngoài hệ thống vẫn có thể xảy ra.”'),
('p', 'Không thử mở giá sai bằng bản sao duy nhất đang có. Có thể giải thích quy tắc kiểm tra từ hợp đồng thay vì làm mất khả năng mở giá của phiên chính.'),
]),
('2 Đặt cọc hoàn cọc và xử phạt', [
('p', 'Dùng B thua hợp lệ ở DEMO A để minh họa hoàn cọc và dùng DEMO B riêng để minh họa mất cọc. Thời lượng dự kiến 3 phút.'),
('n', 'Sau khi chốt DEMO A, B kiểm tra khoản cọc 2.000.000 được hoàn hoặc có thể yêu cầu hoàn theo trạng thái giao diện. Nếu tiền nằm ở mục Có thể rút từ hợp đồng, thực hiện rút về số dư Bidora và xác nhận PIN.'),
('n', 'A hoặc tài khoản người mua còn quyền tham gia đặt một giá hợp lệ tại DEMO B và nộp cọc 2.000.000. Ghi lại số dư trước và sau.'),
('n', 'Admin tua DEMO B qua giai đoạn nhận giá rồi hết giai đoạn mở giá. Cố ý không mở giá ở DEMO B. Chọn Chốt kết quả hoặc Chốt phiên và xử lý quá hạn theo trạng thái.'),
('n', 'Kiểm tra phiên không có giá hợp lệ, người tham gia không nhận lại 2.000.000 tiền cọc. Đối chiếu lịch sử giao dịch và số tiền phạt. Có thể tải lại trang để xác nhận kết quả đã lưu.'),
('h', 'Biến thể người thắng bỏ thanh toán'),
('p', 'Dùng một phiên thứ ba nếu muốn trình bày thêm. Người mua đặt và mở giá đúng hạn, Admin chốt có người thắng. Người thắng không thanh toán. Admin tua riêng phiên qua hạn thanh toán rồi xử lý quá hạn. Kiểm tra mất toàn bộ cọc và phiên có thể được Admin mở lại từ hồ sơ cũ. Không dùng DEMO A cho nhánh này vì DEMO A cần thanh toán để demo giữ tiền.'),
('h', 'Lời thuyết trình'),
('q', '“Người tham gia chỉ cọc một lần. Người thua đã mở giá hợp lệ được hoàn cọc. Người không mở giá hoặc người thắng không thanh toán đúng hạn mất toàn bộ cọc. Hợp đồng kiểm tra thời hạn và trạng thái trước khi phân bổ tiền phạt theo quy định.”'),
('h', 'Điểm cần giải thích chính xác'),
('p', 'Mốc thời gian nằm trong điều kiện của hợp đồng. Để cập nhật trạng thái và phân bổ tiền, cần giao dịch do worker hoặc người có quyền gửi. Blockchain không tự chạy một hàm chỉ vì đồng hồ vừa hết giờ. Việc tua thời gian là công cụ demo được thiết kế cho mạng cục bộ.'),
]),
('3 Giữ tiền trung gian và xác nhận nhận hàng', [
('p', 'Quay lại DEMO A sau khi A thắng với giá 20.000.000. Thời lượng dự kiến 4 phút. Phần đấu giá đã chốt, nghiệp vụ giao nhận tiếp tục trong mục Đơn hàng.'),
('n', 'A mở Đấu giá của tôi → Đơn hàng, chọn đơn của DEMO A. Nhập địa chỉ nhận hàng giả rồi thanh toán thêm 18.000.000 bằng PIN. Tổng đã nộp là cọc 2 triệu cộng thanh toán 18 triệu, bằng 20 triệu.'),
('n', 'Người bán mở cùng đơn. Kiểm tra tiền chưa được giải ngân để rút. Hợp đồng đang giữ tiền trong quá trình giao hàng.'),
('n', 'Người bán chọn Gửi mã vận đơn, điền mã DEMOA001, thông tin hãng mô phỏng và địa chỉ nhận hàng trả. Admin thực hiện Xác nhận bàn giao rồi Xác nhận giao thành công khi giao diện cho phép. Nhập lý do và ảnh minh họa nếu được yêu cầu.'),
('n', 'A kiểm tra đơn đã giao rồi bấm Đã nhận và đồng ý giải ngân, xác nhận hành động và PIN nếu được yêu cầu. Đây là thao tác làm giải ngân ngay, chỉ bấm khi đã hoàn tất phần trình bày giữ tiền.'),
('n', 'Kiểm tra trạng thái hoàn tất và Biên lai. Người bán có khoản được nhận, sau đó rút từ hợp đồng về số dư Bidora nếu chưa được ghi có vào số dư sử dụng.'),
('h', 'Lời thuyết trình'),
('q', '“Sau thanh toán, tiền nằm trong cơ chế escrow của hợp đồng. Người bán chưa được rút ngay. Khi người mua xác nhận nhận hàng, hợp đồng mới phân bổ tiền. Nếu đã giao thành công và hết 48 giờ không tranh chấp, worker có thể gửi giao dịch để giải ngân theo điều kiện hợp đồng.”'),
('h', 'Nhánh khiếu nại nếu giảng viên yêu cầu'),
('p', 'Chuẩn bị một đơn khác đã giao nhưng chưa xác nhận nhận. Người mua chọn Mở tranh chấp, gửi lý do và bằng chứng. Kiểm tra tiền bị giữ. Admin Phân xử hoàn một phần hoặc bác khiếu nại. Hoàn toàn bộ sau khi nhận hàng cần quy trình trả hàng và xác nhận phù hợp. Không dùng đơn đã giải ngân để minh họa đóng băng tiền còn trong escrow.'),
('p', 'Blockchain lưu trạng thái và dấu vết giao dịch. Admin mô phỏng vận chuyển và đánh giá bằng chứng ngoài đời. Địa chỉ và ảnh bằng chứng được backend quản lý.'),
]),
('4 Phân chia tiền và phí sàn', [
('p', 'Dùng Biên lai của DEMO A vừa hoàn tất. Thời lượng dự kiến 2 phút. Mục tiêu là đối chiếu toàn bộ tiền đầu vào và tiền được phân bổ.'),
('n', 'Mở Biên lai của đơn DEMO A. Chỉ lần lượt Cọc của người thắng, Thanh toán thêm và Tổng đã nộp.'),
('n', 'Chỉ các khoản Hoàn cho người mua, Người bán nhận, Phí sàn và Tổng phân bổ. Kiểm tra thông báo Đã đối soát khi số tiền cân bằng.'),
('n', 'Ở tài khoản người bán, kiểm tra khoản nhận từ đơn này. Nếu có nhiều đơn hoặc từng rút tiền, đối chiếu từng dòng thời gian thay vì lấy tổng số dư hiện tại làm doanh thu riêng của DEMO A.'),
('table', [ ['Khoản tiền', 'Giá trị VNĐ'], ['Cọc của người thắng', '2.000.000'], ['Thanh toán thêm', '18.000.000'], ['Tổng giá trị giao dịch', '20.000.000'], ['Phí sàn do người bán chịu', '400.000'], ['Người bán nhận', '19.600.000'] ]),
('h', 'Lời thuyết trình'),
('q', '“Hợp đồng tính phí 2% trên giá trị giao dịch sau phần hoàn tiền. Với 20 triệu và không hoàn tiền, sàn nhận 400 nghìn, người bán nhận 19,6 triệu. Cọc là một phần của giá thanh toán, vì vậy tổng tiền của người mua vẫn là 20 triệu.”'),
('h', 'Ví dụ hoàn tiền một phần'),
('p', 'Nếu hoàn 5 triệu từ đơn 20 triệu, cơ sở tính phí còn 15 triệu. Phí là 300.000 và người bán nhận 14.700.000. Tổng 5.000.000 + 300.000 + 14.700.000 = 20.000.000. Đây là ví dụ giải thích, chỉ khẳng định đã demo khi thực sự thao tác nhánh hoàn một phần ở đơn riêng.'),
('p', 'Khoản rút về số dư Bidora là chuyển trong sổ số dư mô phỏng. Chuyển khoản thật vào tài khoản ngân hàng và giải ngân VNĐ thật cần cơ chế thanh toán ngân hàng riêng. Không suy diễn số dư demo theo hệ số ×1.000 thành nghĩa vụ hoàn tiền thật cùng tỷ lệ.'),
]),
('5 Truy xuất lịch sử và chứng minh giao dịch', [
('p', 'Dùng DEMO A, DEMO B và lịch sử nạp tiền đã có. Thời lượng dự kiến 3 phút. Mục tiêu là liên kết thao tác trên ứng dụng với giao dịch và sự kiện blockchain.'),
('n', 'Mở Lịch sử trên blockchain ở phiên DEMO A và Dòng thời gian trong Biên lai. Chỉ chuỗi sự kiện mở phiên, cam kết, cập nhật, mở giá, chốt, thanh toán và giải ngân theo dữ liệu thực tế.'),
('n', 'Chọn một giao dịch mở giá hoặc thanh toán. Sao chép đầy đủ mã Tx và chỉ số khối, địa chỉ thực hiện, thời điểm hiển thị. Tải lại trang và kiểm tra giao dịch vẫn xuất hiện.'),
('n', 'Mở DEMO B và chỉ ra kết quả phạt tương ứng với giao dịch xử lý quá hạn. Đối chiếu với số dư và khoản cọc đã quan sát ở bước 2.'),
('n', 'Mở Quản lý ví để trình bày lần nạp SePay đã có. Dùng số tiền và mã giao dịch đang hiện trong lịch sử. Không cần chuyển tiền thật lần nữa để phục vụ bài trình bày.'),
('h', 'Lời thuyết trình'),
('q', '“Mỗi thay đổi trạng thái quan trọng được gửi thành giao dịch và phát sự kiện trên Hardhat. Em có thể đối chiếu mã giao dịch, số khối, số tiền và biên lai. Giao diện đọc lại dữ liệu để giải thích quá trình từ đặt cọc đến phân bổ tiền.”'),
('h', 'Giải thích nạp SePay đúng phạm vi'),
('p', 'Ngân hàng nhận chuyển khoản thật. SePay báo cho backend qua webhook. Backend xác thực HMAC và kiểm tra điều kiện, sau đó gọi hợp đồng ghi có VNĐ mô phỏng theo tỷ lệ đã cấu hình. Chống xử lý trùng ở luồng tích hợp giúp một giao dịch nhận tiền không bị cộng lại khi SePay gửi lại thông báo. Blockchain không tự quan sát tài khoản ngân hàng.'),
('h', 'Điểm cần nói rõ về tính minh bạch'),
('p', 'Hardhat là mạng cục bộ do hệ thống vận hành. Mã Tx không tra được trên Etherscan Mainnet. Backend quản lý khóa ví và ký thay người dùng. Người quản trị hạ tầng có thể thay hoặc khởi tạo lại môi trường, nên không tuyên bố dữ liệu tuyệt đối bất biến trước chính người vận hành. Muốn kiểm chứng sâu cần truy vấn node và receipt, ngoài việc nhìn giao diện.'),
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
('p', 'DEMO A có cam kết cập nhật, mở đúng giá 20 triệu, đã thanh toán và giải ngân. Biên lai cân bằng 20 triệu, phí 400 nghìn, người bán nhận 19,6 triệu. DEMO B chứng minh mất 2 triệu vì không mở giá. Mỗi kết quả có giao dịch blockchain để đối chiếu.'),
('h', 'Lời kết bài trình bày'),
('q', '“Trong phạm vi đồ án, hợp đồng thực thi cam kết giá, khóa và phân bổ tiền theo trạng thái. Backend phụ trách tài khoản, bằng chứng, vận chuyển mô phỏng và kết nối SePay. Giá trị của blockchain thể hiện ở quy tắc có thể kiểm tra và lịch sử giao dịch có thể đối soát.”'),
('p', 'Tài liệu đối chiếu mã nguồn gồm DEMO.md, blockchain/contracts/Bidora.sol, blockchain/contracts/BidoraVND.sol, frontend/Advance.jsx, frontend/Orders.jsx và frontend/Receipt.jsx. Kịch bản cần được tập dượt trên các phiên riêng trước khi trình bày chính thức.'),
])]

for idx, (title, blocks) in enumerate(pages):
    if idx: doc.add_page_break()
    doc.add_paragraph(title, 'Title' if idx == 0 else 'Heading 1')
    number = 0
    for kind, text in blocks:
        if kind == 'h': doc.add_paragraph(text, 'Heading 2')
        elif kind == 'table':
            table = doc.add_table(rows=0, cols=2)
            for ri, row in enumerate(text):
                cells = table.add_row().cells
                for ci, value in enumerate(row):
                    cells[ci].text = value
                    tcpr = cells[ci]._tc.get_or_add_tcPr()
                    borders = OxmlElement('w:tcBorders')
                    for edge in ['top','left','bottom','right']:
                        el = OxmlElement('w:'+edge); el.set(qn('w:val'),'single'); el.set(qn('w:sz'),'4'); el.set(qn('w:color'),'D9D9D9'); borders.append(el)
                    tcpr.append(borders)
                    if ri == 0:
                        sh = OxmlElement('w:shd'); sh.set(qn('w:fill'),'E8EEF4'); tcpr.append(sh)
                        for run in cells[ci].paragraphs[0].runs: run.bold = True
            doc.add_paragraph()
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
