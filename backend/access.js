import nodemailer from 'nodemailer'
import { randomInt, createHmac } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { chain, legacy, register, send, fund, run } from './chain.js'

const real = process.env.MAIL_MODE === 'smtp'
const port = Number(process.env.SMTP_PORT || 587)
const transport = nodemailer.createTransport(
  process.env.TEST_MAIL_DIR
    ? { jsonTransport: true }
    : real
      ? {
          host: process.env.SMTP_HOST,
          port,
          secure: port === 465,
          requireTLS: port !== 465,
          auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
          connectionTimeout: 8000,
        }
      : { host: 'mailpit', port: 1025, ignoreTLS: true, connectionTimeout: 5000 },
)
export async function mail(target, subject, text) {
  if (real && (!process.env.SMTP_HOST || !process.env.SMTP_FROM)) throw Error('SMTP config')
  const result = await transport.sendMail({
    from: real ? process.env.SMTP_FROM : 'Bidora <demo@bidora.local>',
    to: target,
    subject,
    text,
  })
  if (process.env.TEST_MAIL_DIR) {
    const { appendFileSync } = await import('node:fs')
    appendFileSync(process.env.TEST_MAIL_DIR + '/outbox', result.message + '\n', { mode: 0o600 })
  }
}
export const photo = z
  .string()
  .max(1800000)
  .regex(/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/)
