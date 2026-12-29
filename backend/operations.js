import { sold, hasOrder } from '../shared/orders.js'
import { z } from 'zod'
import { ZeroHash, id, parseEther } from 'ethers'
import { photo } from './access.js'
import { chain, legacy, send, ticket, run } from './chain.js'
// Closed case files belong to the verified account even after an approved wallet rotation.
async function accountAddresses(db, u) {
  const prior = await db.oldWallet.findMany({ where: { userId: u.id } })
  return new Set([u.wallet, ...prior.map((w) => w.address)].filter(Boolean))
}
const walletOf = (addresses, a) => !!a && addresses.has(a.toLowerCase())
const words = z.string().trim().min(3).max(1500)
const hash = z.string().regex(/^0x[0-9a-f]{64}$/)
const actions = {
  confirmLate: 15,
  track: 1,
  accept: 2,
  deliver: 3,
  lost: 4,
  missing: 5,
  decide: 6,
  extend: 7,
  noReturn: 8,
  received: 9,
  refuse: 10,
  cancel: 11,
  pause: 12,
  resume: 13,
  fake: 14,
}
export function operations({ db, app, fail, auth, getMarket, sync }) {
  async function context(req, backup = false) {
    const n = z.coerce.number().int().positive().parse(req.params.lot)
    const m = await getMarket(true),
      l = m.lots.find((x) => x.lot === n)
    if (!l || (l.legacy && !backup)) fail('Phiên không hỗ trợ thao tác này.')
    const u = req.user
    const addresses = await accountAddresses(db, u)
    const seller = walletOf(addresses, l.seller.wallet),
      buyer = walletOf(addresses, l.winner)
    return { n, m, l, u, seller, buyer, admin: u.admin, key: run + ':' + n }
  }
  app.post('/api/backup/:lot', auth, async (req, res) => {
    const { n, m, l, u, seller, key } = await context(req, true)
    if (
      !u.wallet ||
      u.kyc !== 'OK' ||
      u.admin ||
      seller ||
      u.buyUntil > m.clock ||
      l.state !== 0 ||
      l.paused ||
      m.clock >= l.bidEnd
    )
      fail('Không đủ điều kiện đặt giá.', 403)
    const digest = hash.parse(req.body.digest)
    const cipher = z
      .string()
      .min(100)
      .max(4096)
      .regex(/^[A-Za-z0-9+/=]+$/)
      .parse(req.body.cipher)
    const { digest: previous } = await (l.legacy ? legacy : chain).offers(n, u.wallet)
    if (l.legacy && previous !== ZeroHash) fail('Phiên cũ chỉ đặt giá một lần.')
    if (digest === ZeroHash || digest === previous) fail('Cam kết mới không hợp lệ.')
    if ((req.body.previous ?? ZeroHash) !== previous)
      fail('Giá đã thay đổi. Tải lại trang trước khi cập nhật.')
    const name = key + ':' + u.wallet + ':' + digest
    const saved = await db.backup.upsert({
      where: { id: name },
      create: { id: name, owner: u.id, cipher },
      update: {},
    })
    if (saved.cipher !== cipher) fail('Không thể ghi đè bản sao.')
    res.json({ cipher: saved.cipher, proof: l.legacy ? null : await ticket(n, u.wallet, digest) })
  })
  app.get('/api/backup/:lot', auth, async (req, res) => {
    const { n, key, u, l } = await context(req, true)
    if (!u.wallet) fail('Chưa liên kết ví.')
    const { digest: current } = await (l.legacy ? legacy : chain).offers(n, u.wallet)
    const digest = req.query.digest ? hash.parse(req.query.digest) : current
    const saved = await db.backup.findFirst({
      where: { id: key + ':' + u.wallet + ':' + digest, owner: u.id },
    })
    if (!saved) fail('Không có bản sao cho cam kết này.', 404)
    res.set('Cache-Control', 'no-store').json({ cipher: saved.cipher, digest, current })
  })
  app.get('/api/seller/:lot', async (req, res) => {
    const row = await db.listing.findFirst({
      where: { run, lot: Number(req.params.lot), status: 'OPEN' },
      include: { seller: { select: { id: true, wallet: true, reputation: true } } },
    })
    if (!row) fail('Không tìm thấy sản phẩm.', 404)
    const ratings = await db.rating.findMany({
      where: { seller: row.sellerId, hidden: false },
      select: { stars: true, review: true, stamp: true },
      orderBy: { stamp: 'desc' },
    })
    const market = await getMarket()
    const sellerAddresses = await accountAddresses(db, row.seller)
    const completed = market.lots.filter(
      (l) => walletOf(sellerAddresses, l.seller.wallet) && sold(l),
    ).length
    res.json({ score: row.seller.reputation, completed, ratings })
  })
  app.get('/api/orders/:lot', auth, async (req, res) => {
    const { n, l, key, admin, buyer, seller } = await context(req)
    if (!admin && !seller && !buyer) fail('Chỉ các bên liên quan được xem.', 403)
    const records = await db.record.findMany({
      where: { run, lot: n, tx: { not: null } },
      orderBy: [{ stamp: 'asc' }, { id: 'asc' }],
    })
    const rating = await db.rating.findUnique({ where: { id: key } })
    let stats
    if (seller && l.state === 2) {
      const old = await db.oldWallet.findUnique({ where: { address: l.winner.toLowerCase() } })
      const who = await db.user.findFirst({
        where: old ? { id: old.userId } : { wallet: l.winner.toLowerCase() },
      })
      const addresses = who && (await accountAddresses(db, who))
      if (who)
        stats = {
          violations: await db.incident.count({
            where: { userId: who.id, kind: { in: ['ABSENT', 'DEFAULT', 'NO_RETURN'] } },
          }),
          completed: (await getMarket()).lots.filter(
            (a) => walletOf(addresses, a.winner) && sold(a),
          ).length,
          until: who.buyUntil,
        }
    }
    res.set('Cache-Control', 'no-store').json({
      records: records.filter(
        (r) =>
          r.kind !== 'address' ||
          ((l.state === 2 || buyer) && r === records.findLast((item) => item.kind === 'address')),
      ),
      rating,
      stats,
    })
  })
  app.get('/api/inbox', auth, async (req, res) => {
    const m = await getMarket(),
      u = req.user
    const addresses = await accountAddresses(db, u)
    const own = m.lots.filter(
      (l) =>
        !l.legacy &&
        (u.admin || walletOf(addresses, l.seller.wallet) || walletOf(addresses, l.winner)),
    )
    const logs = await db.record.findMany({
      where: { run, tx: { not: null }, lot: { in: own.map((l) => l.lot) } },
      select: { lot: true, kind: true, stamp: true },
      orderBy: { stamp: 'desc' },
    })
    const appeals = await db.rating.findMany({
      where: { appeal: { not: '' }, decision: '', id: { startsWith: run + ':' } },
      select: { id: true },
    })
    res.json(
      own
        .filter(hasOrder)
        .sort((a, b) => Number(b.state === 1) - Number(a.state === 1) || b.lot - a.lot)
        .map((l) => ({
          lot: l.lot,
          last: logs.find((r) => r.lot === l.lot),
          appeal: appeals.some((a) => a.id === run + ':' + l.lot),
        })),
    )
  })
  app.post('/api/orders/:lot', auth, async (req, res) => {
    const { n, m, l, u, key, admin, seller, buyer } = await context(req)
    const { kind, note, image, amount, stars, hide } = z
      .object({
        kind: z.string().max(30),
        note: words,
        image: photo.optional().transform((v) => v || ''),
        amount: z
          .string()
          .regex(/^\d{1,9}(\.\d{1,18})?$/)
          .optional(),
        stars: z.number().int().min(1).max(5).optional(),
        hide: z.boolean().optional(),
      })
      .parse(req.body)
    const allow = (ok) => {
      if (!ok) fail('Không có quyền hoặc trạng thái đã thay đổi.', 403)
    }
    allow(admin || buyer || seller)
    const listing = await db.listing.findUnique({ where: { id: l.id } })
    const description =
      kind === 'track' && seller
        ? note +
          ' · Nơi nhận hàng trả: ' +
          z.string().trim().min(6).max(300).parse(req.body.returnAddress)
        : note
    const log = async (tx = 'local') =>
      db.record.create({
        data: { run, lot: n, kind, actor: u.id, note: description, image, stamp: m.clock, tx },
      })
    if (kind === 'address') {
      allow(buyer && m.clock >= l.revealEnd && m.clock < l.payEnd && l.state === 1 && !l.paused)
      if (!/^[^·\n]{2,100} · [0-9]{9,12} · .{6,300}$/.test(note))
        fail('Hãy nhập tên, số điện thoại và địa chỉ giao hàng hợp lệ.')
      await log()
      return res.json({ proof: await ticket(n, u.wallet, ZeroHash) })
    }
    if (kind === 'rate') {
      allow(buyer && l.stage === 7 && stars)
      await db.rating.create({
        data: {
          id: key,
          seller: listing.sellerId,
          buyer: u.id,
          stars,
          review: note,
          stamp: m.clock,
        },
      })
    } else if (kind === 'appeal' || kind === 'judge') {
      const rating = await db.rating.findUnique({ where: { id: key } })
      allow(
        rating &&
          (kind === 'appeal'
            ? seller && !rating.appeal && m.clock <= rating.stamp + 604800
            : admin && rating.appeal && !rating.decision),
      )
      await db.rating.update({
        where: { id: key, appeal: rating.appeal, decision: '' },
        data: kind === 'appeal' ? { appeal: note } : { decision: note, hidden: !!hide },
      })
    } else if (
      kind === 'reply' ||
      kind === 'report' ||
      kind === 'compensated' ||
      kind === 'dismiss'
    ) {
      allow(
        kind === 'reply'
          ? l.stage >= 3 && l.stage < 7
          : kind === 'report'
            ? buyer && l.stage === 7
            : admin && l.stage === 7,
      )
      if (kind === 'report' && !image) fail('Vui lòng gửi ảnh bằng chứng.')
      if (kind === 'compensated' && (!l.fake || !image))
        fail('Cần bằng chứng bồi thường sau xác minh hàng giả.')
    } else {
      const act = actions[kind]
      if (kind === 'track')
        allow(
          (seller && l.stage === 1 && !l.tracked) || (buyer && l.stage === 5 && !l.returnTracked),
        )
      else if (kind === 'dispute')
        allow((admin && [1, 2, 3].includes(l.stage)) || (buyer && l.stage === 3 && m.clock < l.due))
      else allow(admin && Number.isInteger(act))
      if (kind === 'dispute' && buyer && !image) fail('Vui lòng gửi ảnh bằng chứng.')
      if (['refuse', 'lost', 'confirmLate'].includes(kind) && !image)
        fail('Cần ảnh xác minh của đơn vị vận chuyển.')
      if (kind === 'fake') allow(!l.fake && (l.state <= 1 || [4, 7].includes(l.stage)))
      if (
        kind === 'decide' &&
        (amount === undefined ||
          parseEther(amount) > BigInt(l.best) ||
          (l.fake && parseEther(amount) !== BigInt(l.best)))
      )
        fail('Kiểm tra số tiền hoàn. Hàng giả cần hoàn đủ.')
      if (kind === 'decide' && l.previous !== 3 && parseEther(amount) > 0n) {
        if (parseEther(amount) !== BigInt(l.best))
          fail('Chỉ có thể hoàn một phần sau khi giao thành công.')
        if (l.previous === 2 && !image) fail('Cần chứng từ chặn giao và thu hồi kiện hàng.')
      }
      const record = await log(null)
      const trace = id(JSON.stringify([record.id, kind, description, image, amount]))
      let receipt
      if (kind === 'dispute') receipt = await send('dispute', n, trace)
      else if (act >= 11 && act <= 14) {
        if (kind === 'fake' && l.state <= 1) await send('moderate', n, 11, trace)
        receipt = await send('moderate', n, act, trace)
      } else receipt = await send('shipping', n, act, amount ? parseEther(amount) : 0, trace)
      await db.record.update({ where: { id: record.id }, data: { tx: receipt.hash } })
      await sync()
      return res.json({ hash: receipt.hash })
    }
    await log()
    res.json({ ok: true })
  })
}
