import { checkPin } from './bank.js'
import { id, getAddress } from 'ethers'
import { z } from 'zod'
import {
  addresses,
  ledger,
  chain,
  legacy,
  offset,
  config,
  run,
  networkRun,
  rpc,
  creation,
} from './chain.js'

import { demo } from './demo-key.js'
export function localAddress(u) {
  if (!u.wallet) return true
  return addresses.includes(u.wallet) || demo(u).address.toLowerCase() === u.wallet
}
const request = z
  .object({
    pin: z.string(),
    run: z.string(),
    from: z.string(),
    to: z.string(),
    data: z
      .string()
      .max(4096)
      .regex(/^0x[0-9a-f]+$/),
    vnd: z.string().regex(/^\d{1,40}$/),
    nonce: z.number().int().nonnegative(),
  })
  .strict()
export function localWallet({ app, auth, fail, db }) {
  async function guard() {
    if ((await networkRun()) !== run || Number(await rpc.send('eth_chainId', [])) !== 31337)
      fail('Mạng Hardhat đã thay đổi. Tải lại trang.')
  }
  app.get('/api/local/offer/:lot', auth, async (req, res) => {
    const n = z.coerce.number().positive().int().parse(req.params.lot)
    if (!req.user.wallet) fail('Chưa liên kết ví.')
    const { digest } = await (n <= offset ? legacy : chain).offers(n, req.user.wallet)
    res.json({ digest })
  })
  app.post('/api/local/send', auth, async (req, res) => {
    const u = req.user,
      t = request.parse(req.body)
    const from = getAddress(t.from).toLowerCase()
    const old = legacy && t.to.toLowerCase() === legacy.target.toLowerCase()
    const c = old ? legacy : chain
    if (t.run !== run || t.to.toLowerCase() !== c.target.toLowerCase())
      fail('Sai hợp đồng hoặc mạng.', 403)
    const parsed = c.interface.parseTransaction({ data: t.data })
    if (
      !parsed ||
      ![
        'create',
        'commit',
        'updateBid',
        'reveal',
        'pay',
        'finalize',
        'withdraw',
        'refund',
        'receiveGoods',
      ].includes(parsed.name)
    )
      fail('Thao tác ví không được hỗ trợ.', 403)
    const { name, args } = parsed
    if (c.interface.encodeFunctionData(name, args) !== t.data)
      fail('Dữ liệu giao dịch không hợp lệ.')
    if (!['commit', 'pay'].includes(name) && BigInt(t.vnd) !== 0n) fail('Sai số tiền.')
    const withdrawal = name === 'withdraw'
    const treasury = u.admin && from === config.treasury && withdrawal
    const former =
      withdrawal && (await db.oldWallet.findFirst({ where: { userId: u.id, address: from } }))
    if (
      (from !== u.wallet && !treasury && !former) ||
      from === config.service ||
      !localAddress({ ...u, wallet: from })
    )
      fail('Không thể ký cho địa chỉ này. Kiểm tra tài khoản.', 403)
    if (name === 'create') {
      if (!u.admin || old || from !== config.admin) fail('Chỉ Admin được mở phiên V2.', 403)
      const rows = await db.listing.findMany({
        where: { status: { in: ['PENDING', 'RELIST'] } },
        include: { seller: { select: { wallet: true } } },
      })
      const row = rows.find((r) => id(r.id) === args[1])
      if (!row || c.interface.encodeFunctionData('create', creation(row)) !== t.data)
        fail('Giao dịch khác hồ sơ chờ duyệt.')
    } else if (!withdrawal) {
      if (!args[0] || Boolean(old) !== args[0] <= BigInt(offset) || args[0] > (await c.count()))
        fail('Sai phiên.')
      if (name === 'finalize' && !u.admin) fail('Chỉ Admin được chốt phiên.', 403)
      if (['commit', 'updateBid'].includes(name) && (u.admin || !u.emailOk || u.kyc !== 'OK'))
        fail('Cần hoàn tất KYC.', 403)
    }
    await guard()
    if (['pay', 'refund'].includes(name) && (await c.lot(args[0])).state === 0n)
      fail('Phiên đang chờ Admin chốt kết quả.', 403)
    if (name === 'reveal' && BigInt(args[1]) < (await c.lot(args[0])).floor)
      fail('Giá mở không được thấp hơn giá khởi điểm.', 400)
    await checkPin(db, u, t.pin, fail)
    if (name === 'commit' || name === 'pay') {
      const lot = await c.lot(args[0])
      const amount = name === 'commit' ? lot.deposit : lot.best - lot.deposit
      if (amount !== BigInt(t.vnd)) fail('Số tiền không khớp phiên.')
      if ((await ledger.available(from)) < amount)
        fail('Số dư VNĐ không đủ. Vào Quản lý ví để nạp tiền.')
    }
    const nonce = await rpc.getTransactionCount(from, 'pending')
    if (nonce !== t.nonce || nonce !== (await rpc.getTransactionCount(from, 'latest')))
      fail('Ví có giao dịch khác. Kiểm tra lịch sử và tải lại.')
    const signer = addresses.includes(from) ? await rpc.getSigner(from) : demo(u).connect(rpc)
    const tx = await signer.sendTransaction({
      to: c.target,
      data: t.data,
      value: 0n,
      nonce,
      chainId: 31337,
    })
    const receipt = await tx.wait()
    res.json({ hash: receipt.hash })
  })
}
