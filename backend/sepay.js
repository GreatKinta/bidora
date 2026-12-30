import { webhookNow, timely } from './webhook-clock.js'
import { checkPin } from './bank.js'
import express from 'express'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { ledger, networkRun, run } from './chain.js'

export const SEPAY_BANKS = [
  'MBBank',
  'Vietcombank',
  'Techcombank',
  'VietinBank',
  'BIDV',
  'ACB',
  'VPBank',
  'TPBank',
  'Sacombank',
  'Agribank',
  'VIB',
  'MSB',
  'HDBank',
  'OCB',
  'SHB',
]

const env = process.env
const live = z.enum(['true', 'false']).parse(env.SEPAY_ENABLED || 'false') === 'true'
export const sepay = live
  ? z
      .object({
        bank: z
          .string()
          .trim()
          .regex(/^[a-zA-Z0-9]{2,40}$/),
        account: z
          .string()
          .trim()
          .regex(/^[0-9A-Za-z]{4,34}$/),
        holder: z.string().trim().min(2).max(100),
      })
      .parse({ bank: env.SEPAY_BANK, account: env.SEPAY_ACCOUNT, holder: env.SEPAY_HOLDER })
  : null
if (live && (!env.SEPAY_SECRET || env.SEPAY_SECRET.trim().length < 32))
  throw Error('Missing SEPAY_SECRET (32+ characters)')

let orderQueue = Promise.resolve()
export function withSepayLock(fn) {
  const next = orderQueue.then(fn)
  orderQueue = next.catch(() => {})
  return next
}

export async function sepaySummary(db) {
  const rows = await db.sepayOrder.findMany({
    where: {
      network: run,
      state: { in: ['WAITING', 'RECEIVED', 'CREDITED'] },
    },
    select: { cashOut: true, amount: true, state: true },
  })
  let totalIn = 0
  let totalOut = 0
  for (const r of rows) {
    if (!r.cashOut && (r.state === 'RECEIVED' || r.state === 'CREDITED')) totalIn += r.amount
    if (r.cashOut) totalOut += r.amount
  }
  return { totalIn, totalOut, reserve: Math.max(0, totalIn - totalOut) }
}

export async function createOrder(db, receipt, u, amount, credit, payout = null) {
  const event = receipt.logs.find((l) => l.fragment?.name === 'Requested')
  const number = Number(event.args.number)
  const cashOut = !!payout
  const target = cashOut ? payout : sepay
  const ttlMs = cashOut ? 24 * 60 * 60000 : 15 * 60000
  try {
    await db.sepayOrder.create({
      data: {
        code: (cashOut ? 'OUT' : 'BID') + randomBytes(8).toString('hex').toUpperCase(),
        number,
        network: run,
        cashOut,
        owner: u.wallet,
        bank: target.bank,
        account: target.account,
        holder: target.holder,
        amount,
        credit,
        expires: new Date(Date.now() + ttlMs),
      },
    })
  } catch (err) {
    // No QR/payout order was issued. Return the reserved balance or quota.
    await (await ledger.review(number, false)).wait()
    throw err
  }
}

const eventSchema = z.object({
  id: z.number().int().positive().safe(),
  gateway: z.string(),
  accountNumber: z.string(),
  transferType: z.enum(['in', 'out']),
  transferAmount: z.number().int().positive().safe(),
  content: z.string(),
  code: z.string().nullish(),
})
function signed(req) {
  const timestamp = req.get('X-SePay-Timestamp') || ''
  const signature = req.get('X-SePay-Signature') || ''
  if (
    !/^\d{10}$/.test(timestamp) ||
    !/^sha256=[a-f0-9]{64}$/.test(signature) ||
    !Buffer.isBuffer(req.body)
  )
    return false
  const mac = createHmac('sha256', env.SEPAY_SECRET)
    .update(timestamp + '.')
    .update(req.body)
    .digest()
  return timingSafeEqual(mac, Buffer.from(signature.slice(7), 'hex'))
}
async function record(db, e) {
  const id = String(e.id)
  const isOut = e.transferType === 'out'
  const pattern = isOut ? /OUT[A-F0-9]{16}(?![A-F0-9])/g : /BID[A-F0-9]{16}(?![A-F0-9])/g
  const codes = e.content.toUpperCase().match(pattern) || []
  const code = codes.length === 1 ? codes[0] : ''
  // Ignore unrelated personal outgoing transfers from the Admin bank account.
  if (isOut && !code) return
  await db.$transaction(async (t) => {
    if (await t.sepayReceipt.findUnique({ where: { id } })) return
    let reason = 'Mã không khớp'
    if (code && (!e.code || e.code.toUpperCase() === code)) {
      const order = await t.sepayOrder.findUnique({ where: { code } })
      const accountMatch = isOut
        ? order?.cashOut === true
        : order?.cashOut === false &&
          order.account === e.accountNumber &&
          order.bank.toLowerCase() === e.gateway.toLowerCase()
      if (order && order.network === run && accountMatch) {
        reason = 'Sai số tiền'
        if (order.amount === e.transferAmount) {
          if (isOut && ['RECEIVED', 'CREDITED'].includes(order.state) && !order.payment) {
            await t.sepayOrder.update({ where: { code }, data: { payment: id } })
            reason = 'OK'
          } else {
            const matched = await t.sepayOrder.updateMany({
              where: {
                code,
                state: 'WAITING',
                ...(isOut ? {} : { expires: { gt: new Date() } }),
              },
              data: { state: 'RECEIVED', payment: id },
            })
            reason = matched.count ? 'OK' : 'Quá hạn hoặc thanh toán lặp'
          }
        }
      }
    }
    await t.sepayReceipt.create({ data: { id, code, amount: String(e.transferAmount), reason } })
  })
}

