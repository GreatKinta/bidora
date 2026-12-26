import test from 'node:test'
import assert from 'node:assert/strict'
import { walletError } from '../frontend/wallet-errors.js'

test('shows both RPC codes and signing context without disclosing provider details', () => {
  const result = walletError({
    code: 'UNKNOWN_ERROR',
    shortMessage: 'could not coalesce error',
    payload: { method: 'personal_sign', params: ['secret'] },
    error: { code: -32603, data: { originalError: { code: -32002, message: 'secret' } } },
  })
  assert.match(result, /Ký liên kết ví.*-32603.*-32002.*chờ xử lý/)
  assert.doesNotMatch(result, /coalesce|secret/)
})

test('handles nested signature errors, including missing RPC codes', () => {
  const sign = (cause) => walletError({ payload: { method: 'personal_sign' }, cause })
  assert.match(sign({ code: 4001 }), /Đã hủy/)
  assert.match(sign({ code: '4100' }), /4100.*Chọn lại ví MetaMask.*cấp quyền/)
  assert.match(sign({ message: 'SeedlessOnboardingController - Failed to encrypt' }), /khóa ký/)
  assert.match(sign({ code: -32603 }), /-32603.*Chưa nhận được chữ ký/)
  assert.match(sign(null), /Ký liên kết ví/)
})

test('account picker preserves cancellation and offers manual reconnection if unavailable', () => {
  const pick = (code) => walletError({ payload: { method: 'wallet_requestPermissions' }, cause: { code } })
  assert.match(pick(4001), /Đã hủy/)
  assert.match(pick(-32002), /chờ xử lý/)
  assert.match(pick(4200), /Permissions.*ngắt kết nối riêng/)
})

test('transaction permission failures direct signed-in accounts to the account picker', () => {
  const err = { payload: { method: 'eth_sendTransaction' }, error: { code: 4100 } }
  assert.match(walletError(err), /4100.*Chọn lại ví MetaMask.*Bidora Hardhat/)
  assert.doesNotMatch(walletError(err), /Liên kết MetaMask/)
})

test('keeps application errors and separates transaction errors from signing', () => {
  assert.equal(walletError(new Error('Phiên đã đóng.')), 'Phiên đã đóng.')
  assert.match(walletError({ code: 'INSUFFICIENT_FUNDS' }), /không đủ ETH/)
  assert.match(walletError({ info: { error: { code: 4901 } } }), /4901.*31337/)
  const err = { code: 'UNKNOWN_ERROR', payload: { method: 'eth_sendTransaction' } }
  err.cause = err
  assert.match(walletError(err), /eth_sendTransaction/)
})
