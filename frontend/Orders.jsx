import { parseEther } from 'ethers'
import React, { useState, useEffect } from 'react'
import { api, useApp, eq, eth, date, code, Phase, Empty, Copy } from './core'
import { fileData } from './Security'
import { Truck, Star, ShieldCheck, ArrowRight } from 'lucide-react'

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
const asEth = (v) => eth(BigInt(v || 0))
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
export function Inbox() {
  const { lots, go, block, now } = useApp()
  const data = useData('inbox', block)
  if (!data?.length) return <Empty>Chưa có đơn hàng hoặc phiên cần xử lý.</Empty>
  return (
    <section className="panel stack">
      {data.map((item) => {
        const l = lots.find((l) => l.lot === item.lot)
        if (!l) return null
        return (
          <button key={l.id} className="orderRow" onClick={() => go('lot/' + l.lot)}>
            <img src={l.image} alt="" />
            <span>
              <b>
                {code(l.lot)} · {l.title}
              </b>
              <small>
                {item.appeal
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
          await tx('pay', l.lot, proof, { value: due - parseEther(l.deposit) })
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
        Thanh toán {eth(due - parseEther(l.deposit))} ETH
      </button>
    </form>
  )
}

export function Order({ l }) {
  const { me, now, block, act, busy, tx } = useApp()
  const [action, choose] = useState(''),
    [revision, revise] = useState(0)
  const owns = (address) =>
    eq(address, me?.wallet) || me?.oldWallets.some((w) => eq(w.address, address))
  const seller = owns(l.seller.wallet),
    buyer = owns(l.winner),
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
  const submit = (e) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    act(async () => {
      const body = { note: f.get('note'), kind: action }
      if (action === 'track' && seller) body.returnAddress = f.get('returnAddress')
      if (action === 'decide') body.amount = f.get('amount')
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
  const help = [
    '',
    'Người bán nhập hãng và mã vận đơn trong 72 giờ.',
    'Admin mô phỏng đơn vị vận chuyển.',
    'Người mua có 48 giờ để kiểm tra trước khi tự giải ngân.',
    'Tiền đang bị khóa để Admin phân xử.',
    'Người mua gửi trả và nhập mã vận đơn.',
    'Đợi Admin xác minh hàng trả về.',
    'Đã phân bổ số tiền trong hợp đồng.',
  ]
  const imgRequired =
    ['refuse', 'lost', 'confirmLate', 'compensated', 'report'].includes(action) ||
    (action === 'dispute' && buyer)
  return (
    <section className="orderPane stack">
      <h3 className="row">
        <Truck size={19} />
        {s ? 'Theo dõi đơn hàng' : 'Kiểm duyệt phiên'}
      </h3>
      {s > 0 && <p>{help[s]}</p>}
      {s === 5 && (
        <p>
          Xem nơi nhận hàng trả trong mục Gửi mã vận đơn bên dưới. Nhập mã vận đơn sau khi gửi.
          Người bán chịu phí khi giao sai hoặc hàng lỗi.
        </p>
      )}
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
          Hoàn {asEth(l.refund)} ETH · Phí {eth(net / 50n)} ETH · Người bán {eth(net - net / 50n)}{' '}
          ETH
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
          Đã nhận và đồng ý giải ngân
        </button>
      )}
      {data.stats && (
        <small>
          Người mua · {data.stats.completed} đơn thành công · {data.stats.violations} vi phạm ·{' '}
          {data.stats.until > now ? 'Bị hạn chế' : 'Đang hoạt động'}
        </small>
      )}
      {data.records.length > 0 && (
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
      )}
      {data.rating && (
        <p>
          Đánh giá {data.rating.stars}/5 · {data.rating.review}{' '}
          {data.rating.decision && ' · Kết luận: ' + data.rating.decision}
        </p>
      )}
      <div className="options">
        {options.map((k) => (
          <button
            key={k}
            className={'btn ' + (k === action ? 'dark' : 'light')}
            onClick={() => choose(action === k ? '' : k)}
          >
            {labels[k]}
          </button>
        ))}
      </div>
      {options.includes(action) && (
        <form className="stack compact" key={action} onSubmit={submit}>
          {action === 'track' && seller && (
            <label>
              Địa chỉ nhận hàng trả nếu phát sinh khiếu nại
              <input required name="returnAddress" minLength={6} maxLength={300} />
            </label>
          )}
          {action === 'decide' && l.previous !== 3 && (
            <p>
              Đơn chưa giao. Nhập 0 để tiếp tục xử lý đơn hoặc hoàn đủ nếu đã dừng giao.{' '}
              {l.previous === 2 && 'Đính kèm biên nhận thu hồi kiện hàng để hoàn đủ.'}
            </p>
          )}
          {action === 'decide' && (
            <label>
              Số ETH hoàn · 0 để bác, {asEth(l.best)} để hoàn đủ
              <input
                name="amount"
                required
                defaultValue={l.fake ? asEth(l.best) : ''}
                readOnly={l.fake}
                inputMode="decimal"
              />
            </label>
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
    </section>
  )
}
