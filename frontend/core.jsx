import { outcome, hasOrder } from '../shared/orders.js'
import React, { useContext, createContext } from 'react'
import {
  BrowserProvider,
  Contract,
  parseEther,
  formatEther,
  keccak256,
  AbiCoder,
  hexlify,
  toUtf8Bytes,
  verifyMessage,
} from 'ethers'
import { X, Clock3 } from 'lucide-react'
import { checkedNonce, conflict } from './nonce.js'
import { isNonceError } from './wallet-errors.js'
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
export const eth = (n) => formatEther(n ?? 0).replace(/\.0$/, '')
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
export async function chooseWallet(mm = window.ethereum) {
  if (!mm) throw Error('Hãy mở trang trong trình duyệt đã cài MetaMask.')
  // Refresh account access only on an explicit click. Signing remains a separate action.
  try {
    await mm.request({ method: 'wallet_requestPermissions', params: [{ eth_accounts: {} }] })
  } catch (cause) {
    throw Object.assign(new Error('Không thể chọn lại ví.', { cause }), {
      payload: { method: 'wallet_requestPermissions' },
    })
  }
  const [address] = await mm.request({ method: 'eth_accounts' })
  if (!address)
    throw Error(
      'MetaMask chưa chia sẻ tài khoản. Hãy kiểm tra Permissions cho ' + location.host + '.',
    )
  return address
}
export async function wallet(expected, mm = window.ethereum) {
  if (!mm) throw Error('Cần cài tiện ích MetaMask trên trình duyệt để ký giao dịch.')
  await mm.request({ method: 'eth_requestAccounts' })
  if (parseInt(await mm.request({ method: 'eth_chainId' }), 16) !== 31337) {
    try {
      await mm.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x7a69' }] })
    } catch (e) {
      if (e.code !== 4902) throw e
      await mm.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: '0x7a69',
            chainName: 'Bidora Hardhat',
            rpcUrls: ['http://127.0.0.1:8545'],
            nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
          },
        ],
      })
    }
  }
  const signer = await new BrowserProvider(mm).getSigner()
  if ((await signer.provider.getNetwork()).chainId !== 31337n)
    throw Error('Hãy chọn mạng Hardhat 31337.')
  if (expected && !eq(signer.address, expected))
    throw Error('Đổi sang ví ' + short(expected) + ' trên MetaMask.')
  return signer
}
export async function linkWallet(expected, swap = false) {
  const mm = window.ethereum
  const signer = await wallet(expected, mm)
  const address = signer.address
  const { nonce } = await api('challenge', { wallet: address, swap })
  const checkAccount = async () => {
    const accounts = await mm.request({ method: 'eth_accounts' })
    if (!eq(accounts[0], address))
      throw Error('Ví đã thay đổi. Chọn lại ' + short(address) + ' rồi bấm Liên kết MetaMask.')
  }
  await checkAccount()
  // Use the original provider so its nested error code survives the signing step.
  let signature
  try {
    signature = await mm.request({
      method: 'personal_sign',
      params: [hexlify(toUtf8Bytes(nonce)), address.toLowerCase()],
    })
  } catch (cause) {
    throw Object.assign(new Error('Chưa nhận được chữ ký.', { cause }), {
      payload: { method: 'personal_sign' },
    })
  }
  await checkAccount()
  let signerMatches = false
  try {
    signerMatches = eq(verifyMessage(nonce, signature), address)
  } catch {
    // Invalid or unsupported signatures must not be submitted for registration.
  }
  if (!signerMatches)
    throw Error(
      'Chữ ký không khớp ví ' + short(address) + '. Hãy kiểm tra đúng tài khoản MetaMask.',
    )
  await api('link', { wallet: address, signature })
}
export async function transact(config, expected, method, ...args) {
  if (config.local) {
    if (!expected) throw Error('Cần liên kết ví thử nghiệm.')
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
        ? ' · ' + short(args[2]) + ' · khởi điểm ' + eth(args[3]) + ' ETH'
        : args.length
          ? ' · phiên ' + code(args[0])
          : '')
    const amount = request.value
      ? 'Gửi ' + eth(request.value) + ' ETH'
      : method === 'reveal'
        ? 'Giá ' + eth(args[1]) + ' ETH'
        : 'Chỉ trả phí mạng'
    if (
      !window.confirm(
        'Hardhat 31337 · ETH thử nghiệm\n' +
          label +
          '\nVí ' +
          short(expected) +
          ' · ' +
          amount +
          '\nXác nhận giao dịch?',
      )
    )
      throw Error('Đã hủy xác nhận trên ví Hardhat.')
    const result = await api('local/send', {
      run: config.run,
      from: expected,
      to: config.address,
      nonce: status.nonce,
      data: request.data,
      value: String(request.value ?? 0),
    })
    return result.hash
  }
  const mm = window.ethereum
  const signer = await wallet(expected, mm)
  const c = new Contract(config.address, config.abi, signer)
  if ((await signer.provider.getCode(config.address)) === '0x')
    throw Error('Không tìm thấy hợp đồng. Kiểm tra RPC của mạng 31337 và tải lại trang.')
  const status = () => api('wallet?address=' + signer.address)
  const request = await c[method].populateTransaction(...args)
  const nonce = await checkedNonce(mm, signer.address, config.run, await status(), status)
  // Always leave signing to the wallet. Never retry a transfer or bid automatically.
  try {
    const response = await signer.sendTransaction({ ...request, nonce })
    const receipt = await response.wait()
    return receipt.hash
  } catch (err) {
    if (!isNonceError(err)) throw err
    const live = await status().catch(() => null)
    const hint =
      live && live.run === config.run && live.latest === live.nonce
        ? 'Hardhat hiện cần nonce ' +
          live.nonce +
          '. Kiểm tra lịch sử trước khi thử lại. Nếu MetaMask đề xuất số khác, xem Custom nonce.'
        : 'Kiểm tra giao dịch đang chờ và tải lại trang.'
    throw conflict('Giao dịch bị lệch nonce. ' + hint)
  }
}
export const digest = (cfg, id, addr, price, salt) =>
  keccak256(
    AbiCoder.defaultAbiCoder().encode(
      ['uint256', 'address', 'uint256', 'address', 'uint256', 'bytes32'],
      [31337, cfg.address, id, addr, parseEther(price), salt],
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
export function EthIcon() {
  return (
    <svg viewBox="0 0 18 28" width="15" height="22" fill="currentColor" aria-hidden="true">
      <path d="M9 0 0 14l9 5 9-5z" />
      <path opacity=".72" d="M0 16l9 12 9-12-9 5z" />
      <path opacity=".5" fill="#fff" d="M9 0v19l9-5z" />
    </svg>
  )
}
