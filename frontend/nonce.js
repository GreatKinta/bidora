export function conflict(message) {
  return Object.assign(new Error(message), { nonceConflict: true })
}

export function nonceWarning(network, wallet) {
  return 'Lệch nonce. Hardhat cần ' + network + ', MetaMask báo ' + wallet +
    '. Kiểm tra giao dịch đang chờ và mạng Bidora Hardhat rồi làm mới trang.'
}

// Some wallet versions return decimal counts. Never coerce missing data to zero.
export function parseNonce(value) {
  if (typeof value === 'string' && /^(0x[0-9a-f]+|[0-9]+)$/i.test(value)) value = Number(value)
  if (typeof value === 'bigint' && value >= 0n && value <= BigInt(Number.MAX_SAFE_INTEGER))
    return Number(value)
  return Number.isSafeInteger(value) && value >= 0 ? value : null
}

// Compare the wallet RPC with the server, including the block hash. A different
// local node can expose the same chain ID and even the same contract address.
export async function checkedNonce(mm, address, run, info, refresh) {
  if (info.run !== run || address.toLowerCase() !== info.address.toLowerCase())
    throw conflict('Phiên hoặc ví đã thay đổi. Hãy tải lại trang.')
  const request = (method, params = []) => mm.request({ method, params })
  const [accounts, chainId, block, pending] = await Promise.all([
    request('eth_accounts'),
    request('eth_chainId'),
    request('eth_getBlockByNumber', ['0x' + info.block.toString(16), false]),
    request('eth_getTransactionCount', [address, 'pending']),
  ])
  if (accounts[0]?.toLowerCase() !== address.toLowerCase())
    throw conflict('Ví đã thay đổi. Hãy chọn lại ví đã liên kết.')
  if (Number(chainId) !== 31337 || !block?.hash || block.hash !== info.hash)
    throw conflict('MetaMask và Bidora đang thấy hai mạng khác nhau. Kiểm tra RPC http://127.0.0.1:8545 rồi tải lại trang.')
  if (info.latest !== info.nonce)
    throw conflict('Số thứ tự giao dịch đang thay đổi. Kiểm tra lịch sử và chờ xác nhận trước khi thử lại.')
  if (!Number.isSafeInteger(info.nonce) || info.nonce < 0)
    throw conflict('Không đọc được nonce từ Hardhat. Hãy tải lại trang.')
  let count = parseNonce(pending)
  // A missing pending count is not evidence of a zero nonce. Cross-check the
  // pinned block against a fresh server reading before allowing the wallet prompt.
  if (count === null && refresh && (pending == null || pending === '0x' || pending === '')) {
    const pinned = await request('eth_getTransactionCount', [address, '0x' + info.block.toString(16)])
    const live = await refresh()
    const [current, network] = await Promise.all([request('eth_accounts'), request('eth_chainId')])
    if (live.run !== run || live.address.toLowerCase() !== address.toLowerCase() ||
        current[0]?.toLowerCase() !== address.toLowerCase() || Number(network) !== 31337 ||
        live.block !== info.block || live.hash !== info.hash ||
        live.nonce !== info.nonce || live.latest !== info.nonce)
      throw conflict('Ví hoặc khối Hardhat đã thay đổi. Kiểm tra lịch sử trước khi thử lại.')
    count = parseNonce(pinned)
  }
  if (count === null)
    throw conflict('Không đọc được nonce từ MetaMask. Kiểm tra RPC Hardhat và kết nối lại ví.')
  if (count !== info.nonce) throw conflict(nonceWarning(info.nonce, count))
  return info.nonce
}
