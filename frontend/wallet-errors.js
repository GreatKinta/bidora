// Ethers wraps EIP-1193 errors. Inspect known fields only. Never show a payload,
// a challenge, an entire provider message or a signature in the UI.
function inspectError(error) {
  const codes = new Set()
  const messages = []
  const seen = new Set()
  function inspect(value, depth = 0) {
    if (!value || depth > 6 || seen.has(value)) return
    if (typeof value === 'string') {
      messages.push(value)
      return
    }
    if (typeof value !== 'object') return
    seen.add(value)
    if (value.code != null) codes.add(String(value.code))
    if (typeof value.message === 'string') messages.push(value.message)
    for (const key of ['error', 'info', 'data', 'originalError', 'cause']) {
      inspect(value[key], depth + 1)
    }
  }
  inspect(error)
  return { codes, msg: messages.join(' ') }
}

export function isNonceError(error) {
  const { codes, msg } = inspectError(error)
  return codes.has('NONCE_EXPIRED') || codes.has('REPLACEMENT_UNDERPRICED') ||
    /nonce too (low|high)|nonce has already been used|incorrect nonce|invalid transaction nonce|expected nonce|replacement transaction underpriced/i.test(msg)
}

export function walletError(error, method = '') {
  const { codes, msg } = inspectError(error)
  const op = method || error?.payload?.method || error?.info?.payload?.method
  const signing = op === 'personal_sign' || op === 'signMessage'
  const rpc = [...codes].filter((c) => /^-?\d{1,8}$/.test(c))
  const label = signing ? 'Ký liên kết ví' : 'MetaMask'
  const prefix = label + (rpc.length ? ' (' + rpc.join(' / ') + ')' : '') + ' — '
  if (codes.has('4001') || codes.has('ACTION_REJECTED')) return 'Đã hủy trên ví.'
  if (codes.has('-32002') || /already pending|already processing/i.test(msg))
    return prefix + 'Đang có yêu cầu chờ xử lý. Mở MetaMask và hoàn tất hoặc hủy yêu cầu trước.'
  if (/seedlessonboarding|failed to (encrypt|decrypt)|keyring|wallet is locked|wallet is not unlocked/i.test(msg))
    return prefix + 'Ví không truy cập được khóa ký. Mở khóa MetaMask và kiểm tra tài khoản đang chọn.'
  if (op === 'wallet_requestPermissions')
    return prefix + 'Mở MetaMask → Permissions, ngắt kết nối riêng trang Bidora đang mở rồi liên kết lại.'
  if (codes.has('4100') || /unauthori[sz]ed|not authorized|permission denied/i.test(msg))
    return prefix + (signing
      ? 'Vào Đấu giá của tôi → Chọn lại ví MetaMask, cấp quyền cho một ví demo rồi bấm Liên kết MetaMask.'
      : 'Bấm Chọn lại ví MetaMask, chỉ cấp quyền cho ví của tài khoản này rồi thử lại trên Bidora Hardhat.')
  if (['4900', '4901', '4902'].some((c) => codes.has(c)) || codes.has('NETWORK_ERROR'))
    return prefix + 'Kiểm tra mạng Hardhat 31337 và RPC http://127.0.0.1:8545 trong MetaMask.'
  if (codes.has('4200') || codes.has('-32601') || codes.has('UNSUPPORTED_OPERATION'))
    return prefix + 'Ví không hỗ trợ thao tác này. Kiểm tra tiện ích và tài khoản MetaMask đang kết nối.'
  if (codes.has('INSUFFICIENT_FUNDS') || /insufficient funds/i.test(msg))
    return prefix + 'Ví không đủ ETH thử nghiệm cho giao dịch và phí mạng.'
  if (isNonceError(error))
    return prefix + 'Số thứ tự giao dịch không khớp. Kiểm tra mạng và lịch sử giao dịch trước khi gửi lại.'
  if (signing)
    return prefix + 'Chưa nhận được chữ ký. Mở MetaMask, kiểm tra ví đang kết nối với Bidora rồi thử lại. Bước này không tốn ETH.'
  if (op || codes.has('UNKNOWN_ERROR') || /could not coalesce error/i.test(msg)) {
    if (codes.has('CALL_EXCEPTION') && error.reason) return 'Hợp đồng từ chối: ' + error.reason
    const name = /^[a-zA-Z_]{1,42}$/.test(op || '') ? ' (' + op + ')' : ''
    return prefix + 'Yêu cầu chưa hoàn tất' + name + '. Kiểm tra thông báo trong ví và trạng thái phiên trước khi thử lại.'
  }
  return error?.reason || error?.shortMessage || error?.message || 'Vui lòng thử lại.'
}
