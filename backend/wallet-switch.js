import { fund, register, send, chain } from './chain.js'

// One active address per account. Old addresses remain reserved for the same
// account and keep their own withdrawal rights. No transfer of ETH or KYC reset.
export function walletSwitch({ db, getMarket, fail }, sync) {
  return (user, wallet, nonce) =>
    sync.exclusive(async () => {
      const u = await db.user.findUnique({ where: { id: user.id } })
      if (
        !u ||
        u.admin ||
        u.blocked ||
        u.session !== user.session ||
        u.wallet !== user.wallet ||
        (nonce !== undefined &&
          (!nonce || u.nonce !== nonce || !u.expires || +u.expires <= Date.now()))
      )
        fail('Yêu cầu không còn hiệu lực. Hãy tải lại trang.')
      const swap = !!u.wallet && u.wallet !== wallet
      if (swap && !u.emailOk) fail('Cần xác minh email trước khi đổi ví.')
      const prior = await db.oldWallet.findUnique({ where: { address: wallet } })
      if (
        (prior && prior.userId !== u.id) ||
        (await db.user.findFirst({ where: { wallet, id: { not: u.id } } }))
      )
        fail('Ví đã thuộc tài khoản khác.')
      const checkOpen = async () => {
        const m = await getMarket(true)
        const bids = new Set(
          m.events
            .filter((e) => e.type === 'Committed' && e.wallet.toLowerCase() === u.wallet)
            .map((e) => Number(e.id)),
        )
        const active = m.lots.find(
          (l) =>
            (l.state < 2 || (l.stage > 0 && l.stage !== 7)) &&
            (l.seller.wallet === u.wallet || bids.has(l.lot)),
        )
        if (active)
          fail(
            'Hãy hoàn tất phiên hoặc đơn #' +
              active.lot +
              ' trước khi đổi ví. Địa chỉ hiện tại vẫn được giữ.',
          )
        if (
          await db.listing.count({
            where: { sellerId: u.id, status: { in: ['PENDING', 'RELIST'] } },
          })
        )
          fail('Hãy xử lý hồ sơ đăng bán đang chờ trước khi đổi ví.')
      }
      if (swap) await checkOpen()
      let revoked = false
      try {
        if (swap && (await chain.verified(u.wallet))) {
          await send('permissions', u.wallet, false, 0, 0)
          revoked = true
          // A bid may have mined between the first snapshot and revocation.
          await checkOpen()
        }
        const updated = await db.$transaction(async (t) => {
          const old = await t.oldWallet.findUnique({ where: { address: wallet } })
          if (old && old.userId !== u.id) fail('Ví đã thuộc tài khoản khác.')
          if (swap) {
            if (old) await t.oldWallet.delete({ where: { address: wallet } })
            await t.oldWallet.create({ data: { address: u.wallet, userId: u.id } })
            await t.walletChange.create({
              data: { userId: u.id, previous: u.wallet, next: wallet },
            })
          }
          return t.user.update({
            where: {
              id: u.id,
              AND: [{ wallet: u.wallet }],
              session: u.session,
              blocked: false,
              nonce: u.nonce,
            },
            data: { wallet, nonce: null, expires: null, pendingWallet: null, lost: false },
          })
        })
        revoked = false
        if (!prior && wallet !== u.wallet) await fund(wallet)
        await register(updated)
      } catch (error) {
        if (revoked) await register(await db.user.findUnique({ where: { id: u.id } }))
        throw error
      }
    })
}