const purpose = { verify: 'Xác minh email', reset: 'Khôi phục mật khẩu', change: 'Đổi mật khẩu' }
export function access({ db, key, fail, auth, admin, app, session, getMarket }) {
  const digest = (id, code) =>
    createHmac('sha256', key)
      .update(id + ':' + code)
      .digest('hex')
  async function issue(u, type) {
    const id = u.id + ':' + type
    const code = String(randomInt(1000000)).padStart(6, '0')
    const expires = new Date(Date.now() + 300000)
    const data = { digest: digest(id, code), expires, attempts: 0 }
    await db.$transaction(async (t) => {
      const prev = await t.code.findUnique({ where: { id } })
      if (prev && +prev.expires > Date.now() + 240000)
        fail('Vui lòng chờ 60 giây trước khi gửi lại mã.', 429)
      await t.code.upsert({ where: { id }, create: { id, ...data }, update: data })
    })
    try {
      await mail(
        u.email,
        purpose[type] + ' • Bidora',
        'Mã OTP của bạn là ' + code + '. Mã có hiệu lực 5 phút. Không chia sẻ mã.',
      )
    } catch {
      await db.code.deleteMany({ where: { id, digest: data.digest } })
      fail('Không thể gửi email. Kiểm tra Mailpit hoặc cấu hình SMTP rồi thử lại.', 503)
    }
  }
  async function consume(u, type, code, data) {
    const id = u.id + ':' + type
    const ok = await db.$transaction(async (t) => {
      const valid = { id, expires: { gt: new Date() }, attempts: { lt: 5 } }
      const r = await t.code.deleteMany({
        where: {
          ...valid,
          digest: digest(
            id,
            z
              .string()
              .regex(/^\d{6}$/)
              .parse(code),
          ),
        },
      })
      if (!r.count) {
        await t.code.updateMany({ where: valid, data: { attempts: { increment: 1 } } })
        return false
      }
      await t.user.update({ where: { id: u.id, session: u.session }, data })
      if (type !== 'verify')
        await t.code.deleteMany({ where: { id: { in: [u.id + ':change', u.id + ':reset'] } } })
      return true
    })
    if (!ok) fail('Mã OTP không hợp lệ, đã hết hạn hoặc đã dùng.')
  }
  app.post('/api/email', auth, async (req, res) => {
    const u = req.user
    if (u.emailOk) fail('Email đã xác minh.')
    if (req.body.code) await consume(u, 'verify', req.body.code, { emailOk: true })
    else await issue(u, 'verify')
    res.json({ ok: true })
  })
  app.post(
    '/api/password/:type',
    (req, res, next) => (req.params.type === 'change' ? auth(req, res, next) : next()),
    async (req, res) => {
      const type = z.enum(['reset', 'change']).parse(req.params.type)
      const email =
        type === 'change'
          ? req.user.email
          : z.string().trim().toLowerCase().email().parse(req.body.email)
      const u = await db.user.findUnique({ where: { email } })
      if (!u || u.blocked) {
        if (req.body.code) fail('Mã OTP không hợp lệ.')
        return res.json({ ok: true })
      }
      if (type === 'change' && !(await bcrypt.compare(String(req.body.current || ''), u.password)))
        fail('Mật khẩu hiện tại không đúng.')
      if (!req.body.code) {
        await issue(u, type)
        return res.json({ ok: true })
      }
      const next = z.string().min(8).max(72).parse(req.body.password)
      if (Buffer.byteLength(next) > 72 || (await bcrypt.compare(next, u.password)))
        fail('Chọn mật khẩu mới khác mật khẩu cũ, tối đa 72 byte.')
      await consume(u, type, req.body.code, {
        password: await bcrypt.hash(next, 10),
        session: { increment: 1 },
      })
      if (type === 'change') session(res, { ...u, session: u.session + 1 })
      else res.clearCookie('bidora')
      await mail(
        email,
        'Mật khẩu Bidora đã thay đổi',
        'Nếu không phải bạn, hãy liên hệ quản trị viên.',
      ).catch(() => console.warn('Password notification failed'))
      res.json({ ok: true })
    },
  )
  app.post('/api/identity', auth, async (req, res) => {
    const u = req.user
    if (
      u.admin ||
      !u.emailOk ||
      !u.wallet ||
      u.kyc === 'PENDING' ||
      (u.kyc === 'OK' && !u.recheck && !u.pendingWallet)
    )
      fail('Cần xác minh email, liên kết ví và có yêu cầu KYC hợp lệ.')
    const payload = z
      .object({
        fullName: z.string().trim().min(3).max(100),
        dob: z.string().date(),
        number: z.string().regex(/^\d{12}$/),
        photos: z.array(photo).length(3),
      })
      .parse(req.body)
    if (new Date(payload.dob) >= new Date()) fail('Ngày sinh không hợp lệ.')
    const document = digest('identity', payload.number)
    await db.$transaction(async (t) => {
      if (await t.identity.findFirst({ where: { userId: { not: u.id }, document } }))
        fail('CCCD đã được sử dụng.')
      const prior = await t.identity.findUnique({ where: { userId: u.id } })
      if (prior && prior.document !== document && (u.kyc === 'OK' || u.restoredAt > 0))
        fail('Xác minh lại bằng cùng số CCCD.')
      const data = { document, payload: JSON.stringify(payload) }
      await t.identity.upsert({
        where: { userId: u.id },
        create: { userId: u.id, ...data },
        update: data,
      })
      await t.user.update({ where: { id: u.id }, data: { kyc: 'PENDING', kycNote: '' } })
    })
    await register({ ...u, kyc: 'PENDING' })
    res.json({ ok: true })
  })
  app.get('/api/identity/:id', auth, async (req, res) => {
    const userId = Number(req.params.id)
    if (!req.user.admin && userId !== req.user.id) fail('Không có quyền xem hồ sơ.', 403)
    const row = await db.identity.findUnique({ where: { userId } })
    res.set('Cache-Control', 'no-store').json(row ? JSON.parse(row.payload) : null)
  })
  app.post('/api/kyc', auth, admin, async (req, res) => {
    const { id, approve, note } = z
      .object({
        id: z.number().int(),
        approve: z.boolean(),
        note: z.string().trim().max(500).default(''),
      })
      .parse(req.body)
    const u = await db.user.findUnique({ where: { id } })
    if (!u || u.admin || u.kyc !== 'PENDING' || (!approve && note.length < 3))
      fail('Hồ sơ đã xử lý hoặc thiếu lý do từ chối.')
    const m = await getMarket(true)
    const swap = approve && u.pendingWallet
    let returning = false
    if (swap) {
      const outstanding = m.lots.some(
        (l) =>
          m.events.some(
            (e) => +e.id === l.lot && e.type === 'Revealed' && e.wallet.toLowerCase() === u.wallet,
          ) &&
          l.winner?.toLowerCase() !== u.wallet &&
          !m.events.some(
            (e) => +e.id === l.lot && e.type === 'Refunded' && e.wallet.toLowerCase() === u.wallet,
          ),
      )
      if (outstanding && !u.lost) fail('Hãy nhận các khoản hoàn cọc từ phiên cũ trước khi đổi ví.')
      const open = m.lots.some(
        (l) =>
          (l.state < 2 || (l.stage > 0 && l.stage !== 7)) &&
          (l.seller.wallet === u.wallet ||
            m.events.some(
              (e) =>
                +e.id === l.lot && e.type === 'Committed' && e.wallet.toLowerCase() === u.wallet,
            )),
      )
      if (
        open ||
        (await db.listing.count({ where: { sellerId: id, status: { in: ['PENDING', 'RELIST'] } } }))
      )
        fail('Cần hoàn tất các phiên, hồ sơ và đơn cũ trước khi đổi ví.')
      if (
        !u.lost &&
        ((await chain.balance(u.wallet)) > 0n || (legacy && (await legacy.balance(u.wallet)) > 0n))
      )
        fail('Hãy rút hết số dư trước khi đổi ví.')
      if (
        (await db.user.findFirst({ where: { wallet: swap } })) ||
        (await db.oldWallet.findFirst({ where: { address: swap, userId: { not: id } } }))
      )
        fail('Ví đã được sử dụng.')
      await send('permissions', u.wallet, false, 0, 0)
    }
    const updated = await db.$transaction(async (t) => {
      if (swap) {
        const prior = await t.oldWallet.findUnique({ where: { address: swap } })
        if (prior && prior.userId !== id) fail('Ví thuộc tài khoản khác.')
        returning = !!prior
        if (prior) await t.oldWallet.delete({ where: { address: swap } })
        await t.oldWallet.create({ data: { address: u.wallet, userId: id } })
        await t.walletChange.create({ data: { userId: id, previous: u.wallet, next: swap } })
      }
      return t.user.update({
        where: { id, kyc: 'PENDING', wallet: u.wallet, pendingWallet: u.pendingWallet },
        data: {
          kyc: approve ? 'OK' : 'REJECTED',
          kycNote: note,
          ...(approve ? { recheck: false, restoredAt: m.clock } : {}),
          ...(swap ? { wallet: swap } : {}),
          pendingWallet: null,
          lost: false,
          nonce: null,
        },
      })
    })
    if (swap && !returning) await fund(swap)
    await register(updated)
    await mail(
      u.email,
      'Kết quả xác minh Bidora',
      approve ? 'Hồ sơ đã được duyệt.' : 'Hồ sơ cần bổ sung. ' + note,
    ).catch(() => {})
    res.json({ ok: true })
  })
  return issue
}