// Durable outbox. The contract accepts review only once, even after a crash
// between mining and the SQLite update. Expiration uses wall time, never demo time.
export function sepayRoutes({ app, db, auth, admin, fail }) {
  let busy = null
  async function settle() {
    if (busy) return busy
    busy = (async () => {
      try {
        await db.sepayOrder.updateMany({
          where: { network: run, state: 'WAITING', expires: { lte: new Date() } },
          data: { state: 'EXPIRING' },
        })
        const orders = await db.sepayOrder.findMany({
          where: { network: run, state: { in: ['RECEIVED', 'EXPIRING'] } },
        })
        for (const o of orders) {
          try {
            if ((await networkRun()) !== run) return
            const r = await ledger.requests(o.number)
            if (
              r.owner.toLowerCase() !== o.owner ||
              Boolean(r.cashOut) !== Boolean(o.cashOut) ||
              Number(r.amount) !== o.credit
            )
              throw Error()
            const approve = o.state === 'RECEIVED'
            if (r.status === 1n) await (await ledger.review(o.number, approve)).wait()
            else if (r.status !== (approve ? 2n : 3n)) throw Error()
            await db.sepayOrder.update({
              where: { code: o.code },
              data: { state: approve ? 'CREDITED' : 'EXPIRED' },
            })
          } catch {
            console.warn('SePay settlement needs retry', o.number)
          }
        }
      } catch {
        console.warn('SePay queue unavailable')
      }
    })().finally(() => {
      busy = null
    })
    return busy
  }
  setInterval(settle, 5000).unref()
  void settle()
  app.get('/api/sepay', auth, async (req, res) => {
    const now = Date.now()
    const [orders, summary, issues] = await Promise.all([
      db.sepayOrder.findMany({
        where: { network: run, ...(req.user.admin ? {} : { owner: req.user.wallet }) },
        orderBy: { number: 'desc' },
      }),
      sepaySummary(db),
      req.user.admin
        ? db.sepayReceipt.findMany({
            where: { reason: { not: 'OK' } },
            orderBy: { created: 'desc' },
          })
        : [],
    ])
    res.set('Cache-Control', 'no-store').json({
      serverNow: now,
      banks: SEPAY_BANKS,
      ...summary,
      orders: orders.map((o) => {
        const remainingMs = Math.max(0, new Date(o.expires).getTime() - now)
        return {
          ...o,
          remainingMs,
          waiting: o.state === 'WAITING' && remainingMs > 0,
        }
      }),
      issues,
    })
  })
  app.post('/api/sepay/cancel', auth, async (req, res) => {
    const code = z
      .string()
      .regex(/^(BID|OUT)[A-F0-9]{16}$/)
      .parse(req.body.code)
    const changed = await db.sepayOrder.updateMany({
      where: { code, network: run, owner: req.user.wallet, state: 'WAITING' },
      data: { state: 'EXPIRING' },
    })
    if (!changed.count)
      return res.status(400).json({ error: 'Yêu cầu không còn ở trạng thái chờ xử lý.' })
    if (busy) await busy
    await settle()
    res.json({ ok: true })
  })
  app.post('/api/sepay/payout', auth, admin, async (req, res) => {
    const { code, approved, pin } = z
      .object({
        code: z.string().regex(/^OUT[A-F0-9]{16}$/),
        approved: z.boolean(),
        pin: z.string(),
        run: z.string(),
      })
      .parse(req.body)
    if (req.body.run !== run || (await networkRun()) !== run)
      fail('Mạng đã thay đổi. Tải lại trang.')
    await checkPin(db, req.user, pin, fail)
    const changed = await db.sepayOrder.updateMany({
      where: { code, network: run, cashOut: true, state: 'WAITING' },
      data: { state: approved ? 'RECEIVED' : 'EXPIRING' },
    })
    if (!changed.count) fail('Yêu cầu rút không còn ở trạng thái chờ chuyển khoản.')
    if (busy) await busy
    await settle()
    res.json({ ok: true })
  })
  // Deliberately separate from the UI and authenticated APIs.
  const hook = express()
  hook.disable('x-powered-by')
  hook.get('/health', (_, res) => res.json({ enabled: live }))
  hook.post(
    '/webhooks/sepay',
    express.raw({ type: 'application/json', limit: '32kb', inflate: false }),
    async (req, res) => {
      if (!live) return res.sendStatus(503)
      if (!signed(req)) return res.sendStatus(401)
      let now
      try {
        now = await webhookNow()
      } catch {
        console.warn('SePay: unable to confirm UTC, retry requested')
        return res.sendStatus(503)
      }
      if (!timely(req.get('X-SePay-Timestamp'), now)) return res.sendStatus(401)
      let e
      try {
        e = eventSchema.parse(JSON.parse(req.body.toString('utf8')))
      } catch {
        return res.sendStatus(400)
      }
      if (
        (e.transferType === 'in' || e.transferType === 'out') &&
        e.accountNumber === sepay.account &&
        e.gateway.toLowerCase() === sepay.bank.toLowerCase()
      ) {
        await record(db, e)
        void settle()
      }
      res.json({ success: true })
    },
  )
  hook.use((err, req, res, next) => res.sendStatus(err.status || 503))
  hook.listen(3081, '0.0.0.0')
}
