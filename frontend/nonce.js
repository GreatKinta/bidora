export function conflict(message) {
  return Object.assign(new Error(message), { nonceConflict: true })
}

export function nonceWarning(network, wallet) {
  return 'Lệch nonce. Hardhat cần ' + network + ', MetaMask báo ' + wallet +
    '. Kiểm tra giao dịch đang chờ và mạng Bidora Hardhat rồi làm mới trang.'
}

// Compare the wallet RPC with the server, including the block hash. A different
// local node can expose the same chain ID and even the same contract address.
export async function checkedNonce(mm, address, run, info) {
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
  if (!Number.isSafeInteger(info.nonce) || info.nonce < 0 || !/^0x[0-9a-f]+$/i.test(pending))
    throw conflict('Không đọc được nonce. Kiểm tra mạng Hardhat và mở lại ví.')
  if (Number(pending) !== info.nonce) throw conflict(nonceWarning(info.nonce, Number(pending)))
  return info.nonce
}
