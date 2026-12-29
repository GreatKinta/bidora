const { Interface, solidityPackedKeccak256, toQuantity, toBeHex, ZeroAddress } = require('ethers')

// Hardhat demo only. Read the deployment's compiler layout, never accept storage
// keys or values from a client. The journal serializes this with all other calls.
module.exports = async function planClock(rpc, checks, tip, params) {
  const [address, lot, next, block] = params
  const artifact = typeof address === 'string' && checks.artifact(address)
  if (!artifact || !Number.isSafeInteger(lot) || lot <= 0 || block !== Number(tip.number))
    throw Error('Unknown deployment or stale demo block')
  const abi = new Interface(artifact.abi)
  const read = async (name) => {
    const data = abi.encodeFunctionData(name, [lot])
    const result = await rpc('eth_call', [{ to: address, data }, 'latest'])
    return abi.decodeFunctionResult(name, result)
  }
  const [l] = await read('lot')
  if (l.seller === ZeroAddress) throw Error('Unknown lot')
  const { storage, types } = artifact.storageLayout
  const [paused] = abi.hasFunction('paused') ? await read('paused') : [0n]
  const order = abi.hasFunction('orders') ? await read('orders') : null
  const now = Math.max(
    Number(tip.timestamp) + 1,
    Math.floor(Date.now() / 1000) + Number(await rpc('evm_increaseTime', [0])),
  )
  const changes = []
  async function change(mapping, field, old, value) {
    const entry = storage.find((e) => e.label === mapping)
    const mapped = types[entry.type].value
    const member = field ? types[mapped].members.find((m) => m.label === field) : null
    if (
      (field && !member) ||
      types[member?.type ?? mapped].label !== 'uint256' ||
      value <= 0n ||
      value >= old
    )
      throw Error('Invalid deadline layout or value')
    const base = solidityPackedKeccak256(['uint256', 'uint256'], [lot, entry.slot])
    const key = toQuantity(BigInt(base) + BigInt(member?.slot ?? 0))
    if (BigInt(await rpc('eth_getStorageAt', [address, key, 'latest'])) !== old)
      throw Error('Clock layout mismatch')
    changes.push([address, key, toBeHex(value, 32)])
  }
  let deadline
  const t = BigInt(now)
  if (paused) {
    deadline = paused + 172800n
    if (deadline > t) await change('paused', null, paused, t - 172800n)
  } else if (order?.stage > 0n && order.stage < 7n) {
    deadline = order.due
    if (deadline > t) await change('orders', 'due', deadline, t)
  } else if (l.state < 2n) {
    for (const field of ['bidEnd', 'revealEnd', 'payEnd']) {
      if (l[field] <= t) continue
      deadline ??= l[field]
      await change('lots', field, l[field], l[field] - deadline + t)
    }
  }
  if (!changes.length || Number(deadline) !== next) throw Error('Stale demo deadline')
  return { address, lot, next, now, changes }
}
