import Advance from './Advance'
import Receipt from './Receipt'
import WalletAccess from './WalletAccess'
import { hasOrder, outcome } from '../shared/orders'

import React, { useState, useEffect } from 'react'
import { api, useApp, eq, money, date, code, Phase, Clock, Empty, Copy, phases } from './core'
import { fileData } from './Security'
import {
  Truck,
  Star,
  ShieldCheck,
  ArrowRight,
  Package,
  CheckCircle2,
  Scale,
  AlertTriangle,
  MapPin,
  RotateCcw,
  Wallet,
} from 'lucide-react'

const labels = {
  confirmLate: 'Xác minh biên nhận đúng hạn',
  address: 'Địa chỉ nhận hàng',
  track: 'Gửi mã vận đơn',
  accept: 'Xác nhận bàn giao',
  deliver: 'Xác nhận giao thành công',
  lost: 'Xác minh thất lạc',
  missing: 'Xác nhận không gửi hàng',
  dispute: 'Mở tranh chấp',
  decide: 'Phân xử',
  extend: 'Gia hạn thêm 48 giờ',
  noReturn: 'Bác hoàn tiền do không trả hàng',
  received: 'Xác nhận đã nhận hàng trả',
  refuse: 'Xác minh từ chối nhận trả',
  cancel: 'Hủy phiên và hoàn cọc',
  pause: 'Tạm dừng phiên',
  resume: 'Duyệt lại và tiếp tục',
  fake: 'Xác minh hàng giả',
  rate: 'Đánh giá người bán',
  appeal: 'Báo cáo đánh giá',
  judge: 'Xử lý đánh giá',
  reply: 'Bổ sung bằng chứng',
  report: 'Tố cáo sau giao dịch',
  compensated: 'Ghi nhận đã bồi thường',
  dismiss: 'Bác tố cáo',
}
const carrierOps = new Set(['accept', 'deliver', 'lost', 'confirmLate', 'received', 'refuse'])
const asMoney = (v) => money(BigInt(v || 0))
function ownsWallet(me, address) {
  return eq(address, me?.wallet) || me?.oldWallets?.some((w) => eq(w.address, address))
}
function orderTask(l, me, now, appeal = false) {
  if (!me || !l) return ''
  const buyer = ownsWallet(me, l.winner)
  const seller = ownsWallet(me, l.seller.wallet)
  const admin = !!me.admin
  if (l.paused) return admin ? 'Đang tạm dừng · Chờ kiểm duyệt' : ''
  if (l.state === 1) {
    if (now >= l.payEnd) return admin ? 'Quá hạn thanh toán' : ''
    return buyer ? 'Cần thanh toán' : ''
  }
  if (l.state !== 2) return ''
  const s = l.stage
  const expired = l.due && now >= l.due
  if (s === 1) {
    if (!l.tracked && !expired && seller) return 'Cần gửi vận đơn'
    if (l.tracked && admin) return 'Chờ xác nhận bàn giao'
    if (expired && admin) return 'Quá hạn gửi hàng'
  }
  if (s === 2 && admin) return 'Cập nhật giao hàng'
  if (s === 3 && !expired && buyer) return 'Cần đồng kiểm'
  if (s === 4 && admin) return 'Cần phân xử'
  if (s === 5) {
    if (!l.returnTracked && !expired && buyer) return 'Cần gửi trả hàng'
    if ((l.returnTracked || expired) && admin) return 'Xử lý trả hàng'
  }
  if (s === 6 && admin) return 'Xác nhận hàng trả'
  if (appeal && admin) return 'Xử lý khiếu nại đánh giá'
  return ''
}
function roleGuidance(l, now, { buyer, seller, admin }) {
  if (l.state === 3)
    return {
      mine: false,
      who: 'Phiên đã đóng do bỏ cọc',
      detail: 'Người thắng không thanh toán đúng hạn nên đã mất tiền cọc vào quỹ sàn.',
    }
  if (l.paused)
    return {
      mine: !!admin,
      who: admin ? 'Đến lượt Admin · Kiểm duyệt tạm dừng' : 'Đang chờ Admin kiểm duyệt',
      detail:
        'Phiên đang tạm dừng tối đa 48 giờ. Quá 48 giờ không mở lại, hệ thống tự hủy và hoàn cọc.',
    }
  if (l.state === 1) {
    if (now >= l.payEnd)
      return {
        mine: !!admin,
        who: 'Đã hết hạn thanh toán',
        detail: 'Hệ thống sẽ thu tiền cọc phạt và đóng đơn do người thắng quá hạn thanh toán.',
      }
    if (buyer)
      return {
        mine: true,
        who: 'Đến lượt bạn · Thanh toán để nhận hàng',
        detail:
          'Nhập địa chỉ nhận hàng và thanh toán phần còn lại trước ' +
          date(l.payEnd) +
          '. Quá hạn bạn sẽ mất tiền cọc và bị hạn chế đấu giá.',
      }
    return {
      mine: false,
      who: 'Đang chờ người thắng thanh toán',
      detail:
        'Hạn chót ' +
        date(l.payEnd) +
        '. Nếu quá hạn, người thắng mất cọc và người bán có thể mở đấu giá lại.',
    }
  }
  const s = l.stage
  const expired = l.due && now >= l.due
  if (s === 1) {
    if (!l.tracked) {
      if (expired)
        return {
          mine: !!admin,
          who: admin ? 'Đến lượt Admin · Xử lý quá hạn gửi hàng' : 'Người bán đã quá hạn gửi hàng',
          detail:
            'Quá 72 giờ chưa có mã vận đơn. Hệ thống/Admin xác nhận để hoàn 100% cho người mua và trừ 20 điểm uy tín người bán.',
        }
      if (seller)
        return {
          mine: true,
          who: 'Đến lượt bạn · Đóng gói & nhập mã vận đơn (72h)',
          detail:
            'Gửi mã vận đơn và địa chỉ nhận trả hàng trước ' +
            date(l.due) +
            '. Quá hạn hệ thống tự hoàn 100% cho người mua và trừ 20 điểm uy tín.',
        }
      return {
        mine: false,
        who: 'Đang chờ người bán gửi hàng',
        detail:
          'Tiền đang giữ hộ an toàn trên hợp đồng. Hạn gửi vận đơn: ' +
          date(l.due) +
          ' (quá hạn người mua được hoàn 100%).',
      }
    }
    return {
      mine: !!admin,
      who: admin
        ? 'Đến lượt Admin (Vận chuyển) · Xác nhận bàn giao'
        : 'Đang chờ đơn vị vận chuyển nhận kiện hàng',
      detail:
        'Người bán đã tạo mã vận đơn. Bấm "Xác nhận bàn giao" khi hãng vận chuyển tiếp nhận kiện hàng.',
    }
  }
  if (s === 2)
    return {
      mine: !!admin,
      who: admin
        ? 'Đến lượt Admin (Vận chuyển) · Cập nhật trạng thái giao'
        : 'Kiện hàng đang trên đường giao',
      detail:
        'Thời hạn vận chuyển tối đa đến ' +
        date(l.due) +
        '. Hợp đồng tiếp tục giữ hộ toàn bộ tiền cho đến khi giao xong.',
    }
  if (s === 3) {
    if (buyer && !expired)
      return {
        mine: true,
        who: 'Đến lượt bạn · Kiểm tra hàng & xác nhận giải ngân (48h)',
        detail:
          'Kiểm tra hàng trước ' +
          date(l.due) +
          '. Nếu hàng đúng mô tả hãy bấm giải ngân; nếu lỗi hãy Mở tranh chấp kèm ảnh. Hết 48h không khiếu nại, hợp đồng tự động giải ngân cho người bán.',
      }
    return {
      mine: false,
      who: expired ? 'Đang tự động giải ngân sau 48h đồng kiểm' : 'Đang chờ người mua đồng kiểm (48h)',
      detail:
        'Hạn đồng kiểm: ' +
        date(l.due) +
        '. Nếu không phát sinh tranh chấp, hợp đồng tự giải ngân 98% cho người bán.',
    }
  }
  if (s === 4)
    return {
      mine: !!admin,
      who: admin ? 'Đến lượt Admin (Trọng tài) · Phân xử tranh chấp' : 'Đang chờ Admin phân xử',
      detail:
        'Tiền đang khóa để phân xử (hạn tham chiếu ' +
        date(l.due) +
        '). Người mua và người bán có thể bấm "Bổ sung bằng chứng" bên dưới.',
    }
  if (s === 5) {
    if (!l.returnTracked && !expired) {
      if (buyer)
        return {
          mine: true,
          who: 'Đến lượt bạn · Gửi trả hàng & nhập vận đơn (72h)',
          detail:
            'Gửi hàng về địa chỉ nhận trả của người bán và nhập mã vận đơn trước ' +
            date(l.due) +
            '. Quá hạn không gửi trả có thể bị bác yêu cầu hoàn tiền.',
        }
      return {
        mine: false,
        who: 'Đang chờ người mua gửi trả hàng',
        detail: 'Hạn người mua nhập mã vận đơn trả hàng: ' + date(l.due) + '.',
      }
    }
    return {
      mine: !!admin,
      who: admin
        ? 'Đến lượt Admin · Xác nhận bàn giao hoặc xử lý hạn trả hàng'
        : 'Đang chờ kiểm tra vận đơn trả hàng',
      detail: l.returnTracked
        ? 'Người mua đã nhập vận đơn trả. Admin xác nhận bàn giao khi đơn vị vận chuyển nhận kiện.'
        : 'Đã quá hạn 72 giờ gửi trả hàng — chờ Admin gia hạn, xác minh biên nhận muộn hoặc bác hoàn tiền.',
    }
  }
  if (s === 6)
    return {
      mine: !!admin,
      who: admin
        ? 'Đến lượt Admin (Vận chuyển) · Xác nhận kiện hàng hoàn về'
        : 'Kiện hàng trả đang vận chuyển về người bán',
      detail:
        'Sau khi xác nhận người bán đã nhận lại hàng (hoặc từ chối nhận / thất lạc), hợp đồng sẽ hoàn 100% cho người mua.',
    }
  if (s === 7) {
    const label = phases[outcome(l)]
    return {
      mine: false,
      done: !BigInt(l.refund),
      who: 'Đã quyết toán xong · ' + label,
      detail: BigInt(l.refund)
        ? 'Hợp đồng đã phân bổ tiền hoàn theo kết quả xử lý. Kiểm tra thẻ Quyết toán để rút số dư về ví.'
        : 'Hợp đồng đã phân bổ 98% cho người bán và 2% phí sàn. Người bán có thể rút tiền về ví VNĐ.',
    }
  }
  return null
}
function OrderStepper({ l }) {
  const s = l.stage
  const refund = BigInt(l.refund || 0)
  const inException = (s >= 4 && s <= 6) || (s === 7 && refund > 0n)
  const hasReturn = s === 5 || s === 6 || l.returnTracked
  const mainStep =
    l.state === 1 || l.state === 3
      ? 1
      : s === 1
        ? 2
        : s === 2
          ? 3
          : s === 3
            ? 4
            : s === 7 && refund === 0n
              ? 6
              : l.fault === 20
                ? 2
                : l.previous
                  ? l.previous + 1
                  : l.returnTracked
                    ? 4
                    : l.tracked
                      ? 3
                      : 2
  const hadDispute =
    (s >= 4 && s <= 6) || l.previous > 0 || (s === 7 && refund > 0n && l.fault !== 20 && l.resolution !== '4')
  const steps = [
    ['Thanh toán', 'Giữ hộ 100%'],
    ['Gửi hàng', 'Hạn 72 giờ'],
    ['Vận chuyển', 'Tối đa 7 ngày'],
    ['Đồng kiểm', '48h tự giải ngân'],
    ['Quyết toán', s === 7 ? phases[outcome(l)] : '98% bán · 2% phí'],
  ]
  return (
    <section className="panel stepperBox stack compact" aria-label="Tiến trình đơn hàng">
      <div className="stepperTrack">
        {steps.map(([title, sub], idx) => {
          const n = idx + 1
          const failedHere =
            (n === 1 && l.state === 3) || (n === 2 && s === 7 && l.fault === 20)
          const branchedHere = inException && s !== 7 && n === mainStep
          const done =
            s === 7
              ? n === 1 || (n === 5 && true) || (!failedHere && n < mainStep)
              : n < mainStep
          const active = !done && !failedHere && (s === 7 ? n === 5 : n === mainStep)
          const cls = failedHere
            ? 'stepFault'
            : branchedHere
              ? 'stepBranch'
              : done
                ? 'stepDone'
                : active
                  ? 'stepActive'
                  : ''
          return (
            <div className={'stepNode ' + cls} key={title} aria-current={active ? 'step' : undefined}>
              <div className="stepCircle">{done && !failedHere ? '✓' : n}</div>
              <div className="stepLabel">
                <b>{title}</b>
                <small>{sub}</small>
              </div>
            </div>
          )
        })}
      </div>
      {inException && (
        <div className="exceptionTrack">
          <span className="row exceptionTitle">
            <RotateCcw size={15} aria-hidden="true" />
            <b>Nhánh xử lý ngoại lệ / hoàn tiền:</b>
          </span>
          <div className="exceptionSteps">
            {hadDispute ? (
              <span className={'exChip ' + (s === 4 ? 'exActive' : 'exDone')}>
                1. Phân xử tranh chấp
              </span>
            ) : (
              <span className="exChip exDone">
                {l.fault === 20 ? 'Quá hạn 72h chưa gửi hàng' : 'Xác minh thất lạc vận chuyển'}
              </span>
            )}
            {hasReturn && (
              <>
                <span aria-hidden="true">→</span>
                <span
                  className={
                    'exChip ' + (s === 5 ? 'exActive' : s > 5 ? 'exDone' : '')
                  }
                >
                  2. Người mua gửi trả (72h)
                </span>
                <span aria-hidden="true">→</span>
                <span
                  className={
                    'exChip ' + (s === 6 ? 'exActive' : s === 7 ? 'exDone' : '')
                  }
                >
                  3. Vận chuyển hoàn về
                </span>
              </>
            )}
            <span aria-hidden="true">→</span>
            <span className={'exChip ' + (s === 7 ? 'exDone' : '')}>
              {s === 7 ? phases[outcome(l)] : 'Kết quả hoàn tiền'}
            </span>
          </div>
        </div>
      )}
    </section>
  )
}
function ShippingCard({ records, l }) {
  if (!records?.length) return null
  const addrRec = records.findLast((r) => r.kind === 'address')
  const tracks = records.filter((r) => r.kind === 'track')
  const firstTrack = tracks[0]
  let outboundCarrier = ''
  let returnAddr = ''
  if (firstTrack) {
    const marker = ' · Nơi nhận hàng trả: '
    const idx = firstTrack.note.indexOf(marker)
    if (idx >= 0) {
      outboundCarrier = firstTrack.note.slice(0, idx)
      returnAddr = firstTrack.note.slice(idx + marker.length)
    } else {
      outboundCarrier = firstTrack.note
    }
  }
  const returnTrack = tracks.length > 1 ? tracks.at(-1) : !returnAddr && l.returnTracked ? firstTrack : null
  if (!addrRec && !outboundCarrier && !returnAddr && !returnTrack) return null
  return (
    <div className="shippingCard stack compact">
      <b className="row">
        <MapPin size={16} aria-hidden="true" /> Thông tin giao nhận
      </b>
      <div className="shippingGrid">
        {addrRec && (
          <div>
            <small>Người nhận & Địa chỉ giao</small>
            <b>{addrRec.note}</b>
          </div>
        )}
        {outboundCarrier && (
          <div>
            <small>Vận đơn chiều giao</small>
            <b>{outboundCarrier}</b>
          </div>
        )}
        {returnAddr && (
          <div className={l.stage === 5 ? 'highlightReturn' : ''}>
            <small>Địa chỉ nhận hàng trả (của người bán)</small>
            <b>{returnAddr}</b>
          </div>
        )}
        {returnTrack && returnTrack !== firstTrack && (
          <div>
            <small>Vận đơn chiều hoàn trả</small>
            <b>{returnTrack.note}</b>
          </div>
        )}
      </div>
    </div>
  )
}
function useData(path, tick) {
  const [data, set] = useState(null)
  useEffect(() => {
    if (!path) return
    let live = true
    const update = () =>
      api(path)
        .then((v) => {
          if (live) set(v)
        })
        .catch(() => {
          if (live) set(null)
        })
    update()
    const t = setInterval(() => {
      if (!document.hidden) update()
    }, 10000)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [path, tick])
  return data
}
export function canViewOrder(l, me) {
  return hasOrder(l) && !!me && (me.admin || ownsWallet(me, l.seller.wallet) || ownsWallet(me, l.winner))
}

export function OrderPage() {
  const { me, lots, param, go, now, act, tx, busy } = useApp()
  const l = lots.find((x) => x.lot === Number(param))
  const back = (
    <button className="row back" onClick={() => go('account/orders')}>
      ← Đơn hàng
    </button>
  )
  if (!l || !canViewOrder(l, me))
    return (
      <section className="stack">
        {back}
        <Empty>Đơn hàng không tồn tại, đã hủy hoặc bạn không có quyền truy cập.</Empty>
      </section>
    )
  const buyer = ownsWallet(me, l.winner)
  const seller = ownsWallet(me, l.seller.wallet)
  const guide = roleGuidance(l, now, { buyer, seller, admin: me.admin })
  return (
    <section className="stack">
      {back}
      <OrderStepper l={l} />
      <div className="detail">
        <div className="stack">
          <section className="panel stack">
            <small>Đơn hàng {code(l.lot)}</small>
            <h1>{l.title}</h1>
            <div className="between">
              <span>Người bán</span>
              <b>{l.seller.name}</b>
            </div>
            <div className="between">
              <span>Giá trúng</span>
              <b>{money(l.best)} VNĐ</b>
            </div>
            <div className="between">
              <span>Đã cọc</span>
              <b>{money(l.deposit)} VNĐ</b>
            </div>
            <button className="btn light" onClick={() => go('lot/' + l.lot)}>
              Xem kết quả đấu giá
            </button>
          </section>
          {l.stage > 0 && <Receipt l={l} />}
        </div>
        <div className="stack panel">
          <div className="between">
            <Phase l={l} />
            {l.state !== 3 && <Clock l={l} />}
          </div>
          {guide && (
            <div
              className={
                'actionCallout stack compact ' +
                (guide.mine ? 'calloutMine' : guide.done ? 'calloutDone' : '')
              }
            >
              <b className="row">
                {guide.mine ? (
                  <AlertTriangle size={16} aria-hidden="true" />
                ) : (
                  <Package size={16} aria-hidden="true" />
                )}
                {guide.who}
              </b>
              <p>{guide.detail}</p>
            </div>
          )}
          {l.state === 3 ? (
            <p className="notice">Hết hạn thanh toán. Người thắng mất cọc.</p>
          ) : (
            <>
              {l.paused ? (
                <p className="notice">Đơn đang tạm dừng để kiểm duyệt.</p>
              ) : (
                l.state === 1 && (
                  <>
                    <div className="between">
                      <span>Hạn thanh toán</span>
                      <b>{date(l.payEnd)}</b>
                    </div>
                    {now >= l.payEnd ? (
                      <p>Đang xử lý quá hạn thanh toán.</p>
                    ) : buyer ? (
                      <>
                        <WalletAccess />
                        <Purchase l={l} />
                      </>
                    ) : (
                      <p>Đang chờ người thắng nhập địa chỉ và thanh toán.</p>
                    )}
                  </>
                )
              )}
              <Order key={l.stage} l={l} />
              {me.admin && (l.paused || l.due > now || (l.state === 1 && l.payEnd > now)) && (
                <Advance l={l} />
              )}
              {l.stage === 0 && BigInt(me.balance) > 0n && (
                <button
                  className="btn dark"
                  disabled={busy}
                  onClick={() => act(() => tx('withdraw'), 'Đã rút tiền về ví')}
                >
                  Rút {money(me.balance)} VNĐ về ví
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  )
}
export function Inbox() {
  const { lots, go, block, now, me } = useApp()
  const data = useData('inbox', block)
  if (!data?.length)
    return <Empty>Chưa có đơn hàng. Đơn sẽ xuất hiện sau khi chốt phiên có người thắng.</Empty>
  return (
    <section className="panel stack">
      {data.map((item) => {
        const l = lots.find((l) => l.lot === item.lot)
        if (!l) return null
        const task = orderTask(l, me, now, item.appeal)
        return (
          <button key={l.id} className="orderRow" onClick={() => go('order/' + l.lot)}>
            <img src={l.image} alt="" />
            <span>
              <b className="row orderTitleRow">
                <span>
                  {code(l.lot)} · {l.title}
                </span>
                {task && <span className="actionBadge">{task}</span>}
              </b>
              <small>
                {l.state === 1
                  ? l.paused
                    ? 'Tạm dừng'
                    : 'Hạn thanh toán · ' + date(l.payEnd)
                  : l.state === 3
                    ? 'Bỏ cọc'
                    : item.appeal
                      ? 'Khiếu nại đánh giá'
                      : l.stage === 7 &&
                          !['report', 'compensated', 'dismiss', 'rate'].includes(item.last?.kind)
                        ? 'Đã phân bổ tiền'
                        : labels[item.last?.kind] || 'Chi tiết giao dịch'}{' '}
                {l.due > 0 && (now >= l.due ? ' · Cần xử lý' : ' · ' + date(l.due))}
              </small>
            </span>
            <Phase l={l} />
            <ArrowRight size={17} />
          </button>
        )
      })}
    </section>
  )
}
export function Reputation({ l }) {
  const { block, busy } = useApp()
  const d = useData('seller/' + l.lot, block + ':' + busy)
  if (!d) return null
  const count = d.ratings.length
  return (
    <section className="panel stack">
      <div className="between">
        <h3>{l.seller.name}</h3>
        <b className="row">
          <ShieldCheck size={17} />
          {d.score}/100
        </b>
      </div>
      <div className="between">
        <b className="row">
          <Star color="#e9470e" size={18} />
          {count
            ? (d.ratings.reduce((s, r) => s + r.stars, 0) / count).toFixed(1) +
              ' / 5 · ' +
              count +
              ' lượt'
            : 'Chưa có đánh giá'}
        </b>
        <small>{d.completed ? d.completed + ' đơn bán thành công' : 'Chưa bán thành công'}</small>
      </div>
      {count > 0 && (
        <details>
          <summary>Nhận xét từ người mua</summary>
          {d.ratings.map((r, i) => (
            <div key={i} className="review">
              <b>{'★'.repeat(r.stars)}</b> · {date(r.stamp)}
              <p>{r.review}</p>
            </div>
          ))}
        </details>
      )}
    </section>
  )
}

export function Purchase({ l }) {
  const { act, tx, busy } = useApp()
  const due = BigInt(l.best)
  return (
    <form
      className="stack compact"
      onSubmit={(e) => {
        e.preventDefault()
        const form = Object.fromEntries(new FormData(e.currentTarget))
        act(async () => {
          const { proof } = await api('orders/' + l.lot, {
            kind: 'address',
            note: [form.name.trim(), form.phone, form.address.trim()].join(' · '),
          })
          await tx('pay', l.lot, proof, { vnd: due - BigInt(l.deposit) })
        }, 'Đã thanh toán vào hợp đồng')
      }}
    >
      <h3>Thông tin giao hàng</h3>
      <label>
        Người nhận
        <input required name="name" minLength={2} />
      </label>
      <label>
        Điện thoại
        <input required name="phone" pattern="[0-9]{9,12}" />
      </label>
      <label>
        Địa chỉ nhận hàng
        <input required name="address" minLength={6} maxLength={300} />
      </label>
      <p>
        Dùng dữ liệu giả lập. Cước vận chuyển thanh toán riêng. Hợp đồng giữ tiền đến khi hoàn tất
        đơn.
      </p>
      <button className="btn primary" disabled={busy}>
        Thanh toán {money(due - BigInt(l.deposit))} VNĐ
      </button>
    </form>
  )
}

function DecidePreview({ best, amount, previous, fake }) {
  const valid = /^(0|[1-9]\d{0,14})$/.test(amount) && BigInt(amount) <= best
  if (!valid) return null
  const back = BigInt(amount)
  if (previous !== 3 && back > 0n && back !== best)
    return (
      <p className="notice">
        Đơn chưa giao tới người mua: chỉ được chọn 0 VNĐ (tiếp tục đơn) hoặc {money(best)} VNĐ (hoàn
        đủ).
      </p>
    )
  const net = best - back
  const fee = net / 50n
  const sellerGets = net - fee
  const nextText =
    back === 0n && previous !== 3
      ? 'Đơn quay lại bước trước tranh chấp để tiếp tục giao hàng · Không trừ điểm uy tín.'
      : back === 0n
        ? 'Đóng đơn ngay · Giải ngân cho người bán · Không trừ điểm uy tín.'
        : back === best && previous === 3
          ? 'Chuyển sang bước "Chờ trả hàng (72h)" · Chưa giải ngân cho đến khi xác nhận hàng trả.'
          : 'Đóng đơn ngay · Phân bổ tiền theo tỷ lệ dưới đây · Trừ 15 điểm uy tín người bán.'
  return (
    <div className="decidePreview stack compact">
      <b>Xem trước kết quả phán quyết{fake ? ' (Hàng giả · Bắt buộc hoàn đủ)' : ''}</b>
      <div className="decideFigures">
        <div>
          <small>Hoàn người mua</small>
          <b>{money(back)} VNĐ</b>
        </div>
        <div>
          <small>Người bán nhận</small>
          <b>{money(sellerGets)} VNĐ</b>
        </div>
        <div>
          <small>Phí sàn (2%)</small>
          <b>{money(fee)} VNĐ</b>
        </div>
      </div>
      <small>{nextText}</small>
    </div>
  )
}

export function Order({ l }) {
  const { me, now, block, act, busy, tx } = useApp()
  const [action, choose] = useState(''),
    [revision, revise] = useState(0),
    [decideAmount, setDecideAmount] = useState(l.fake ? l.best : '')
  const seller = ownsWallet(me, l.seller.wallet),
    buyer = ownsWallet(me, l.winner),
    admin = me?.admin
  const path = 'orders/' + l.lot
  const allowed = me && !l.legacy && (admin || seller || buyer)
  const data = useData(allowed ? path : null, block + ':' + revision)
  if (!allowed || !data) return null
  const s = l.stage,
    expired = l.due && now >= l.due
  const options = []
  if (admin && l.state < 2) {
    if (!l.paused || now < l.paused + 172800)
      options.push(l.paused ? 'resume' : 'pause', 'cancel', 'fake')
  }
  if (
    (s === 1 && seller && !l.tracked && !expired) ||
    (s === 5 && buyer && !l.returnTracked && !expired)
  )
    options.push('track')
  if (admin) {
    if ((s === 1 && l.tracked) || (s === 5 && l.returnTracked)) options.push('accept')
    if (s === 1 && expired) options.push('missing')
    if (s === 2) options.push('deliver', 'lost')
    if (s === 4) options.push('decide')
    if (s === 5 && expired) {
      if (!l.returnTracked) options.push('confirmLate')
      if (!l.extended) options.push('extend')
      options.push('noReturn')
    }
    if (s === 6) options.push('received', 'refuse', 'lost')
    if ([4, 7].includes(s) && !l.fake) options.push('fake')
    if (s === 7 && data.records.some((r) => r.kind === 'report'))
      options.push(l.fake ? 'compensated' : 'dismiss')
    if (data.rating?.appeal && !data.rating?.decision) options.push('judge')
  }
  if ((buyer && s === 3 && !expired) || (admin && s >= 1 && s <= 3)) options.push('dispute')
  if (s >= 4 && s <= 6) options.push('reply')
  if (s === 7 && buyer) {
    if (!data.rating) options.push('rate')
    options.push('report')
  }
  if (seller && data.rating && !data.rating.appeal && now <= data.rating.stamp + 604800)
    options.push('appeal')
  if (!options.length && !s && !data.records.length) return null
  const pickAction = (k) => {
    const next = action === k ? '' : k
    choose(next)
    if (next === 'decide') setDecideAmount(l.fake ? l.best : '0')
  }
  const submit = (e) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    act(async () => {
      const body = { note: f.get('note'), kind: action }
      if (action === 'track' && seller) body.returnAddress = f.get('returnAddress')
      if (action === 'decide') body.amount = l.fake ? l.best : decideAmount.trim()
      if (action === 'rate') body.stars = Number(f.get('stars'))
      if (action === 'judge') body.hide = f.get('hide') === 'yes'
      if (f.get('file')?.size) body.image = await fileData(f.get('file'))
      if (
        [
          'fake',
          'cancel',
          'decide',
          'noReturn',
          'missing',
          'refuse',
          'lost',
          'received',
          'deliver',
        ].includes(action) &&
        !confirm('Xác nhận thao tác “' + labels[action] + '” cho phiên ' + code(l.lot) + '?')
      )
        return false
      await api(path, body)
      choose('')
      revise((n) => n + 1)
    }, 'Đã cập nhật hồ sơ')
  }
  const net = BigInt(l.best) - BigInt(l.refund)
  const bestVal = BigInt(l.best)
  const imgRequired =
    ['refuse', 'lost', 'confirmLate', 'compensated', 'report'].includes(action) ||
    (action === 'dispute' && buyer)
  const carrierList = admin ? options.filter((k) => carrierOps.has(k)) : []
  const platformList = admin ? options.filter((k) => !carrierOps.has(k)) : options
  const presets = l.fake
    ? [['100% · Hoàn đủ (Hàng giả)', String(bestVal)]]
    : l.previous !== 3
      ? [
          ['0% · Bác & tiếp tục giao', '0'],
          ['100% · Hoàn đủ', String(bestVal)],
        ]
      : [
          ['0% · Bác khiếu nại', '0'],
          ['20% · Hoàn một phần', String((bestVal * 20n) / 100n)],
          ['50% · Hoàn một nửa', String(bestVal / 2n)],
          ['100% · Trả hàng & hoàn đủ', String(bestVal)],
        ]
  return (
    <section className="orderPane stack">
      <h3 className="row">
        <Truck size={19} aria-hidden="true" />
        {s ? 'Theo dõi & Thao tác đơn hàng' : 'Kiểm duyệt phiên'}
      </h3>
      {l.fake && (
        <p className="notice">
          Admin đã xác minh hàng giả.{' '}
          {s === 7
            ? 'Yêu cầu người bán bồi thường nếu chưa hoàn tiền.'
            : 'Xử lý theo quy trình hoàn tiền.'}
        </p>
      )}
      {l.due > 0 && (
        <p className={expired ? 'notice' : 'times'}>
          {expired ? ([2, 6].includes(s) ? 'Chờ tra soát' : 'Đang chờ xử lý') : 'Hạn tiếp theo'} ·{' '}
          {date(l.due)}
        </p>
      )}
      {s === 7 && (
        <div className={BigInt(l.refund) ? 'notice' : 'success'}>
          Hoàn {asMoney(l.refund)} VNĐ · Phí {money(net / 50n)} VNĐ · Người bán{' '}
          {money(net - net / 50n)} VNĐ
        </div>
      )}
      {s === 3 && buyer && !expired && (
        <button
          disabled={busy}
          className="btn primary"
          onClick={() => {
            if (confirm('Đã kiểm tra hàng? Thao tác này sẽ giải ngân ngay.'))
              act(() => tx('receiveGoods', l.lot), 'Đã giải ngân')
          }}
        >
          <CheckCircle2 size={18} aria-hidden="true" />
          Đã nhận và đồng ý giải ngân
        </button>
      )}
      {data.stats && (
        <small>
          Người mua · {data.stats.completed} đơn thành công · {data.stats.violations} vi phạm ·{' '}
          {data.stats.until > now ? 'Bị hạn chế' : 'Đang hoạt động'}
        </small>
      )}

      <ShippingCard records={data.records} l={l} />

      {admin ? (
        <div className="adminGroups stack compact">
          {carrierList.length > 0 && (
            <div className="opGroup stack compact">
              <small className="row opTitle">
                <Truck size={15} aria-hidden="true" /> Mô phỏng Đơn vị vận chuyển
              </small>
              <div className="options">
                {carrierList.map((k) => (
                  <button
                    key={k}
                    className={'btn ' + (k === action ? 'dark' : 'light')}
                    onClick={() => pickAction(k)}
                  >
                    {labels[k]}
                  </button>
                ))}
              </div>
            </div>
          )}
          {platformList.length > 0 && (
            <div className="opGroup stack compact">
              <small className="row opTitle">
                <Scale size={15} aria-hidden="true" /> Trọng tài & Kiểm duyệt sàn
              </small>
              <div className="options">
                {platformList.map((k) => (
                  <button
                    key={k}
                    className={'btn ' + (k === action ? 'dark' : 'light')}
                    onClick={() => pickAction(k)}
                  >
                    {labels[k]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        options.length > 0 && (
          <div className="options">
            {options.map((k) => (
              <button
                key={k}
                className={'btn ' + (k === action ? 'dark' : 'light')}
                onClick={() => pickAction(k)}
              >
                {labels[k]}
              </button>
            ))}
          </div>
        )
      )}

      {options.includes(action) && (
        <form className="stack compact opForm" key={action} onSubmit={submit}>
          {action === 'track' && seller && (
            <label>
              Địa chỉ nhận hàng trả nếu phát sinh khiếu nại
              <input required name="returnAddress" minLength={6} maxLength={300} />
            </label>
          )}
          {action === 'decide' && (
            <>
              <div className="stack compact">
                <small>Chọn nhanh mức phán quyết</small>
                <div className="chips">
                  {presets.map(([text, val]) => (
                    <button
                      type="button"
                      key={text}
                      className={decideAmount === val ? 'active' : ''}
                      onClick={() => setDecideAmount(val)}
                    >
                      {text}
                    </button>
                  ))}
                </div>
              </div>
              {l.previous !== 3 && (
                <p>
                  Đơn chưa giao tới người mua: chọn 0 để tiếp tục giao hoặc hoàn đủ nếu đã dừng
                  giao. {l.previous === 2 && 'Đính kèm biên nhận thu hồi kiện hàng để hoàn đủ.'}
                </p>
              )}
              <label>
                Số VNĐ hoàn cho người mua (tối đa {asMoney(l.best)} VNĐ)
                <input
                  name="amount"
                  required
                  value={l.fake ? l.best : decideAmount}
                  onChange={(e) => setDecideAmount(e.target.value)}
                  readOnly={l.fake}
                  inputMode="numeric"
                />
              </label>
              <DecidePreview
                best={bestVal}
                amount={l.fake ? l.best : decideAmount.trim()}
                previous={l.previous}
                fake={l.fake}
              />
            </>
          )}
          {action === 'rate' && (
            <select name="stars">
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} sao
                </option>
              ))}
            </select>
          )}
          {action === 'judge' && (
            <select name="hide">
              <option value="no">Giữ đánh giá</option>
              <option value="yes">Ẩn đánh giá</option>
            </select>
          )}
          <label>
            {action === 'track' ? 'Hãng vận chuyển và mã vận đơn' : 'Nội dung và lý do'}
            <textarea name="note" required minLength={3} maxLength={1500} />
          </label>
          <label>
            Ảnh minh họa {imgRequired ? '· Bắt buộc' : '· Tùy chọn'}
            <input
              type="file"
              name="file"
              accept="image/png,image/jpeg,image/webp"
              required={imgRequired}
            />
          </label>
          <button className="btn primary" disabled={busy}>
            {labels[action]}
          </button>
        </form>
      )}

      {data.rating && (
        <div className="review">
          <b>Đánh giá {'★'.repeat(data.rating.stars)} ({data.rating.stars}/5)</b>
          <p>{data.rating.review}</p>
          {data.rating.decision && <small>Kết luận sàn: {data.rating.decision}</small>}
        </div>
      )}

      {data.records.length > 0 && (
        <div className="stack compact">
          <b>Nhật ký vận hành & chứng từ</b>
          <div className="timeline">
            {data.records.map((r) => (
              <div key={r.id}>
                <b>{labels[r.kind]}</b>
                <small>{date(r.stamp)}</small>
                <p>{r.note}</p>
                {r.image && (
                  <details>
                    <summary>Ảnh bằng chứng</summary>
                    <img src={r.image} alt="Chứng từ" />
                  </details>
                )}
                {r.tx !== 'local' && <Copy value={r.tx} />}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
