// Run on a disposable in-process network only. No connection to the live app or its database.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { ethers: e, network } = require('hardhat')
const artifact = require('../.local/contractVND.json')
const units = (value) => e.parseUnits(String(value), 7)
const dong = (n) => String(n)
const hash = (types, values) => e.keccak256(e.AbiCoder.defaultAbiCoder().encode(types, values))
async function main() {
  assert.equal(network.name, 'hardhat')
  assert(!process.env.BIDORA_CHAIN_DIR)
  const { seal, unseal } = await import('../frontend/backup.js')
  const [admin, service, fund, seller, A, B, C] = await e.getSigners()
  const actors = [admin, service, fund, seller, A, B, C]
  const roles = ['Admin', 'Dịch vụ', 'Quỹ', 'Người bán', 'An', 'Bình', 'Chi']
  const labels = Object.fromEntries(actors.map((a, i) => [a.address, roles[i]]))
  const names = [
    'Chờ thanh toán',
    'Chờ gửi',
    'Đang giao',
    'Đã giao',
    'Tranh chấp',
    'Chờ trả',
    'Đang trả',
    'Đã phân bổ',
  ]
  const cases = []
  const fee = units('0.2')
  for (const [k, title] of [
    'Mua thành công',
    'Bỏ cọc & đấu lại',
    'Hoàn một phần',
    'Hàng giả & trả hàng',
    'Tạm dừng & hủy',
    'Quá hạn gửi hàng',
    'Tự giải ngân',
    'Bằng giá',
  ].entries()) {
    const contract = await new e.ContractFactory(artifact.abi, artifact.bytecode, service).deploy(
      admin.address,
      service.address,
      fund.address,
    )
    await contract.waitForDeployment()
    const bank = new e.Contract(await contract.ledger(), require('../.local/bank.json').abi, admin)
    for (const w of [A, B, C]) {
      await (await bank.connect(w).request(100000000, false)).wait()
      await (await bank.review(await bank.count(), true)).wait()
    }
    const steps = []
    cases.push({ title, address: contract.target, steps })
    const who = (w) => labels[w.address]
    let n = 1,
      lot,
      held = 0n
    async function step(actor, method, args, headline, note, value = 0n) {
      const tx = await contract.connect(actor)[method](...args)
      const r = await tx.wait()
      assert.equal(r.status, 1)
      const events = r.logs
        .filter((row) => row.address === contract.target)
        .map((row) => {
          const parsed = contract.interface.parseLog(row)
          return {
            name: parsed.name,
            fields: Object.fromEntries(
              parsed.fragment.inputs.map((f, i) => [f.name, String(parsed.args[i])]),
            ),
          }
        })
      held += value
      if (method === 'withdraw') held -= BigInt(events[0].fields.amount)
      assert.equal(await e.provider.getBalance(contract.target), 0n)
      const available = await Promise.all(actors.slice(2).map((w) => bank.available(w.address)))
      assert.equal(
        available.reduce((a, b) => a + b, held),
        300000000n,
      )
      const credit = await Promise.all(actors.slice(2).map((w) => contract.balance(w.address)))
      const locked = held - credit.reduce((a, b) => a + b, 0n)
      assert(locked >= 0n)
      lot = await contract.lot(n)
      const order = await contract.orders(n)
      const stage = (await contract.paused(n))
        ? 'Tạm dừng'
        : lot.state === 2n
          ? names[Number(order.stage)]
          : ['Đang đấu giá', 'Chờ thanh toán', '', 'Không bán được', 'Đã hủy'][Number(lot.state)]
      steps.push({
        n,
        headline,
        note,
        method,
        actor: who(actor),
        sender: tx.from,
        events,
        hash: r.hash,
        block: r.blockNumber,
        gas: String(r.fee),
        gasUsed: String(r.gasUsed),
        nonce: tx.nonce,
        value: dong(value),
        stage,
        held: dong(held),
        locked: dong(locked),
        credit: credit.map(dong),
        best: dong(lot.best),
        leader: labels[lot.winner],
        bids: Number(lot.bids),
        opened: Number(lot.opened),
        fees: dong(await contract.fees()),
        penalties: dong(await contract.penalties()),
      })
    }
    const product = e.id('laptop')
    const create = () =>
      step(
        admin,
        'create',
        [
          product,
          e.id('request' + n),
          seller.address,
          units('1'),
          fee,
          [600, 600, 600],
          e.id('terms' + n),
        ],
        n === 1 ? 'Admin mở phiên bán laptop' : 'Mở lại với mã phiên mới',
        n === 1
          ? 'Giá khởi điểm 10.000.000 VNĐ, cọc chung 2.000.000 VNĐ. Admin ký sau khi duyệt. Hợp đồng lưu địa chỉ người bán, ba hạn và mã băm điều khoản. Cả ba giai đoạn demo dài 10 phút.'
          : 'Cùng sản phẩm, cùng người bán, mã yêu cầu mới. Hợp đồng kiểm tra lần trước đã thất bại. Cọc cũ không được dùng lại.',
      )
    for (const w of [seller, A, B, C])
      await (await contract.permissions(w.address, true, 0, 0)).wait()
    await create()
    const time = (t) => network.provider.send('evm_setNextBlockTimestamp', [Number(t)])
    const proof = (w, h) =>
      service.signMessage(
        e.getBytes(
          hash(
            ['uint256', 'address', 'uint256', 'address', 'bytes32'],
            [31337, contract.target, n, w.address, h],
          ),
        ),
      )
    const offers = new Map()
    async function bid(w, price) {
      const old = offers.get(w)
      const salt = e.hexlify(e.randomBytes(32))
      const d = hash(
        ['uint256', 'address', 'uint256', 'address', 'uint256', 'bytes32'],
        [31337, contract.target, n, w.address, units(price), salt],
      )
      const data = { tag: [contract.target, n, w.address].join(':'), price, salt }
      const pass = e.hexlify(e.randomBytes(16))
      const cipher = await seal(data, pass)
      assert.deepEqual(await unseal(cipher, pass, data.tag), data)
      const sig = await proof(w, d)
      offers.set(w, { price, salt, d })
      await step(
        w,
        old ? 'updateBid' : 'commit',
        old ? [n, old.d, d, sig] : [n, d, sig],
        who(w) + (old ? ' thay cam kết, không cọc lại' : ' nộp cọc và giấu giá'),
        old
          ? 'Ví ký mã băm mới. Số người đặt giữ nguyên. Thứ tự ưu tiên đổi theo lần cập nhật. Tệp của cam kết trước không còn mở được giá.'
          : 'Trước khi ký, bản sao được mã hóa rồi giải mã thử. Trên chuỗi chỉ có cam kết, chữ ký xác nhận và khoản cọc như nhau. Số VNĐ gửi lúc này không tiết lộ giá đặt.',
        old ? 0n : fee,
      )
      steps.at(-1).digest = d
    }
    async function reveal(w) {
      const { price, salt, d } = offers.get(w)
      await step(
        w,
        'reveal',
        [n, units(price), salt],
        who(w) + ' mở giá ' + units(price).toLocaleString('vi-VN') + ' VNĐ',
        'Ví công khai giá và salt. Hợp đồng băm lại dữ liệu, kiểm tra giá sàn và so với cam kết hiện hành. Không nộp thêm VNĐ.' +
          (k === 7
            ? ' Bình chốt mức 3 trước lần sửa của An, nên Bình được ưu tiên khi bằng giá.'
            : ''),
      )
      steps.at(-1).digest = d
    }
    async function finish() {
      await time(lot.revealEnd)
      await step(
        admin,
        'finalize',
        [n],
        'Chốt kết quả đấu giá',
        'Giá hợp lệ cao nhất thắng và phải trả đúng giá đã mở. Người thắng chuyển sang Đơn hàng. Chốt là thao tác công khai, ví khác cũng có thể gọi.' +
          (k === 0 || k === 1 || k === 3
            ? ' Chi không mở. Cọc của Chi đang chờ xử lý, chưa vào số dư quỹ.'
            : ''),
      )
    }
    const withdraw = (w) =>
      step(
        w,
        'withdraw',
        [],
        who(w) + ' rút VNĐ về ví',
        'Hợp đồng xóa số dư có thể rút trước khi chuyển VNĐ. Một lần rút lấy toàn bộ số dư của địa chỉ trong hợp đồng. Hệ thống trả phí mạng.',
      )
    const record = e.id('mock-record')
    const ship = (i, h, t, amount = '0') =>
      step(service, 'shipping', [n, i, units(amount), record], h, t)
    const mod = (i, h, t) => step(service, 'moderate', [n, i, record], h, t)
    await bid(A, '3')
    if (k === 4) {
      await mod(
        12,
        'Tạm dừng để kiểm duyệt',
        'Không thể đặt, sửa hoặc mở giá trong lúc tạm dừng. Nếu duyệt lại trước 48 giờ, các hạn chưa qua được cộng thời gian dừng.',
      )
      await time((await contract.paused(n)) + 172800n)
      await step(
        service,
        'expire',
        [n],
        'Hết 48 giờ, hủy phiên',
        'Dịch vụ gửi giao dịch sau hạn. Đồng hồ tự chạy nhưng việc cập nhật trạng thái cần một giao dịch.',
      )
      await step(
        service,
        'claim',
        [n, A.address],
        'Cọc được ghi có cho An',
        'Hủy trước thanh toán cho phép hoàn cọc kể cả khi chưa mở giá.',
      )
      await withdraw(A)
      assert.equal(held, 0n)
      continue
    }
    if (k === 0 || k === 7) {
      await bid(B, '3')
      await bid(A, k === 7 ? '3' : '4')
    }
    if ([0, 1, 3].includes(k)) await bid(C, '2')
    await time(lot.bidEnd)
    await reveal(A)
    if (offers.has(B)) await reveal(B)
    await finish()
    if (k === 7) {
      assert.equal(lot.winner, B.address)
      continue
    }
    if (k === 1) {
      await time(lot.payEnd)
      await step(
        service,
        'finalize',
        [n],
        'An không thanh toán',
        'An bỏ thanh toán, Chi không mở giá. Mỗi người mất 2.000.000 VNĐ. Quỹ được ghi có 4.000.000 VNĐ. Không tự đẩy người đứng thứ hai lên.',
      )
      assert.equal(await contract.penalties(), units('0.4'))
      n++
      await create()
      continue
    }
    if (k === 0) {
      await step(
        B,
        'refund',
        [n],
        'Bình nhận lại quyền rút cọc',
        'Bình mở đúng nhưng thua. 2.000.000 VNĐ chuyển từ khoản đang giữ sang số dư có thể rút. Tổng VNĐ trong hợp đồng chưa giảm.',
      )
      await withdraw(B)
    }
    const amount = lot.best - fee
    await step(
      A,
      'pay',
      [n, await proof(A, e.ZeroHash)],
      'An trả thêm ' + amount.toLocaleString('vi-VN') + ' VNĐ',
      'Ứng dụng lưu địa chỉ giao hàng riêng và cấp chữ ký thanh toán. Cọc của An được trừ vào giá trúng. Tiền vào hợp đồng, người bán chưa thể rút.',
      amount,
    )
    if (k === 5) {
      await time((await contract.orders(n)).due)
      await step(
        service,
        'expire',
        [n],
        'Không có vận đơn sau 72 giờ',
        'Người mua được ghi có đủ tiền, phí sàn bằng 0. Backend xử lý điểm uy tín theo lỗi không gửi hàng.',
      )
      assert.equal(await contract.balance(A.address), units('3'))
      continue
    }
    await ship(
      1,
      'Người bán khai vận đơn',
      'Dịch vụ ghi dấu hồ sơ lên chuỗi. Có mã vận đơn chưa có nghĩa là đơn vị vận chuyển đã nhận hàng.',
    )
    await ship(
      2,
      'Admin xác nhận bàn giao',
      'Admin mô phỏng bên vận chuyển. Quá 7 ngày cần tra soát, không mặc định đã giao.',
    )
    await ship(
      3,
      'Giao thành công, bắt đầu 48 giờ',
      'Người mua có thể xác nhận hoặc khiếu nại. Hợp đồng dựa trên xác nhận của dịch vụ, không quan sát được kiện hàng.',
    )
    if (k === 6) {
      await time((await contract.orders(n)).due)
      await step(
        service,
        'expire',
        [n],
        'Giải ngân sau 48 giờ',
        'Không có tranh chấp. Dịch vụ gọi expire sau hạn. 30.000.000 VNĐ được chia thành 29.400.000 VNĐ cho người bán và 600.000 VNĐ phí.',
      )
      assert.equal(await contract.balance(seller.address), units('2.94'))
      continue
    }
    if (k === 0) {
      await step(
        A,
        'receiveGoods',
        [n],
        'An xác nhận đã nhận hàng',
        '40.000.000 VNĐ tiền mua được chia thành 39.200.000 cho người bán và 800.000 phí sàn. Quỹ nhận thêm 2.000.000 cọc của Chi. Tổng quỹ được rút là 2.800.000 VNĐ.',
      )
      assert.equal(await contract.balance(fund.address), units('0.28'))
      assert.equal(await contract.balance(seller.address), units('3.92'))
      await withdraw(seller)
      await withdraw(fund)
      assert.equal(held, 0n)
      continue
    }
    await step(
      service,
      'dispute',
      [n, record],
      'Tạm khóa tiền khi có khiếu nại',
      'Ứng dụng chuyển yêu cầu qua ví dịch vụ. Ảnh và mô tả nằm ngoài chuỗi. Trạng thái tranh chấp ngăn tự giải ngân.',
    )
    if (k === 2) {
      await ship(
        6,
        'Admin duyệt hoàn 5.000.000 VNĐ',
        'An giữ hàng. Giá trị còn lại là 25.000.000 VNĐ. Phí sàn 500.000 VNĐ nên người bán được rút 24.500.000 VNĐ.',
        '0.5',
      )
      assert.equal(await contract.balance(seller.address), units('2.45'))
      continue
    }
    await mod(
      14,
      'Xác minh hàng giả',
      'Backend xử lý uy tín và tạm dừng các phiên liên quan. Trong đơn đang tranh chấp này, quyết định hoàn phải là toàn bộ.',
    )
    await step(
      service,
      'claim',
      [n, C.address],
      'Chi được hoàn cọc dù chưa mở',
      'Khoản phạt đang chờ được miễn do hàng giả. Chi có thể rút 2.000.000 VNĐ.',
    )
    await ship(
      6,
      'Duyệt hoàn toàn bộ',
      'An đã nhận hàng nên chưa được hoàn ngay. An có 72 giờ để gửi trả.',
      '3',
    )
    await ship(
      1,
      'An khai mã gửi trả',
      'Nếu quá hạn, Admin xem xét chứng từ hoặc gia hạn 48 giờ một lần.',
    )
    await ship(
      2,
      'Xác nhận bàn giao hàng trả',
      'Theo dõi hành trình trả. Khi có vấn đề, Admin cần kiểm tra.',
    )
    await ship(
      9,
      'Xác nhận nhận hàng trả',
      'Hoàn đủ 30.000.000 VNĐ cho An. Không thu phí sàn, không thu cọc của Chi.',
    )
    assert.equal(await contract.balance(A.address), units('3'))
    assert.equal(await contract.balance(fund.address), 0n)
  }
  const raw = JSON.stringify(cases)
  const html = fs
    .readFileSync('scripts/blockchain-demo.html', 'utf8')
    .replace(/\/\*RUN_DATA\*\/\s*\[\]/, () => raw)
  assert(html.includes(raw))
  fs.mkdirSync('dist', { recursive: true })
  fs.writeFileSync('dist/Bidora-Blockchain.html', html)
  console.log(
    cases.length +
      ' scenarios, ' +
      cases.reduce((n, c) => n + c.steps.length, 0) +
      ' captured transactions',
  )
}
main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
