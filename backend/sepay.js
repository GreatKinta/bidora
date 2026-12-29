import { webhookNow, timely } from './webhook-clock.js'
import express from 'express'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { ledger, networkRun, run } from './chain.js'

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

export async function createOrder(db, receipt, u, amount, credit) {
  const event = receipt.logs.find((l) => l.fragment?.name === 'Requested')
  const number = Number(event.args.number)
  try {
    await db.sepayOrder.create({
      data: {
        code: 'BID' + randomBytes(8).toString('hex').toUpperCase(),
        number,
        network: run,
        owner: u.wallet,
        ...sepay,
        amount,
        credit,
        expires: new Date(Date.now() + 15 * 60000),
      },
    })
  } catch (err) {
    // No QR was issued. Return the reserved simulation quota.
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
  const codes = e.content.toUpperCase().match(/BID[A-F0-9]{16}(?![A-F0-9])/g) || []
  const code = codes.length === 1 ? codes[0] : ''
  await db.$transaction(async (t) => {
    if (await t.sepayReceipt.findUnique({ where: { id } })) return
    let reason = 'Mã không khớp'
    if (code && (!e.code || e.code.toUpperCase() === code)) {
      const order = await t.sepayOrder.findUnique({ where: { code } })
      if (
        order &&
        order.network === run &&
        order.account === e.accountNumber &&
        order.bank.toLowerCase() === e.gateway.toLowerCase()
      ) {
        reason = 'Sai số tiền'
        if (order.amount === e.transferAmount) {
          const matched = await t.sepayOrder.updateMany({
            where: { code, state: 'WAITING', expires: { gt: new Date() } },
            data: { state: 'RECEIVED', payment: id },
          })
          reason = matched.count ? 'OK' : 'Quá hạn hoặc thanh toán lặp'
        }
      }
    }
    await t.sepayReceipt.create({ data: { id, code, amount: String(e.transferAmount), reason } })
  })
}

// Durable outbox. The contract accepts review only once, even after a crash
// between mining and the SQLite update. Expiration uses wall time, never demo time.
export function sepayRoutes({ app, db, auth }) {
  let busy = false
  async function settle() {
    if (busy) return
    busy = true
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
          if (r.owner.toLowerCase() !== o.owner || r.cashOut || Number(r.amount) !== o.credit)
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
    } finally {
      busy = false
    }
  }
  setInterval(settle, 5000).unref()
  void settle()
  app.get('/api/sepay', auth, async (req, res) => {
    const orders = await db.sepayOrder.findMany({
      where: { network: run, ...(req.user.admin ? {} : { owner: req.user.wallet }) },
      orderBy: { number: 'desc' },
    })
    const issues = req.user.admin
      ? await db.sepayReceipt.findMany({
          where: { reason: { not: 'OK' } },
          orderBy: { created: 'desc' },
        })
      : []
    res.set('Cache-Control', 'no-store').json({ orders, issues })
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
        e.transferType === 'in' &&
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
