import nodemailer from 'nodemailer'
import { randomInt, createHmac } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { register } from './chain.js'

const real = process.env.MAIL_MODE === 'smtp'
const mailpitUrl = process.env.MAILPIT_URL || 'http://mailpit:8025'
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
async function readMailbox(email, { subjectPrefix = '', limit = 15 } = {}) {
  const target = email.trim().toLowerCase()
  if (process.env.TEST_MAIL_DIR) {
    const file = process.env.TEST_MAIL_DIR + '/outbox'
    if (!existsSync(file)) return []
    const lines = readFileSync(file, 'utf8').trim().split('\n').filter(Boolean)
    return lines
      .map((line, i) => ({ i, m: JSON.parse(line) }))
      .filter(
        ({ m }) =>
          m.to?.some((r) => (r.address || '').toLowerCase() === target) &&
          (!subjectPrefix || (m.subject || '').startsWith(subjectPrefix)),
      )
      .reverse()
      .slice(0, limit)
      .map(({ i, m }) => ({
        id: 'test-' + i,
        subject: m.subject || '',
        date: m.date || new Date().toISOString(),
        text: (m.text || '').trim(),
      }))
  }
  const query = 'to:"' + target.replace(/"/g, '') + '"'
  const res = await fetch(
    mailpitUrl +
      '/api/v1/search?query=' +
      encodeURIComponent(query) +
      '&limit=' +
      Math.max(limit * 2, 25),
    { signal: AbortSignal.timeout(4000) },
  )
  if (!res.ok) throw Error('Mailpit unavailable')
  const data = await res.json()
  const matched = (data.messages || [])
    .filter(
      (m) =>
        m.To?.some((r) => (r.Address || '').toLowerCase() === target) &&
        (!subjectPrefix || (m.Subject || '').startsWith(subjectPrefix)),
    )
    .slice(0, limit)
  return Promise.all(
    matched.map(async (m) => {
      let text = m.Snippet || ''
      try {
        const detail = await fetch(mailpitUrl + '/api/v1/message/' + encodeURIComponent(m.ID), {
          signal: AbortSignal.timeout(4000),
        })
        if (detail.ok) {
          const full = await detail.json()
          if (full.Text) text = full.Text
        }
      } catch {}
      return {
        id: m.ID,
        subject: m.Subject || '',
        date: m.Created || m.Date || '',
        text: text.trim(),
      }
    }),
  )
}
export const photo = z
  .string()
  .max(1800000)
  .regex(/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/)
const purpose = { verify: 'Xác minh email', reset: 'Khôi phục mật khẩu', change: 'Đổi mật khẩu' }
export function access({ db, key, fail, auth, admin, app, session, clearSession, getMarket }) {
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
  app.get('/api/mailbox', auth, async (req, res) => {
    if (real) return res.sendStatus(404)
    try {
      const messages = await readMailbox(req.user.email, { limit: 15 })
      res.set('Cache-Control', 'no-store').json({ email: req.user.email, messages })
    } catch {
      fail('Hộp thư tạm thời không khả dụng.', 503)
    }
  })
  app.post('/api/mailbox/reset', async (req, res) => {
    if (real) return res.sendStatus(404)
    const email = z.string().trim().toLowerCase().email().max(160).parse(req.body.email)
    const u = await db.user.findUnique({
      where: { email },
      select: { id: true, admin: true, blocked: true },
    })
    if (!u || u.blocked || u.admin)
      return res
        .set('Cache-Control', 'no-store')
        .json({ email, messages: [], restricted: !!u?.admin })
    try {
      const messages = await readMailbox(email, { subjectPrefix: 'Khôi phục mật khẩu', limit: 3 })
      res.set('Cache-Control', 'no-store').json({ email, messages })
    } catch {
      fail('Hộp thư tạm thời không khả dụng.', 503)
    }
  })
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
      else clearSession(res)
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
    if (u.admin || !u.emailOk || !u.wallet || u.kyc === 'PENDING' || (u.kyc === 'OK' && !u.recheck))
      fail('Cần xác minh email và có yêu cầu KYC hợp lệ.')
    const payload = z
      .object({
        number: z
          .string()
          .trim()
          .regex(/^\d{12}$/),
      })
      .strict()
      .parse(req.body)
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
    res
      .set('Cache-Control', 'no-store')
      .json(row ? { number: JSON.parse(row.payload).number } : null)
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
    const updated = await db.user.update({
      where: { id, kyc: 'PENDING' },
      data: {
        kyc: approve ? 'OK' : 'REJECTED',
        kycNote: note,
        ...(approve ? { recheck: false, restoredAt: m.clock } : {}),
        nonce: null,
        expires: null,
      },
    })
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
