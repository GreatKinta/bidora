import { productImageLimit, imageTooLarge } from '../shared/product-image.js'
import React, { useState, useRef } from 'react'
import { Wallet, Plus, Clock3, ArrowRight } from 'lucide-react'
import { api, useApp, cats, eq, short, code, eth, Empty, Copy } from './core'
import WalletManager from './WalletManager'
import WalletAccess from './WalletAccess'
import { Card } from './Market'
import { Inbox } from './Orders'
import { Security, Violations } from './Security'
import { transact } from './core'
import { totals } from '../shared/orders.js'
import { History } from './Detail'
const labels = {
  OPEN: 'Đã mở phiên',
  PENDING: 'Chờ duyệt',
  RELIST: 'Chờ mở lại',
  REJECTED: 'Từ chối',
  ARCHIVED: 'Mạng cũ',
}
function Row({ row }) {
  const { me, act, tx, go, busy, lots } = useApp()
  const [reason, set] = useState('')
  const pending = ['PENDING', 'RELIST'].includes(row.status)
  const failed = row.status === 'OPEN' && lots.find((l) => l.lot === row.lot)?.state === 3
  const canEdit = !me.admin && !me.rows.some((x) => x.parent === row.id)
  return (
    <div className="record">
      <img src={row.image} alt="" />
      <div className="stack compact">
        <small>
          {row.category} · {labels[row.status]} · v{row.version}
        </small>
        <h3>{row.title}</h3>
        <p>{row.description}</p>
        <div>
          {row.floor} ETH · Cọc {row.deposit} ETH · {row.minutes.replaceAll(',', ' / ')} phút
        </div>
        <div>
          {row.seller.name} · <Copy value={row.seller.wallet} />
        </div>
        {row.reason && <p className="notice">Lý do từ chối · {row.reason}</p>}
      </div>
      <div className="stack compact controls">
        {row.status === 'OPEN' && (
          <button className="btn light" onClick={() => go('lot/' + row.lot)}>
            Xem phiên {code(row.lot)}
          </button>
        )}
        {me.admin && pending && (
          <>
            <button
              className="btn primary"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  const hash = await tx('create', ...row.args)
                  await api('review', { id: row.id, hash })
                }, 'Đã xác nhận mở phiên trên Hardhat')
              }
            >
              {row.status === 'RELIST' ? 'Xác nhận mở lại' : 'Duyệt và mở phiên'}
            </button>
            <input
              aria-label="Lý do từ chối"
              placeholder="Lý do từ chối"
              value={reason}
              onChange={(e) => set(e.target.value)}
            />
            <button
              className="btn light"
              disabled={reason.trim().length < 3 || busy}
              onClick={() => act(() => api('review', { id: row.id, reason }), 'Đã từ chối')}
            >
              Từ chối
            </button>
          </>
        )}
        {canEdit && failed && (
          <button
            className="btn primary"
            onClick={() =>
              act(() => api('listings', { parent: row.id, reuse: true }), 'Đã gửi yêu cầu mở lại')
            }
          >
            Đề nghị đấu giá lại
          </button>
        )}
        {canEdit && (failed || ['REJECTED', 'ARCHIVED'].includes(row.status)) && (
          <button className="btn light" onClick={() => go('sell/' + row.id)}>
            Sửa và gửi duyệt lại
          </button>
        )}
      </div>
    </div>
  )
}
export function Account() {
  const { me, local, link, go, act, tx, lots, events, busy, block, penalties, fees } = useApp()
  const { config, param, now } = useApp()
  const [tab, set] = useState(
    param === 'wallet' && !me.admin
      ? 'Quản lý ví'
      : param === 'security'
        ? 'Xác minh & bảo mật'
        : param === 'orders'
          ? 'Đơn hàng'
          : '',
  )
  const openTab = (t) => {
    set(t)
    requestAnimationFrame(() =>
      document.querySelector('.accountChips')?.scrollIntoView({ block: 'start' }),
    )
  }
  const manage = () => openTab('Quản lý ví')
  const mine = events.filter(
    (e) => eq(e.wallet, me.wallet) || me.oldWallets.some((w) => eq(e.wallet, w.address)),
  )
  const bids = lots.filter((l) =>
    mine.some((e) => e.type === 'Committed' && Number(e.id) === l.lot),
  )
  const rows =
    me.admin && !tab ? me.rows.filter((r) => ['PENDING', 'RELIST'].includes(r.status)) : me.rows
  const stats = totals(lots)
  const counts = {
    'Duyệt sản phẩm': me.rows.filter((r) => ['PENDING', 'RELIST'].includes(r.status)).length,
    'Duyệt KYC': me.people.filter((p) => p.kyc === 'PENDING').length,
  }
  const tabs = me.admin
    ? [
        'Duyệt sản phẩm',
        'Duyệt KYC',
        'Hồ sơ',
        'Người dùng',
        'Đơn hàng',
        'Uy tín',
        'Giao dịch',
        'Bảo mật',
      ]
    : [
        'Sản phẩm của tôi',
        'Đã đặt giá',
        'Đơn hàng',
        'Quản lý ví',
        'Xác minh & bảo mật',
        'Uy tín',
        'Giao dịch',
      ]
  return (
    <section className="stack">
      <div className="between">
        <h1>{me.admin ? 'Quản trị sàn' : 'Đấu giá của tôi'}</h1>
        {!me.admin && (
          <button className="btn primary" onClick={() => go('sell')}>
            <Plus size={17} />
            Đăng bán
          </button>
        )}
      </div>
      <div className="panel between">
        <div>
          <h3>{me.name}</h3>
          <p>{me.email}</p>
        </div>
        {me.wallet ? (
          <span className="row">
            <Wallet size={17} /> <small>Ví đang sử dụng</small>
            <Copy value={me.wallet} />
          </span>
        ) : (
          <button className="btn dark" disabled={busy} onClick={link}>
            {local ? 'Tạo ví Hardhat' : 'Liên kết MetaMask'}
          </button>
        )}
        {!me.admin && me.balance !== '0' && (
          <button
            className="btn primary"
            disabled={busy}
            onClick={() => act(() => tx('withdraw'), 'Đã rút về ví')}
          >
            {'Rút ' + eth(me.balance) + ' ETH'}
          </button>
        )}
      </div>
      <WalletAccess manage={manage} />
      {!me.ready && !me.admin && (
        <div className="notice between">
          <span>
            {!me.emailOk
              ? 'Cần xác minh email'
              : me.kyc === 'PENDING'
                ? 'Hồ sơ đang chờ Admin duyệt'
                : 'Hãy xác minh danh tính để tham gia đấu giá'}
          </span>
          <button className="link" onClick={() => set('Xác minh & bảo mật')}>
            Mở xác minh →
          </button>
        </div>
      )}
      {me.legacyBalance !== '0' && (
        <button
          className="btn light"
          onClick={() =>
            act(
              () => transact({ ...config, ...config.legacy }, me.wallet, 'withdraw'),
              'Đã rút tiền phiên cũ',
            )
          }
        >
          Rút {eth(me.legacyBalance)} ETH từ hợp đồng cũ
        </button>
      )}
      {me.admin && (
        <>
          <div className="panel adminStats">
            {[
              ['Người dùng', me.people.filter((u) => !u.admin).length],
              ['Chờ duyệt', Object.values(counts).reduce((a, b) => a + b, 0)],
              [
                'Đang diễn ra',
                lots.filter((l) => !l.paused && l.state === 0 && now < l.payEnd).length,
              ],
              ['Đã bán', stats.sales],
              ['Hoàn toàn bộ', stats.full],
              ['Hoàn một phần', stats.partial],
              ['Giá trị bán sau hoàn', eth(stats.volume) + ' ETH'],
              ['Đã hoàn cho khách', eth(stats.refunds) + ' ETH'],
              ['Đang giữ hộ', eth(stats.held) + ' ETH'],
              ['Doanh thu phí sàn', eth(fees) + ' ETH'],
              ['Tổng tiền phạt', eth(penalties) + ' ETH'],
            ].map(([label, n]) => (
              <div key={label}>
                <small>{label}</small>
                <h3>{n}</h3>
              </div>
            ))}
          </div>
          <div className="between panel demoTools">
            <div>
              <b>Phiên mẫu Hardhat</b>
              <p>Chỉ bổ sung mẫu đã kết thúc. Giữ nguyên lịch sử và các phiên đang chạy.</p>
            </div>
            <button
              className="btn dark"
              disabled={busy}
              onClick={() => {
                if (
                  confirm(
                    'Dùng ví Admin cục bộ mở tối đa 9 phiên thử nghiệm mới? Không đặt lại dữ liệu hoặc thời gian.',
                  )
                )
                  act(async () => {
                    const result = await api('samples', { run: config.run, block })
                    if (!result.opened.length)
                      throw Error('Các mẫu đã có phiên hoặc đơn đang hoạt động.')
                    set('Hồ sơ')
                  }, 'Đã mở phiên mẫu mới trên Hardhat.')
              }}
            >
              Tạo lại phiên mẫu
            </button>
          </div>
        </>
      )}
      <div className="chips accountChips">
        {tabs.map((t, i) => (
          <button
            key={t}
            className={
              t === (me.admin && tab === 'Xác minh & bảo mật' ? 'Duyệt KYC' : tab || tabs[0])
                ? 'active'
                : ''
            }
            onClick={() => set(i ? t : '')}
          >
            {t}
            {me.admin && counts[t] !== undefined && (
              <span className={'countBadge ' + (counts[t] ? 'pendingCount' : '')}>{counts[t]}</span>
            )}
          </button>
        ))}
      </div>
      {tab === 'Quản lý ví' && !me.admin ? (
        <WalletManager verify={() => openTab('Xác minh & bảo mật')} />
      ) : tab === 'Đơn hàng' ? (
        <Inbox />
      ) : ['Xác minh & bảo mật', 'Duyệt KYC', 'Bảo mật'].includes(tab) ? (
        <Security manage={manage} passwordOnly={tab === 'Bảo mật'} />
      ) : tab === 'Uy tín' ? (
        <Violations />
      ) : tab === 'Giao dịch' ? (
        <History events={me.admin ? events : mine} />
      ) : tab === 'Người dùng' ? (
        <div className="panel">
          {me.people.map((p) => (
            <div className="line" key={p.id}>
              <div>
                <b>{p.name}</b>
                <p>{p.email}</p>
              </div>
              <Copy value={p.wallet} />
              {!p.admin && (
                <button
                  className="btn light"
                  onClick={() => act(() => api('block', { id: p.id, blocked: !p.blocked }))}
                >
                  {p.blocked ? 'Mở khóa web' : 'Khóa đăng nhập web'}
                </button>
              )}
            </div>
          ))}
        </div>
      ) : tab === 'Đã đặt giá' && !me.admin ? (
        bids.length ? (
          <div className="catalog">
            {bids.map((l) => (
              <Card key={l.id} l={l} />
            ))}
          </div>
        ) : (
          <Empty>Chưa có phiên đã tham gia.</Empty>
        )
      ) : rows.length ? (
        <div className="panel">
          {rows.map((r) => (
            <Row key={r.id} row={r} />
          ))}
        </div>
      ) : (
        <Empty>
          {me.admin && !tab ? 'Không có sản phẩm chờ duyệt.' : 'Chưa có hồ sơ.'}
          {me.admin && !tab && counts['Duyệt KYC'] > 0 && (
            <button className="link" onClick={() => set('Duyệt KYC')}>
              Mở {counts['Duyệt KYC']} hồ sơ KYC →
            </button>
          )}
        </Empty>
      )}
    </section>
  )
}
export function Sell() {
  const { me, link, param, act, go, busy } = useApp()
  const row = me.rows.find((x) => x.id === param)
  const reader = useRef(null)
  const [reading, read] = useState(false)
  const [image, set] = useState(row?.image || ''),
    [err, issue] = useState('')
  if (me.admin) return <Empty>Hãy dùng tài khoản người bán để gửi hồ sơ.</Empty>
  if (!me.ready || me.recheck)
    return (
      <section className="panel stack welcome">
        <h2>Xác minh người bán</h2>
        <p>Tiền bán sản phẩm sẽ được ghi nhận cho ví này.</p>
        <button className="btn primary" onClick={() => go('account/security')}>
          Mở xác minh và liên kết ví
        </button>
      </section>
    )
  function submit(e) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    if (reading || err) return
    if (!image) return issue('Hãy chọn ảnh sản phẩm.')
    act(async () => {
      await api('listings', {
        ...data,
        image,
        parent: row?.id,
        minutes: [0, 1, 2].map((i) => Number(data['time' + i])),
      })
      go('account')
    }, 'Đã gửi hồ sơ cho Admin.')
  }
  return (
    <form className="stack form panel" onSubmit={submit}>
      <h1>{row ? 'Cập nhật hồ sơ' : 'Đăng sản phẩm'}</h1>
      <p>Admin sẽ xét duyệt và mở phiên cho ví {short(me.wallet)}. Chỉ dùng tài sản mô phỏng.</p>
      <label>
        Tên sản phẩm
        <input required minLength="3" maxLength="100" name="title" defaultValue={row?.title} />
      </label>
      <label>
        Danh mục
        <select name="category" defaultValue={row?.category}>
          {cats.slice(1).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Mô tả và tình trạng
        <textarea
          name="description"
          minLength="5"
          maxLength="2000"
          required
          defaultValue={row?.description}
        />
      </label>
      <label>
        Ảnh sản phẩm · JPG, PNG hoặc WebP tối đa 10 MB
        <input
          type="file"
          accept="image/jpeg,image/webp,image/png"
          onChange={(e) => {
            const f = e.target.files[0]
            reader.current?.abort()
            set('')
            read(false)
            if (!f) return issue('Hãy chọn ảnh sản phẩm.')
            if (f.size > productImageLimit) return issue(imageTooLarge)
            if (!f.size || !['image/jpeg', 'image/webp', 'image/png'].includes(f.type))
              return issue('Hãy chọn ảnh JPG, PNG hoặc WebP hợp lệ.')
            issue('')
            read(true)
            const r = new FileReader()
            reader.current = r
            r.onload = () => {
              set(r.result)
              read(false)
            }
            r.onerror = () => {
              issue('Không đọc được ảnh. Hãy chọn lại tệp.')
              read(false)
            }
            r.readAsDataURL(f)
          }}
        />
      </label>
      {reading && <small role="status">Đang đọc ảnh…</small>}
      {err && (
        <p role="alert" className="notice">
          {err}
        </p>
      )}
      {image && <img className="preview" src={image} alt="Ảnh đã chọn" />}
      <div className="row">
        {['floor', 'deposit'].map((key, i) => (
          <label key={key}>
            {i ? 'Tiền cọc' : 'Giá khởi điểm'} (ETH)
            <input
              name={key}
              inputMode="decimal"
              required
              defaultValue={row?.[key] ?? (i ? '0.2' : '1')}
            />
          </label>
        ))}
      </div>
      <div className="row">
        {['Nhận giá', 'Mở giá', 'Thanh toán'].map((s, i) => (
          <label key={s}>
            {s} (phút)
            <input
              name={'time' + i}
              type="number"
              min="1"
              max="43200"
              required
              defaultValue={row?.minutes.split(',')[i] || 10}
            />
          </label>
        ))}
      </div>
      <button className="btn primary" disabled={busy || reading || !!err}>
        Gửi xét duyệt <ArrowRight size={17} />
      </button>
    </form>
  )
}
