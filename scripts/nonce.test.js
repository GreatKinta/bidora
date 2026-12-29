import test from 'node:test'
import assert from 'node:assert/strict'
import { checkedNonce } from '../frontend/nonce.js'
import { isNonceError, walletError } from '../frontend/wallet-errors.js'

const state = { run: 'demo', address: '0xabc', nonce: 10, latest: 10, block: 15, hash: '0x1234' }
function check(changes = {}, overrides = {}) {
  const replies = {
    eth_accounts: ['0xABC'],
    eth_chainId: '0x7a69',
    eth_getBlockByNumber: { hash: state.hash },
    eth_getTransactionCount: '0xa',
    ...changes,
  }
  return checkedNonce({ request: async ({ method }) => replies[method] }, '0xABC', 'demo', {
    ...state, ...overrides,
  })
}
test('accepts current nonce including zero and detects changes in both directions', async () => {
  assert.equal(await check(), 10)
  assert.equal(await check({ eth_getTransactionCount: '0x0' }, { latest: 0, nonce: 0 }), 0)
  await assert.rejects(check({ eth_getTransactionCount: '0xb' }), /Hardhat cần 10, MetaMask báo 11/)
  await assert.rejects(check({ eth_getTransactionCount: '0x9' }), /MetaMask báo 9/)
  await assert.rejects(check({ eth_getTransactionCount: null }), /Không đọc được/)
})
test('supports numeric and decimal counts without treating malformed values as zero', async () => {
  for (const value of [0, 0n, '0', '0x00', '0X0'])
    assert.equal(await check({ eth_getTransactionCount: value }, { latest: 0, nonce: 0 }), 0)
  for (const value of [10, 10n, '10', '0x0a'])
    assert.equal(await check({ eth_getTransactionCount: value }), 10)
  for (const value of [false, [], '', ' ', '0x', '1e1', '-1', 0.2, '9007199254740992'])
    await assert.rejects(check({ eth_getTransactionCount: value }, { latest: 0, nonce: 0 }), /Không đọc được/)
})
test('missing pending count requires a matching pinned count and unchanged Hardhat state', async () => {
  const zero = { ...state, latest: 0, nonce: 0 }
  function probe(pinned, updates = {}, pending = '0x') {
    const mm = { request: async ({ method, params }) => ({
      eth_chainId: '0x7a69', eth_accounts: [state.address],
      eth_getBlockByNumber: { hash: state.hash },
      eth_getTransactionCount: params[1] === '0xf' ? pinned : pending,
    })[method] }
    return checkedNonce(mm, state.address, 'demo', zero, async () => ({ ...zero, ...updates }))
  }
  assert.equal(await probe('0x0'), 0)
  assert.equal(await probe(0, {}, null), 0)
  await assert.rejects(probe(null), /Không đọc được/)
  await assert.rejects(probe(1), /MetaMask báo 1/)
  await assert.rejects(probe(0, {}, '0x1'), /MetaMask báo 1/)
  for (const change of [{nonce:1}, {latest:1}, {hash:'other'}, {run:'other'}, {address:'other'}, {block:16}])
    await assert.rejects(probe(0,change), /đã thay đổi/)
})
test('does not sign on wrong network, different local chain, wallet switch or pending tx', async () => {
  await assert.rejects(check({ eth_chainId: '0x1' }), /hai mạng/)
  await assert.rejects(check({ eth_getBlockByNumber: null }), /hai mạng/)
  await assert.rejects(check({ eth_getBlockByNumber: { hash: '0xdead' } }), /hai mạng/)
  await assert.rejects(check({ eth_accounts: ['0xdef'] }), /Ví đã thay đổi/)
  await assert.rejects(check({}, { latest: 9 }), /chờ xác nhận/)
  await assert.rejects(check({}, { run: 'old' }), /tải lại/)
})
test('diagnoses nested Hardhat errors and never exposes a transaction payload', () => {
  const err = { code: -32603, data: { originalError: { message: 'Nonce too high. Expected nonce to be 10 but got 11. secret' } } }
  assert.equal(isNonceError(err), true)
  assert.doesNotMatch(walletError(err), /secret/)
  assert.equal(isNonceError({ code: 4001, message: 'rejected' }), false)
})
