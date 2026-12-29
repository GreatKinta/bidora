import { outcome, hasOrder } from '../shared/orders.js'
import React, { useContext, createContext } from 'react'
import { Contract, keccak256, AbiCoder, hexlify, toUtf8Bytes } from 'ethers'
import { X, Clock3 } from 'lucide-react'
export const Context = createContext(null)
export const useApp = () => useContext(Context)
export const cats = [
  'Tất cả',
  'Công nghệ',
  'Máy ảnh',
  'Đồng hồ',
  'Âm thanh',
  'Xe máy',
  'Thời trang',
  'Khác',
]
export const short = (s) => (s ? s.slice(0, 6) + '…' + s.slice(-4) : '—')
export const eq = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase()
export const money = (n) => BigInt(n ?? 0).toLocaleString('vi-VN')
export const code = (n) => '#' + String(n).padStart(3, '0')
export const date = (n) => new Date(n * 1000).toLocaleString('vi-VN')
export const phases = [
  'Đang nhận giá',
  'Đang mở giá',
  'Chờ chốt',
  'Chờ thanh toán',
  'Quá hạn',
  'Đã bán',
  'Không bán được',
  'Tạm dừng',
  'Đã hủy',
  'Chờ gửi hàng',
  'Đang giao',
  'Đã giao',
  'Đang phân xử',
  'Chờ trả hàng',
  'Đang trả hàng',
  'Giao dịch thành công',
  'Hoàn một phần',
  'Hoàn tiền · Không gửi hàng',
  'Hoàn tiền · Thất lạc',
  'Hoàn tiền · Tranh chấp',
]
export const phase = (l, t) =>
  l.paused
    ? 7
    : l.state === 4
      ? 8
      : l.stage
        ? l.stage === 7
          ? outcome(l)
          : 8 + l.stage
        : l.state === 2
          ? 5
          : l.state === 3
            ? 6
            : t < l.bidEnd
              ? 0
              : t < l.revealEnd
                ? 1
                : l.state === 0
                  ? 2
                  : t >= l.payEnd
                    ? 4
                    : 3
export const auctionPhase = (l, t) => (hasOrder(l) ? 5 : phase(l, t))
export const auctionLabels = phases.slice(0, 9)
auctionLabels[5] = 'Đã kết thúc'
export const deadline = (l, t) =>
  l.paused
    ? l.paused + 172800
    : l.stage
      ? l.due
      : [l.bidEnd, l.revealEnd, l.payEnd, l.payEnd, l.payEnd][phase(l, t)]
export function countdown(sec) {
  const left = Math.max(0, sec)
  return [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
export function Clock({ l }) {
  const { now } = useApp()
  const end = deadline(l, now)
  return (
    <span className="clock">
      <Clock3 size={15} />
      {end > now
        ? countdown(end - now)
        : l.stage === 7
          ? BigInt(l.refund) > 0n
            ? 'Đã ghi có'
            : 'Đã giải ngân'
          : l.stage
            ? 'Chờ xử lý'
            : 'Đã hết giờ'}
    </span>
  )
}
export function Phase({ l, auction = false }) {
  const i = (auction ? auctionPhase : phase)(l, useApp().now)
  return (
    <span className={'phase p' + i}>
      <i />
      {auction ? auctionLabels[i] : phases[i]}
    </span>
  )
}
export async function api(path, body) {
  const res = await fetch(
    '/api/' + path,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {},
  )
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Error(data.error || 'Không thể truy cập. Vui lòng thử lại.')
  return data
}
export function askPin(label) {
  return new Promise((resolve, reject) => {
    const d = document.createElement('dialog')
    d.innerHTML =
      '<form class="stack"><h2>Xác nhận giao dịch</h2><p></p><label>PIN giao dịch (6 số)<input type="password" name="pin" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="off" autofocus></label><button class="btn primary">Xác nhận</button><button type="button" class="btn light">Hủy</button></form>'
    d.querySelector('p').textContent = label
    d.querySelector('button[type=button]').onclick = () => d.close()
    d.querySelector('form').onsubmit = (e) => {
      e.preventDefault()
      resolve(e.target.elements.pin.value)
      d.close()
    }
    d.onclose = () => {
      d.remove()
      reject(Error('Đã hủy xác nhận.'))
    }
    document.body.append(d)
    d.showModal()
  })
}
export async function transact(config, expected, method, ...args) {
  if (!config.hasPin) throw Error('Vào Quản lý ví để tạo PIN giao dịch trước.')
  if (!expected) throw Error('Hãy đăng nhập lại.')
  const vnd = ['commit', 'pay'].includes(method) ? args.pop().vnd : 0n
  const request = await new Contract(config.address, config.abi)[method].populateTransaction(
    ...args,
  )
  const status = await api('wallet?address=' + expected)
  const labels = {
    create: 'Mở phiên',
    updateBid: 'Cập nhật giá kín · Không cọc thêm',
    commit: 'Cam kết và đặt cọc',
    reveal: 'Công khai giá',
    pay: 'Thanh toán',
    receiveGoods: 'Giải ngân',
    withdraw: 'Rút tiền về ví',
    refund: 'Nhận lại cọc',
    finalize: 'Chốt phiên',
  }
  const label =
    labels[method] +
    (method === 'create'
      ? ' · ' + short(args[2]) + ' · khởi điểm ' + money(args[3]) + ' VNĐ'
      : args.length
        ? ' · phiên ' + code(args[0])
        : '')
  const amount = vnd
    ? 'Gửi ' + money(vnd) + ' VNĐ'
    : method === 'reveal'
      ? 'Giá ' + money(args[1]) + ' VNĐ'
      : 'Miễn phí giao dịch mạng'
  const pin = await askPin(label + ' · ' + amount)
  const result = await api('local/send', {
    pin,
    run: config.run,
    from: expected,
    to: config.address,
    nonce: status.nonce,
    data: request.data,
    vnd: String(vnd),
  })
  return result.hash
}
export const digest = (cfg, id, addr, price, salt) =>
  keccak256(
    AbiCoder.defaultAbiCoder().encode(
      ['uint256', 'address', 'uint256', 'address', 'uint256', 'bytes32'],
      [31337, cfg.address, id, addr, BigInt(price), salt],
    ),
  )
export function Modal({ title, close, children }) {
  const ref = React.useRef()
  React.useEffect(() => {
    const d = ref.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="stack">
        <div className="between">
          <h2>{title}</h2>
          <button aria-label="Đóng" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Copy({ value, label }) {
  const { act } = useApp()
  return (
    <button
      className="mono"
      title={value}
      onClick={() => act(() => navigator.clipboard.writeText(value), 'Đã sao chép')}
    >
      {label || short(value)}
    </button>
  )
}
export function Empty({ children }) {
  return <div className="empty">{children}</div>
}
