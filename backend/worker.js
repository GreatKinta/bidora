import { id } from 'ethers'
import { send, register, run, rpc } from './chain.js'
import { mail } from './access.js'
import { penalty, reminderSlot, shipmentPenalty } from './policy.js'
const day = 86400
const permanent = 2147483647
export function worker({ db, getMarket }) {
  let running = Promise.resolve(),
    lastBlock = -1,
    lastClock = 0
  const tick = async (force) => {
    let m = await getMarket(true)
    const now = m.clock
    const changed = force || m.block !== lastBlock || now - lastClock >= 30
    let mutated = false
    const users = await db.user.findMany({ where: { wallet: { not: null } } })
    const people = new Map(users.map((u) => [u.wallet, u]))
    for (const w of await db.oldWallet.findMany())
      people.set(
        w.address,
        users.find((u) => u.id === w.userId),
      )
    const lots = m.lots.filter((l) => !l.legacy)
    const incidents = []
    const reminders = new Set()
    const enqueue = async (l, u, kind, subject, body, reminder = false) => {
      if (!u?.emailOk) return
      const key = [run, l.lot, u.id, kind].join(':')
      if (reminder) reminders.add(key)
      if (await db.mail.findUnique({ where: { id: key } })) return
      await db.mail.create({
        data: {
          id: key,
          target: u.email,
          subject: 'Bidora #' + l.lot + ' • ' + subject,
          text: l.title + '\n' + body,
        },
      })
    }
    const incident = (l, u, type, stamp, points = 0) => {
      if (!u) return
      const category = ['FAKE', 'NO_SHIP', 'FAULT', 'SUCCESS'].includes(type) ? 'seller' : 'buyer'
      incidents.push({
        id: [run, l.lot, u.id, category].join(':'),
        userId: u.id,
        kind: type,
        lot: l.lot,
        stamp,
        points,
      })
    }
    const exec = async (...args) => {
      await send(...args)
      mutated = true
    }
    const logs = (l) => m.events.filter((e) => Number(e.id) === l.lot)
    for (const l of lots) {
      const events = logs(l)
      const seller = people.get(l.seller.wallet)
      const winner = people.get(l.winner?.toLowerCase())
      const n = l.lot
      const resumed = events.filter((e) => e.type === 'Moderated' && e.action === '13').at(-1)
      if (changed && !l.id.startsWith('sample-'))
        await enqueue(
          l,
          seller,
          'approved',
          'Phiên đã mở',
          'Hồ sơ đã được duyệt. Xem lịch đấu giá trên Bidora.',
        )
      if (l.paused && now >= l.paused + 48 * 3600) {
        await exec('expire', n)
        continue
      }
      if (!l.paused && l.state < 2 && now >= l.payEnd) {
        await exec('finalize', n)
        continue
      }
      if (l.due && now >= l.due && (l.stage === 3 || (l.stage === 1 && !l.tracked))) {
        await exec('expire', n)
        continue
      }
      if (!changed) continue
      const remind = async (u, start, end, phase, label) => {
        const slot = reminderSlot(now, start, end)
        if (l.paused || !slot) return
        const time = new Date(end * 1000).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
        await enqueue(
          l,
          u,
          'remind-' + phase + '-' + slot + '-' + end,
          label,
          'Hạn ' +
            time +
            ' (giờ Việt Nam trên Hardhat). ' +
            (phase === 'pay'
              ? 'Sau khi Admin chốt kết quả, hãy vào Đơn hàng để thanh toán.'
              : 'Hãy mở Bidora để hoàn tất đúng hạn.'),
          true,
        )
      }
      for (const e of events.filter((e) => e.type === 'Committed')) {
        const addr = e.wallet.toLowerCase(),
          u = people.get(addr)
        const revealed = events.some(
          (x) => x.type === 'Revealed' && x.wallet.toLowerCase() === addr,
        )
        const refunded = events.some(
          (x) => x.type === 'Refunded' && x.wallet.toLowerCase() === addr,
        )
        if (!refunded && (l.state === 4 || (l.fake && !revealed && !l.collected))) {
          await exec('claim', n, addr)
        }
        if (resumed && !l.paused && l.state < 2)
          await enqueue(
            l,
            u,
            'resumed' + resumed.hash,
            'Phiên đã tiếp tục',
            'Kiểm tra thời hạn mới trên Bidora.',
          )
        if (!revealed && (!l.fake || l.collected) && l.state !== 4) {
          if (l.state === 0) await remind(u, l.bidEnd, l.revealEnd, 'open', 'Mở giá')
          if (l.state > 0) incident(l, u, 'ABSENT', l.revealEnd)
        }
        if (l.state === 4)
          await enqueue(
            l,
            u,
            'cancel',
            'Đã hủy phiên',
            'Cọc được hoàn vào số dư hợp đồng. Hãy kiểm tra trước khi rút.',
          )
        if (l.paused)
          await enqueue(
            l,
            u,
            'pause' + l.paused,
            'Tạm dừng phiên',
            'Thời hạn được giữ nguyên trong lúc kiểm duyệt.',
          )
      }
      if (l.state <= 1 && l.winner)
        await remind(winner, l.revealEnd, l.payEnd, 'pay', 'Thanh toán giá trúng')
      if (l.state === 3 && l.winner) incident(l, winner, 'DEFAULT', l.payEnd)
      const fake = events.find((e) => e.type === 'Fake')
      if (fake) {
        const time = (await rpc.getBlock(fake.block)).timestamp
        incident(l, seller, 'FAKE', time, 60)
        for (const other of lots.filter(
          (x) => x.seller.wallet === l.seller.wallet && x.state < 2 && !x.paused,
        )) {
          const history = logs(other)
          if (
            history.some(
              (x) =>
                (x.type === 'Created' && x.block > fake.block) ||
                (x.type === 'Moderated' && x.action === '13' && x.block > fake.block),
            )
          )
            continue
          await exec('moderate', other.lot, 12, id(fake.hash))
          other.paused = now
        }
      } else if (l.stage === 7) {
        if (l.fault) incident(l, seller, l.fault === 20 ? 'NO_SHIP' : 'FAULT', l.updated, l.fault)
        else if (l.refund === '0') incident(l, seller, 'SUCCESS', l.updated, -1)
      }
      if (events.some((e) => e.type === 'Moderated' && e.action === '8'))
        incident(l, winner, 'NO_RETURN', l.updated)
      if (l.stage) {
        const name = [
          '',
          'Chờ gửi hàng',
          'Đang giao',
          'Đã giao, chờ xác nhận',
          'Đang phân xử',
          'Chờ gửi trả',
          'Đang trả hàng',
          'Đã phân bổ tiền',
        ][l.stage]
        for (const u of [seller, winner])
          await enqueue(
            l,
            u,
            'stage' + l.stage + '-' + l.updated,
            name,
            'Trạng thái đơn hàng đã thay đổi. Vào Bidora để kiểm tra và xử lý.',
          )
        if (l.due && now >= l.due)
          for (const u of [seller, winner, people.get(users.find((u) => u.admin)?.wallet)])
            await enqueue(
              l,
              u,
              'due' + l.due,
              'Cần kiểm tra đơn hàng',
              'Quá thời hạn xử lý. Đơn đang chờ Admin xác minh.',
            )
      }
    }
    if (mutated) return tick(true)
    if (changed) {
      const previous = await db.incident.findMany({ where: { id: { startsWith: run + ':' } } })
      const current = new Set(incidents.map((i) => i.id))
      for (const ev of previous)
        if (!current.has(ev.id) && lots.some((l) => l.lot === ev.lot))
          await db.incident.delete({ where: { id: ev.id } })
      for (const e of incidents) {
        const prev = previous.find((v) => v.id === e.id)
        if (prev?.kind === e.kind) continue
        await db.incident.upsert({ where: { id: e.id }, create: e, update: e })
        if (e.kind !== 'SUCCESS')
          await enqueue(
            lots.find((l) => l.lot === e.lot),
            users.find((u) => u.id === e.userId),
            'warn' + e.kind,
            'Thông báo vi phạm',
            'Hãy kiểm tra lịch sử vi phạm trong tài khoản.',
          )
      }
      const all = await db.incident.findMany({ orderBy: [{ stamp: 'asc' }, { id: 'asc' }] })
      for (const u of users.filter((u) => !u.admin)) {
        const hist = all.filter((i) => i.userId === u.id)
        const buyUntil = penalty(hist.filter((i) => ['ABSENT', 'DEFAULT'].includes(i.kind)))
        const fake = hist.filter((i) => i.kind === 'FAKE')
        const recheck = !!fake.length && fake.at(-1).stamp > u.restoredAt
        const sellUntil = Math.max(
          shipmentPenalty(u, hist),
          fake.length > 1 ? permanent : fake.length ? fake[0].stamp + 30 * day : 0,
        )
        const reputation = hist.reduce((s, e) => Math.max(0, Math.min(100, s - e.points)), 100)
        const data = { buyUntil, sellUntil, recheck, reputation }
        const currentUser = Object.keys(data).some((k) => data[k] !== u[k])
          ? await db.user.update({ where: { id: u.id }, data })
          : u
        await register(currentUser)
      }
      lastClock = now
      lastBlock = m.block
    }
    if (!changed) return
    for (const msg of await db.mail.findMany({
      where: { sent: false, next: { lte: new Date() }, tries: { lt: 5 } },
      take: 50,
    })) {
      if (msg.id.includes(':remind-') && !reminders.has(msg.id)) {
        await db.mail.delete({ where: { id: msg.id } })
        continue
      }
      try {
        await mail(msg.target, msg.subject, msg.text)
        await db.mail.update({ where: { id: msg.id }, data: { sent: true } })
      } catch {
        await db.mail.update({
          where: { id: msg.id },
          data: { tries: { increment: 1 }, next: new Date(Date.now() + 60000) },
        })
      }
    }
  }
  // Serialize wallet switches with any worker run refreshing on-chain permissions.
  function sync(force = true) {
    return sync.exclusive(() => tick(force))
  }
  sync.exclusive = (fn) => {
    const task = running.then(fn)
    running = task.catch((e) => {
      if (!e.status) console.error('Worker:', e.shortMessage || e.code || e.name)
    })
    return task
  }
  if (!process.env.TEST_MAIL_DIR) {
    const loop = async () => {
      await sync(false).catch(() => {})
      setTimeout(loop, 4000)
    }
    loop()
  }
  return sync
}
