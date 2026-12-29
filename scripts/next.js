import { chain, rpc, chainTime, legacy, offset } from '../backend/chain.js'
const id = Number(process.argv[2])
if (!Number.isInteger(id) || id < 1) throw Error('npm run next -- 1')
const old = id <= offset
const l = await (old ? legacy : chain).lot(id)
const paused = old ? 0n : await chain.paused(id)
const order = old ? null : await chain.orders(id)
const now = await chainTime(await rpc.getBlock('latest'))
const deadlines = paused
  ? [paused + 172800n]
  : order?.stage
    ? [order.due]
    : l.state < 2n
      ? [l.bidEnd, l.revealEnd, l.payEnd]
      : []
const next = deadlines.find((t) => t > now)
if (!next) throw Error('Không còn mốc thời gian tự động')
await rpc.send('evm_setNextBlockTimestamp', [Number(next)])
await rpc.send('evm_mine', [])
console.log('Đã chuyển mốc thời gian cho toàn mạng', String(next))
