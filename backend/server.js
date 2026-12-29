import { validProductImage, productImageLimit, imageTooLarge } from '../shared/product-image.js'
import { timePreview } from '../shared/orders.js'
import { renewSamples } from './chain.js'
import { demo } from './demo-key.js'
import { walletSwitch } from './wallet-switch.js'
import { localAddress, localWallet } from './local-wallet.js'
import { access } from './access.js'
import { operations } from './operations.js'
import { worker } from './worker.js'
import express from 'express'
import cookies from 'cookie-parser'
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { randomBytes, randomUUID } from 'node:crypto'
import fs from 'node:fs'
import { verifyMessage, getAddress, parseEther, id } from 'ethers'
import { z } from 'zod'
import {
  dir,
  config,
  chain,
  run,
  rpc,
  register,
  legacy,
  offset,
  bootstrap,
  creation,
  snapshot,
  confirm,
  chainTime,
  networkRun,
} from './chain.js'

const db = new PrismaClient()
function secret(file, size) {
  const path = dir + '/' + file
  if (!fs.existsSync(path))
    fs.writeFileSync(path, randomBytes(size).toString('hex'), { mode: 0o600 })
  return fs.readFileSync(path, 'utf8')
}
const key = secret('jwt-key', 48)
const password = await bcrypt.hash(secret('password', 9), 10)
await db.user.upsert({
  where: { email: 'admin@bidora.local' },
  create: {
    name: 'Quản trị viên',
    admin: true,
    email: 'admin@bidora.local',
    password,
    wallet: config.admin,
  },
  update: {},
})
await bootstrap(db, password)
const app = express()
app.disable('x-powered-by')
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; connect-src 'self' http://127.0.0.1:8545 http://localhost:8545; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  )
  if (
    req.method === 'POST' &&
    (!req.is('application/json') ||
      (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host))
  )
    return res.sendStatus(403)
  next()
})
// FileReader encodes uploads as base64. Allow room for the listing fields too.
app.post('/api/listings', express.json({ limit: 4 * Math.ceil(productImageLimit / 3) + 64 * 1024 }))
app.use(express.json({ limit: '7mb' }), cookies())
const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status })
}
const userFields = {
  id: true,
  email: true,
  name: true,
  wallet: true,
  admin: true,
  blocked: true,
  emailOk: true,
  kyc: true,
  kycNote: true,
  session: true,
  reputation: true,
  buyUntil: true,
  sellUntil: true,
  recheck: true,
  restoredAt: true,
}
const include = { seller: { select: { wallet: true, name: true } } }
const opts = { httpOnly: true, sameSite: 'strict', maxAge: 86400000 }
const auth = async (req, res, next) => {
  let sub, version
  try {
    const claims = jwt.verify(req.cookies.bidora, key, { algorithms: ['HS256'] })
    sub = claims.sub
    version = claims.version
  } catch {
    fail('Vui lòng đăng nhập lại.', 401)
  }
  req.user = await db.user.findUnique({ where: { id: Number(sub) }, select: userFields })
  if (!req.user || req.user.blocked || version !== req.user.session)
    fail('Tài khoản không khả dụng.', 401)
  next()
}
const admin = (req, res, next) =>
  req.user.admin ? next() : res.status(403).json({ error: 'Chỉ Admin có quyền thực hiện.' })
const login = z.object({
  email: z.string().trim().toLowerCase().email().max(160),
  password: z.string().min(8).max(72),
})
const price = z.string().regex(/^\d{1,9}(\.\d{1,18})?$/)
const form = z.object({
  title: z.string().trim().min(3).max(100),
  category: z.string().min(1).max(40),
  description: z.string().trim().min(5).max(2000),
  image: z.string().refine(validProductImage),
  floor: price,
  deposit: price,
  minutes: z.array(z.number().int().min(1).max(43200)).length(3),
})
let pending,
  cache,
  checked = 0
