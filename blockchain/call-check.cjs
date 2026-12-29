const { Interface, keccak256 } = require('ethers')
const { createHash } = require('node:crypto')

// Limit this optimization to exact Bidora deployments with no fallback or receive.
// Never inspect or rewrite signed transactions, overrides, or other contracts.
module.exports = function callCheck(rpc) {
  const contracts = new Map()
  const pending = new Map()
  // Only the original local V2 runtime with the three standard demo roles.
  const original = '0xcbead64ed13f17cb167fb726a7c456bce75bc14c6a1fea376434c8981524664d'
  const versions = [
    require('../.local/contractVND.json'),
    require('../.local/contract.json'),
    require('../.local/contractV1.json'),
  ].filter((a) => !a.abi.some((f) => ['fallback', 'receive'].includes(f.type)))
  const rejected = new Map()
  const counts = { unknown: 0, stack: 0, reverted: 0, repeated: 0 }
  let tip
  function diagnostic(kind, selector) {
    counts[kind]++
    const n = counts[kind]
    if (n === 1 || n % 50 === 0) console.warn('Bidora eth_call', kind, selector, 'count', n)
  }
  async function observe(hash) {
    if (!hash) return
    const tx = await rpc('eth_getTransactionByHash', [hash])
    if (tx?.to || !tx?.input) return
    let version = versions.find((a) => tx.input.startsWith(a.bytecode))
    const receipt = await rpc('eth_getTransactionReceipt', [hash])
    if (receipt?.status !== '0x1' || !receipt.contractAddress) return
    const address = receipt.contractAddress.toLowerCase()
    if (!version) {
      if (
        tx.input.length <= 194 ||
        keccak256(tx.input.slice(0, -192)) !==
          '0xebffc01b85e6ede88b726a1376bcee46dead7e722863f291468d5e8bc71d63c7'
      )
        return
      const code = await rpc('eth_getCode', [address, 'latest'])
      if (keccak256(code) !== original) return
      version = versions[1]
      pending.set(address, version.bytecode + tx.input.slice(-192))
    }
    const selectors = new Set()
    new Interface(version.abi).forEachFunction((f) => selectors.add(f.selector))
    contracts.set(receipt.contractAddress.toLowerCase(), { selectors, version })
  }
  async function call(params, head) {
    const [input, tag = 'latest'] = params
    if (!input || params.length > 2 || tag !== 'latest') return rpc('eth_call', params)
    if (tip !== head) {
      tip = head
      rejected.clear()
    }
    const data = input.data ?? input.input ?? '0x'
    const selector =
      typeof data === 'string' && /^0x[0-9a-f]{8}/i.test(data)
        ? data.slice(0, 10).toLowerCase()
        : 'empty'
    const known = typeof input.to === 'string' && contracts.get(input.to.toLowerCase())
    if (known && !known.selectors.has(selector) && !(input.data && input.input)) {
      diagnostic('unknown', selector)
      throw Object.assign(Error('Bidora: unsupported contract selector ' + selector), {
        code: 3,
        data: '0x',
      })
    }
    // Repeated identical simulation of failing init code within the same block.
    // Return the original RPC failure. Do not cache successful calls or state changes.
    const key =
      !input.to && typeof data === 'string' && data.length > 2
        ? createHash('sha256').update(JSON.stringify(params)).digest('hex')
        : null
    if (key && rejected.has(key)) {
      diagnostic('repeated', 'init')
      throw rejected.get(key)
    }
    try {
      return await rpc('eth_call', params)
    } catch (err) {
      const stack = /stackoverflow|stack overflow/i.test(err.message)
      diagnostic(stack ? 'stack' : 'reverted', input.to ? selector : 'init')
      if (stack && key && rejected.size < 16) rejected.set(key, err)
      throw err
    }
  }
  return {
    call,
    pending,
    async observe(hash) {
      try {
        await observe(hash)
      } catch {
        console.warn('Bidora: selector diagnostics unavailable for this block')
      }
    },
    artifact(address) {
      return contracts.get(address)?.version
    },
    counts,
    clear() {
      rejected.clear()
    },
  }
}
