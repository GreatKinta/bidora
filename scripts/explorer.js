import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { setTimeout as wait } from 'node:timers/promises'
import { Contract, JsonRpcProvider, AbiCoder, keccak256, isHexString } from 'ethers'

const read = path => JSON.parse(readFileSync(path, 'utf8'))
const rpc = new JsonRpcProvider(process.env.RPC, 31337, { cacheTimeout: -1 })
const log = console.log
const money = n => BigInt(n).toLocaleString('vi-VN') + ' VNĐ'
const menu = [
  'Thông tin mạng Blockchain', 'Danh sách 10 khối mới nhất', 'Chi tiết khối',
  'Tra cứu giao dịch bằng Tx hash', 'Lịch sử phiên đấu giá', 'Mã băm giá đấu',
  'Kiểm chứng Commit–Reveal', 'Dòng tiền theo phiên', 'Theo dõi khối và giao dịch trực tiếp',
]
function number(value, min = 0) {
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(+value) || +value < min)
    throw Error('Vui lòng nhập số nguyên hợp lệ.')
  return +value
}
function describe(event) {
  if (!event) return
  log('  ' + event.fragment.name, event.fragment.inputs.map((f,i) => f.name + '=' + event.args[i]).join('  '))
}
async function main() {
  const { address, run } = read((process.env.DATA_DIR || '.local') + '/network-vnd.json')
  if (BigInt(await rpc.send('eth_chainId', [])) !== 31337n ||
      (process.env.BIDORA_PERSIST === '1' && (await rpc.send('bidora_status', [])).run !== run))
    throw Error('Mạng hiện tại không khớp dữ liệu Bidora.')
  const auction = new Contract(address, read('.local/contractVND.json').abi, rpc)
  const bank = new Contract(await auction.ledger(), read('.local/bank.json').abi, rpc)
  const contracts = new Map([auction, bank].map(c => [c.target.toLowerCase(), c.interface]))
  function parse(entry) {
    return contracts.get(entry.address.toLowerCase())?.parseLog(entry)
  }
  async function transaction(hash) {
    if (!isHexString(hash, 32)) throw Error('Cần mã Tx đầy đủ gồm 0x và 64 ký tự hex.')
    const r = await rpc.getTransactionReceipt(hash)
    if (!r) throw Error('Chưa tìm thấy biên lai trên mạng này.')
    log('Tx', hash, '\nKhối', r.blockNumber, '·', r.blockHash)
    log('Từ', r.from, '\nĐến', r.to, '\nGas đã dùng', String(r.gasUsed), '·', r.status === 1 ? 'Thành công' : 'Thất bại')
    for (const entry of r.logs) describe(parse(entry))
  }
  async function block(n, detail) {
    const b = await rpc.getBlock(n)
    if (!b) throw Error('Không tìm thấy khối.')
    log('Khối', n, '·', b.transactions.length, 'giao dịch ·', b.hash)
    if (detail) {
      log('Parent hash', b.parentHash, '\nThời gian khối', new Date(b.timestamp * 1000).toISOString(), '· Gas', String(b.gasUsed))
      for (const hash of b.transactions) log('Tx', hash)
    }
    return b
  }
  async function lot(choice, id) {
    const head = await rpc.getBlockNumber()
    const rows = (await auction.queryFilter('*', 0, head)).filter(e => e.args?.id === BigInt(id))
    if (!rows.length) throw Error('Không tìm thấy phiên #' + id)
    log('Phiên #' + id + ' · dữ liệu đến khối ' + head)
    if (choice === 5) {
      for (const e of rows) {
        log('Khối', e.blockNumber, '· Tx', e.transactionHash)
        describe(e)
      }
      return
    }
    if (choice === 8) {
      let deposits = 0n, extra = 0n
      for (const e of rows) {
        if (['Committed','Paid'].includes(e.eventName)) {
          const r = await e.getTransactionReceipt()
          const debit = r.logs.map(parse).find(x => x?.name === 'Debited')
          if (!debit || debit.args.buyer !== e.args.wallet) throw Error('Thiếu chứng từ ghi nợ.')
          if (e.eventName === 'Committed') deposits += debit.args.amount
          else extra += debit.args.amount
          log(e.eventName === 'Paid' ? 'Thanh toán thêm' : 'Cọc', e.args.wallet, money(debit.args.amount))
        }
        if (e.eventName === 'Refunded') log('Hoàn cọc', e.args.wallet, money(e.args.amount))
        if (e.eventName === 'Finalized') log('Cọc chưa mở lúc chốt', money(e.args.forfeited))
        if (e.eventName === 'Defaulted') log('Phạt bỏ thanh toán', money(e.args.fee))
      }
      log('Tổng cọc mọi ví', money(deposits), '· Tổng thanh toán thêm', money(extra))
      const paid = rows.find(e => e.eventName === 'Paid')
      const settled = rows.find(e => e.eventName === 'Settled')
      if (!paid) return log('Chưa ghi nhận thanh toán của người thắng.')
      log('Giá trúng', money(paid.args.price), '· Cọc người thắng', money(paid.args.price - extra))
      if (!settled) return log('Đang giữ tiền trong hợp đồng.')
      const { refund, sellerNet, fee } = settled.args
      log('Hoàn người mua', money(refund), '\nNgười bán nhận', money(sellerNet), '\nPhí sàn', money(fee))
      log(refund + sellerNet + fee === paid.args.price ? 'Tổng phân bổ khớp giá trúng.' : 'Chênh lệch phân bổ!')
      return
    }
    const bids = new Map()
    for (const e of rows) {
      if (!['Committed','BidUpdated','Revealed'].includes(e.eventName)) continue
      const tx = await e.getTransaction()
      const call = auction.interface.parseTransaction(tx)
      if (tx.from !== e.args.wallet || call?.args.id !== BigInt(id)) throw Error('Giao dịch không khớp phiên hoặc ví.')
      const a = call.args
      if (call.name === 'reveal') {
        const bid = bids.get(tx.from)
        if (!bid) throw Error('Thiếu cam kết ban đầu.')
        bid.open = keccak256(AbiCoder.defaultAbiCoder().encode(
          ['uint256','address','uint256','address','uint256','bytes32'],
          [tx.chainId, tx.to, id, tx.from, a.price, a.salt],
        ))
        bid.price = a.price
      } else {
        bids.set(tx.from, { digest: a.digest })
        if (choice === 6) log('Khối', e.blockNumber, '·', call.name, '·', tx.from, '\n', a.digest)
      }
    }
    if (!bids.size) return log('Chưa có cam kết.')
    if (choice === 7) for (const [wallet, bid] of bids) {
      const offer = await auction.offers(id, wallet, { blockTag: head })
      log('Ví', wallet, '\nCam kết cuối', bid.digest, '\nTrên hợp đồng', offer.digest)
      if (!bid.open) log('Chưa mở giá · chưa thể đối chiếu.')
      else {
        log('Mã tính lại', bid.open, '\nGiá đã mở', money(bid.price))
        log(offer.revealed && offer.digest === bid.digest && bid.digest === bid.open ? 'TRÙNG KHỚP' : 'KHÔNG KHỚP')
      }
    }
  }
  async function watch() {
    let cursor = await rpc.getBlockNumber()
    log('Đang theo dõi từ khối', cursor, '· Nhấn Enter để về menu.')
    let done = false
    lines.next().then(() => { done = true })
    while (!done) {
      try {
        const head = await rpc.getBlockNumber()
        if (head < cursor) { log('Chiều cao chuỗi thay đổi.'); cursor = head }
        while (!done && cursor < head) {
          const b = await block(cursor + 1, false)
          for (const hash of b.transactions) await transaction(hash)
          cursor++
        }
      } catch { log('Chưa đọc được khối. Đang thử lại…') }
      await wait(1200)
    }
  }
  const args = process.argv.slice(2)
  const input = createInterface({ input: process.stdin, output: process.stdout })
  const lines = input[Symbol.asyncIterator]()
  async function ask(prompt) {
    process.stdout.write(prompt)
    return (await lines.next()).value?.trim()
  }
  try {
    do {
      if (!args.length) {
        log('\nBIDORA  •  BLOCKCHAIN EXPLORER  |  Chỉ đọc')
        menu.forEach((name,i) => log(i + 1 + '. ' + name))
        log('0. Thoát')
      }
      const raw = args.length ? args[0] : await ask('Chọn mục: ')
      if (raw === undefined || raw === '0') break
      try {
        const choice = number(raw, 1)
        if (choice > menu.length) throw Error('Chọn từ 0 đến 9.')
        if (choice === 1) log('Hardhat · Chain ID 31337 · Khối mới nhất', await rpc.getBlockNumber(),
          '\nBidoraVND', address, '\nDemoBank', bank.target)
        else if (choice === 2) {
          const head = await rpc.getBlockNumber()
          for (let n=head; n>=0 && n>head-10; n--) await block(n,false)
        } else if (choice === 9) await watch()
        else {
          const value = args.length ? args[1] : await ask(choice === 3 ? 'Số khối: ' : choice === 4 ? 'Tx hash: ' : 'Số phiên: ')
          if (!value) throw Error('Thiếu dữ liệu tra cứu.')
          if (choice === 3) await block(number(value), true)
          else if (choice === 4) await transaction(value)
          else await lot(choice,number(value.replace(/^#/, ''),1))
        }
      } catch (e) {
        log('Lỗi:', e.shortMessage || e.message)
        if (args.length) process.exitCode = 1
      }
    } while (!args.length)
  } finally { input.close() }
}
try { await main() }
catch (e) { console.error('Không thể đọc mạng Bidora:', e.shortMessage || e.message); process.exitCode = 1 }
finally { rpc.destroy() }