function getMarket(force = false) {
  if (force) checked = 0
  if (pending) return pending
  if (Date.now() - checked < 750 && cache) return cache
  pending = snapshot(db)
    .then((v) => {
      cache = v
      checked = Date.now()
      return v
    })
    .finally(() => (pending = null))
  return pending
}
function session(res, u) {
  const token = jwt.sign({ version: u.session }, key, { subject: String(u.id), expiresIn: '24h' })
  res.cookie('bidora', token, opts)
}
const ctx = { db, app, key, fail, auth, admin, session, getMarket }
const sync = worker(ctx)
const switchWallet = walletSwitch(ctx, sync)
localWallet({ ...ctx, switchWallet })
const issue = access(ctx)
operations({ ...ctx, sync })
app.get('/api/config', (_, res) => res.json(config))
app.get('/api/market', async (req, res) => {
  if (req.query.refresh) checked = 0
  res.json(await getMarket())
})
app.get('/api/image/:id', async (req, res) => {
  const row = await db.listing.findFirst({
    where: { id: req.params.id, status: 'OPEN', run },
    select: { image: true },
  })
  sendImage(res, row, 'public, max-age=3600')
})
// Avoid returning multi-megabyte base64 strings on every account refresh.
const privateImage = (id) => '/api/listing-image/' + id
app.get('/api/listing-image/:id', auth, async (req, res) => {
  const row = await db.listing.findFirst({
    where: { id: req.params.id, ...(req.user.admin ? {} : { sellerId: req.user.id }) },
    select: { image: true },
  })
  sendImage(res, row, 'private, no-store')
})
function sendImage(res, row, cacheControl) {
  if (!row?.image.startsWith('data:image/')) return res.sendStatus(404)
  const [header, body] = row.image.split(',')
  res.set('Cache-Control', cacheControl).type(header.slice(5, -7)).send(Buffer.from(body, 'base64'))
}
app.post('/api/:mode', async (req, res, next) => {
  const mode = req.params.mode
  if (mode === 'logout') return res.clearCookie('bidora').json({})
  if (!['register', 'login'].includes(mode)) return next()
  const { email, password } = login.parse(req.body)
  let u = await db.user.findUnique({ where: { email } })
  if (mode === 'register') {
    if (u) fail('Email này đã được đăng ký.')
    const name = z.string().trim().min(2).max(60).parse(req.body.name)
    if (Buffer.byteLength(password) > 72) fail('Mật khẩu quá dài.')
    u = await db.user.create({ data: { name, email, password: await bcrypt.hash(password, 10) } })
  } else if (!u || u.blocked || !(await bcrypt.compare(password, u.password)))
    fail('Email hoặc mật khẩu không đúng, hoặc tài khoản đã bị khóa.')
  if (mode === 'register')
    await issue(u, 'verify').catch(() => console.warn('Use resend verification'))
  session(res, u)
  res.json({ success: true })
})
// Keep the ETH actually owned by the wallet separate from the contract payout.
async function walletInfo(address) {
  if (!address) return null
  const [balance, nonce] = await Promise.all([
    rpc.getBalance(address),
    rpc.getTransactionCount(address, 'pending'),
  ])
  return { wei: String(balance), nonce }
}
app.get('/api/wallet', auth, async (req, res) => {
  const address = getAddress(req.query.address).toLowerCase()
  if (
    address !== req.user.wallet &&
    !(req.user.admin && address === config.treasury) &&
    !(await db.oldWallet.findFirst({ where: { userId: req.user.id, address } }))
  )
    fail('Ví không thuộc tài khoản đang đăng nhập.', 403)
  const [info, block, latest] = await Promise.all([
    walletInfo(address),
    rpc.getBlock('latest'),
    rpc.getTransactionCount(address, 'latest'),
  ])
  res.set('Cache-Control', 'no-store').json({
    ...info,
    address,
    run,
    latest,
    block: block.number,
    hash: block.hash,
  })
})
app.get(
  '/api/me',
  (req, res, next) => (req.cookies.bidora ? next() : res.json(null)),
  auth,
  async (req, res) => {
    const u = req.user
    const rows = await db.listing.findMany({
      where: u.admin ? {} : { sellerId: u.id },
      orderBy: { created: 'desc' },
      include,
    })
    const people = u.admin ? await db.user.findMany({ select: userFields }) : []
    res.set('Cache-Control', 'no-store').json({
      ...u,
      walletInfo: await walletInfo(u.wallet),
      localAvailable: localAddress(u),
      demoWallet: !!u.wallet && u.wallet === demo(u).address.toLowerCase(),
      oldWallets: await Promise.all(
        (await db.oldWallet.findMany({ where: { userId: u.id } })).map(async ({ address }) => {
          const [info, balance, legacyBalance] = await Promise.all([
            walletInfo(address),
            chain.balance(address),
            legacy ? legacy.balance(address) : 0n,
          ])
          return {
            address,
            localAvailable: localAddress({ ...u, wallet: address }),
            ...info,
            balance: String(balance),
            legacyBalance: String(legacyBalance),
          }
        }),
      ),
      walletChanges: await db.walletChange.findMany({
        where: { userId: u.id },
        orderBy: { id: 'desc' },
        select: { previous: true, next: true, approvedAt: true },
      }),
      history: await db.incident.findMany({
        where: u.admin ? {} : { userId: u.id },
        orderBy: { stamp: 'desc' },
      }),
      legacyBalance: legacy && u.wallet ? String(await legacy.balance(u.wallet)) : '0',
      balance: u.wallet ? String(await chain.balance(u.wallet)) : '0',
      ready:
        !!u.wallet &&
        (u.admin || (u.emailOk && u.kyc === 'OK' && (await chain.verified(u.wallet)))),
      people,
      rows: rows
        .filter((r) => !r.id.startsWith('sample-') || r.run === run)
        .map((r) => ({
          ...r,
          image: r.image.startsWith('data:') ? privateImage(r.id) : r.image,
          status: r.lot && r.run !== run ? 'ARCHIVED' : r.status,
          args: u.admin && ['PENDING', 'RELIST'].includes(r.status) ? creation(r) : undefined,
        })),
    })
  },
)
app.post('/api/challenge', auth, async (req, res) => {
  const wallet = getAddress(req.body.wallet)
  const swap = req.body.swap && req.user.wallet && req.user.emailOk
  if (req.user.admin || (req.user.wallet && getAddress(req.user.wallet) !== wallet && !swap))
    fail('Tài khoản đã có ví khác.')
  const nonce = [
    'Bidora • ' + req.headers.host,
    (swap ? 'Đổi ví ngay cho tài khoản #' : 'Liên kết ví với tài khoản #') + req.user.id,
    wallet,
    'Hardhat 31337',
    randomUUID(),
  ].join('\n')
  await db.user.update({
    where: { id: req.user.id },
    data: { nonce, expires: new Date(Date.now() + 300000) },
  })
  res.json({ nonce })
})
app.post('/api/link', auth, async (req, res) => {
  const u = await db.user.findUnique({ where: { id: req.user.id } })
  const wallet = getAddress(req.body.wallet).toLowerCase()
  const swap = u.nonce?.includes('Đổi ví ngay cho tài khoản #') && !!u.wallet && u.wallet !== wallet
  const former = await db.oldWallet.findUnique({ where: { address: wallet } })
  if (
    u.admin ||
    (former && (!swap || former.userId !== u.id)) ||
    [config.admin, config.treasury, config.service].includes(wallet) ||
    (u.wallet && u.wallet !== wallet && !swap)
  )
    fail('Ví được dành cho vai trò khác.')
  if (u.nonce?.includes('Đổi ví ngay cho tài khoản #') && !swap)
    fail('Chọn ví mới khác với ví đã liên kết.')
  if (
    !u.nonce ||
    u.expires < new Date() ||
    u.nonce.split('\n')[2] !== getAddress(wallet) ||
    verifyMessage(u.nonce, req.body.signature).toLowerCase() !== wallet
  )
    fail('Chữ ký không hợp lệ hoặc đã hết hạn.')
  await switchWallet(u, wallet, u.nonce)
  res.json({ success: true, wallet })
})
app.post('/api/listings', auth, async (req, res) => {
  const u = req.user
  if (u.recheck || u.sellUntil > (await getMarket()).clock) fail('Quyền bán đang bị hạn chế.')
  if (u.admin || !u.wallet || !u.emailOk || u.kyc !== 'OK' || !(await chain.verified(u.wallet)))
    fail('Hãy liên kết ví và hoàn tất xác minh KYC.')
  let data = { product: randomUUID(), sellerId: u.id }
  if (req.body.parent) {
    const row = await db.listing.findUnique({ where: { id: req.body.parent } })
    if (!row || row.sellerId !== u.id) fail('Không có quyền chỉnh sửa.', 403)
    const failed =
      row.run === run &&
      row.lot &&
      (await (row.lot <= offset ? legacy : chain).lot(row.lot)).state === 3n
    if (!failed && !['REJECTED', 'ARCHIVED'].includes(row.status) && !(row.lot && row.run !== run))
      fail('Chưa thể mở lại.')
    data = { ...data, product: row.product, parent: row.id, version: row.version + 1 }
    if (req.body.image === privateImage(row.id)) req.body.image = row.image
    if (req.body.reuse) {
      if (!failed) fail('Chỉ dùng lại hồ sơ của phiên thất bại.')
      const { title, description, category, image, floor, deposit, minutes } = row
      const result = await db.listing.create({
        data: {
          ...data,
          title,
          description,
          category,
          image,
          floor,
          deposit,
          minutes,
          version: row.version,
          status: 'RELIST',
        },
      })
      return res.json({ id: result.id })
    }
  }
  const parsed = form.parse(req.body)
  if (parseEther(parsed.deposit) <= 0n || parseEther(parsed.floor) <= parseEther(parsed.deposit))
    fail('Cọc phải lớn hơn 0 và thấp hơn giá khởi điểm.')
  const result = await db.listing.create({
    data: { ...data, ...parsed, minutes: parsed.minutes.join(',') },
  })
  res.json({ id: result.id })
})
app.post('/api/review', auth, admin, async (req, res) => {
  const row = await db.listing.findUnique({ where: { id: req.body.id }, include })
  if (!row) fail('Không tìm thấy hồ sơ.')
  if (row.status === 'OPEN' && row.tx === req.body.hash) return res.json({ ok: true })
  if (!['PENDING', 'RELIST'].includes(row.status)) fail('Hồ sơ đã được xử lý.')
  if (req.body.reason) {
    const reason = z.string().trim().min(3).max(400).parse(req.body.reason)
    if (await chain.used(id(row.id))) fail('Đã tạo phiên trên chuỗi.')
    await db.listing.update({ where: { id: row.id }, data: { reason, status: 'REJECTED' } })
  } else {
    const events = await chain.queryFilter(chain.filters.Created(null, null, id(row.id)))
    const log = events.find((e) => e.transactionHash === req.body.hash)
    if (!log || !(await confirm(db, row, log))) fail('Chưa tìm thấy giao dịch đúng hồ sơ.')
  }
  checked = 0
  if (req.body.reason) {
    const seller = await db.user.findUnique({ where: { id: row.sellerId } })
    if (seller.emailOk)
      await db.mail.upsert({
        where: { id: 'reject:' + row.id },
        create: {
          id: 'reject:' + row.id,
          target: seller.email,
          subject: 'Bidora • Hồ sơ cần sửa',
          text: row.title + '\n' + req.body.reason,
        },
        update: {},
      })
  }
  res.json({ ok: true })
})
let advancing = false
app.post('/api/samples', auth, admin, async (req, res) => {
  const m = await getMarket(true)
  if (req.body.run !== run || req.body.block !== m.block || advancing)
    fail('Dữ liệu đã thay đổi. Tải lại trước khi tạo mẫu.', 409)
  advancing = true
  try {
    const opened = await renewSamples(db, m, fail)
    checked = 0
    res.json({ opened })
  } finally {
    advancing = false
  }
})
app.post('/api/advance', auth, admin, async (req, res) => {
  if (advancing) fail('Đang tua thời gian.', 409)
  advancing = true
  try {
    const n = z.number().int().positive().parse(req.body.lot)
    const plan = timePreview(await getMarket(true), n)
    if (!plan) fail('Không còn mốc tự động.')
    const token = id(JSON.stringify([run, plan]))
    if (req.body.preview === true) return res.json({ ...plan, token })
    if (req.body.token !== token || (await rpc.getBlockNumber()) !== plan.block)
      fail('Mốc hoặc danh sách phiên đã thay đổi. Xem lại cảnh báo trước khi tua.', 409)
    const address = n <= offset ? legacy.target : chain.target
    try {
      await rpc.send('bidora_advanceLot', [address.toLowerCase(), n, plan.next, plan.block])
    } catch (err) {
      if (/stale demo/i.test(err.message))
        fail('Mốc đã thay đổi. Hãy tải lại phiên trước khi tua.', 409)
      throw err
    }
    await sync()
    checked = 0
    res.json({ ok: true })
  } finally {
    advancing = false
  }
})
app.post('/api/block', auth, admin, async (req, res) => {
  const result = await db.user.updateMany({
    where: { id: z.number().int().parse(req.body.id), admin: false },
    data: { blocked: z.boolean().parse(req.body.blocked), session: { increment: 1 } },
  })
  if (result.count) await register(await db.user.findUnique({ where: { id: req.body.id } }))
  res.json(result)
})
app.use('/api', (_, res) => res.sendStatus(404))
app.use(express.static('dist'))
app.use((err, req, res, next) => {
  const msg =
    err instanceof z.ZodError
      ? req.path === '/api/listings' && err.issues[0]?.path?.[0] === 'image'
        ? 'Ảnh sản phẩm phải là JPG, PNG hoặc WebP tối đa 10 MB.'
        : 'Kiểm tra trường dữ liệu ' + (err.issues[0]?.path?.join('.') || 'trong biểu mẫu') + '.'
      : err.code === 'P2002'
        ? 'Ví, email hoặc yêu cầu đã tồn tại.'
        : err.status === 413
          ? req.path === '/api/listings'
            ? imageTooLarge
            : 'Ảnh quá lớn.'
          : err.status
            ? err.message
            : 'Không thể xử lý yêu cầu. Kiểm tra dữ liệu và mạng Hardhat.'
  if (!err.status && !(err instanceof z.ZodError) && err.code !== 'P2002')
    console.error(err.code || err.shortMessage || err.name)
  res.status(err.status || 400).json({ error: msg })
})
app.listen(3080, '0.0.0.0', () => console.log('Bidora: http://localhost:3080'))
// A replayed network keeps its logical ID even when the Hardhat process changes.
setInterval(async () => {
  try {
    if ((await networkRun()) !== run) process.exit(1)
  } catch {}
}, 8000)
