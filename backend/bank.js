import { sepay, createOrder, SEPAY_BANKS, sepaySummary, withSepayLock } from './sepay.js'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import { ledger, rpc, addresses, run, networkRun } from './chain.js'
import { demo } from './demo-key.js'

const pinCode = z.string().regex(/^\d{6}$/)
const locks = new Set()
export async function checkPin(db, u, pin, fail) {
  pinCode.parse(pin)
  if (locks.has(u.id)) fail('Đang xác nhận PIN.', 429)
  locks.add(u.id)
  try {
    const where = { id: u.id }
    const row = await db.user.findUniqueOrThrow({ where })
    if (!row.pinHash) fail('Vào Quản lý ví để tạo PIN giao dịch trước.')
    if (row.pinUntil > new Date()) fail('PIN đang bị khóa. Thử lại sau 5 phút.', 429)
    const ok = await bcrypt.compare(pin, row.pinHash)
    const fails = ok ? 0 : row.pinFails + 1
    if (fails || row.pinFails || row.pinUntil)
      await db.user.update({
        where,
        data: { pinFails: fails % 5, pinUntil: fails >= 5 ? new Date(Date.now() + 300000) : null },
      })
    if (!ok)
      fail(fails >= 5 ? 'Sai PIN 5 lần. Khóa PIN trong 5 phút.' : 'PIN giao dịch chưa đúng.', 403)
  } finally {
    locks.delete(u.id)
  }
}
export async function bankInfo(db, u) {
  const [row, bank, pending] = await Promise.all([
    db.user.findUnique({ where: { id: u.id }, select: { pinHash: true } }),
    ledger.bank(u.wallet),
    ledger.pending(u.wallet),
  ])
  return {
    sepay: !!sepay,
    hasPin: !!row.pinHash,
    available: String(bank),
    pending: Number(pending),
  }
}
export function bankRoutes({ app, auth, admin, fail, db }) {
  app.post('/api/pin', auth, async (req, res) => {
    const { pin, password } = z
      .object({ pin: pinCode, password: z.string().min(8).max(72) })
      .parse(req.body)
    const where = { id: req.user.id }
    const row = await db.user.findUniqueOrThrow({ where })
    if (!req.user.emailOk || !(await bcrypt.compare(password, row.password)))
      fail('Cần email đã xác minh và mật khẩu hiện tại.', 403)
    const result = await db.user.updateMany({
      where: { ...where, pinHash: null },
      data: { pinHash: await bcrypt.hash(pin, 10) },
    })
    if (!result.count) fail('PIN đã được thiết lập.', 409)
    res.json({ ok: true })
  })
  app.get('/api/bank', auth, async (req, res) => {
    const logs = await ledger.queryFilter(
      ledger.filters.Requested(null, req.user.admin ? null : req.user.wallet),
    )
    const rows = await Promise.all(
      logs.reverse().map(async (e) => {
        const n = Number(e.args.number)
        const r = await ledger.requests(n)
        return {
          number: n,
          owner: r.owner,
          amount: String(r.amount),
          cashOut: r.cashOut,
          status: Number(r.status),
          hash: e.transactionHash,
        }
      }),
    )
    res.json(rows)
  })
  async function confirm(req) {
    if (req.body.run !== run || (await networkRun()) !== run)
      fail('Mạng đã thay đổi. Tải lại trang.')
    await checkPin(db, req.user, req.body.pin, fail)
  }
  app.post('/api/bank', auth, async (req, res) => {
    const u = req.user
    if (u.admin || !u.emailOk || u.kyc !== 'OK')
      fail('Cần hoàn tất xác minh trước khi nạp hoặc rút.', 403)
    const { amount, cashOut, nonce } = z
      .object({
        amount: z.string().regex(/^[1-9]\d{0,14}$/),
        cashOut: z.boolean(),
        nonce: z.number().int().nonnegative(),
      })
      .parse(req.body)
    if (sepay && req.body.mode !== 'sepay')
      fail('Chế độ SePay đang bật. Hãy thao tác qua mục SePay.')
    if (!sepay && req.body.mode) fail('SePay chưa được bật.')
    let payout = null
    if (sepay) {
      if (!cashOut && (+amount < 10000 || +amount > 100000))
        fail('Mỗi lần nạp từ 10.000 đến 100.000 đồng.')
      if (cashOut && (+amount < 1000 || +amount > 2000000))
        fail('Số tiền rút tối thiểu là 1.000.000 ₫ số dư Bidora (1.000 ₫ thật).')
      if (cashOut) {
        payout = z
          .object({
            bank: z.enum(SEPAY_BANKS),
            account: z
              .string()
              .trim()
              .regex(/^[0-9A-Za-z]{4,25}$/),
            holder: z.string().trim().min(2).max(80),
          })
          .parse({
            bank: req.body.bank,
            account: req.body.account,
            holder: typeof req.body.holder === 'string' ? req.body.holder.trim().toUpperCase() : '',
          })
      }
    }
    const credit = sepay ? BigInt(amount) * 1000n : BigInt(amount)
    await confirm(req)
    const execute = async () => {
      if (await ledger.pending(u.wallet)) fail('Hãy chờ xử lý xong yêu cầu hiện tại.')
      if (credit > (await (cashOut ? ledger.available(u.wallet) : ledger.bank(u.wallet))))
        fail(
          sepay && !cashOut
            ? 'Vượt hạn mức VNĐ mô phỏng còn lại.'
            : 'Số dư ví VNĐ khả dụng không đủ.',
        )
      if (sepay && cashOut) {
        const { reserve } = await sepaySummary(db)
        if (Number(amount) > reserve)
          fail(
            'Vượt quá quỹ tiền thật đã nạp qua SePay hiện có (' +
              reserve.toLocaleString('vi-VN') +
              ' ₫ thật). Số dư mô phỏng tặng sẵn không thể rút thành tiền thật.',
          )
      }
      const signer = addresses.includes(u.wallet)
        ? await rpc.getSigner(u.wallet)
        : demo(u).connect(rpc)
      if (
        signer.address.toLowerCase() !== u.wallet ||
        nonce !== (await rpc.getTransactionCount(u.wallet, 'pending'))
      )
        fail('Tải lại trang để cập nhật số dư.')
      const receipt = await (await ledger.connect(signer).request(credit, cashOut, { nonce })).wait()
      if (sepay) await createOrder(db, receipt, u, Number(amount), Number(credit), payout)
      return receipt.hash
    }
    const hash = sepay && cashOut ? await withSepayLock(execute) : await execute()
    res.json({ hash })
  })
  app.post('/api/bank/review', auth, admin, async (req, res) => {
    const { number, approved } = z
      .object({ number: z.number().positive().int(), approved: z.boolean() })
      .parse(req.body)
    await confirm(req)
    if (sepay || (await db.sepayOrder.findUnique({ where: { number } })))
      fail('Yêu cầu SePay được đối soát tự động.', 403)
    if ((await ledger.requests(number)).status !== 1n) fail('Yêu cầu không còn chờ duyệt.')
    const receipt = await (await ledger.review(number, approved)).wait()
    res.json({ hash: receipt.hash })
  })
}
