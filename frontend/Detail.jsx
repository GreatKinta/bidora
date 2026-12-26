import React, { useState } from 'react'
import { ArrowLeft, ShieldCheck, LockKeyhole, Download, ArrowRight } from 'lucide-react'
import { hexlify, randomBytes, parseEther } from 'ethers'
import WalletAccess from './WalletAccess'
import {
  useApp,
  api,
  Copy,
  eq,
  eth,
  code,
  date,
  short,
  phase,
  Clock,
  Phase,
  digest,
  Empty,
  transact,
} from './core'

const names = {
  Created: 'Mở phiên',
  Committed: 'Đã cam kết',
  Revealed: 'Mở giá',
  Paid: 'Đã thanh toán',
  Refunded: 'Ghi nhận hoàn cọc',
  Withdrawn: 'Đã rút tiền',
  Finalized: 'Chốt phiên',
  Defaulted: 'Bỏ cọc',
}
export function History({ events }) {
  const { go } = useApp()
  return (
    <section className="panel stack">
      <h3>Lịch sử trên blockchain</h3>
      {!events.length ? (
        <Empty>Chưa có giao dịch.</Empty>
      ) : (
        <div>
          {[...events].reverse().map((e, i) => (
            <div className="line history" key={i}>
              <div>
                <b>{names[e.type]}</b>
                <p>
                  Khối {e.block}{' '}
                  {e.id && (
                    <button className="link" onClick={() => go('lot/' + e.id)}>
                      {code(e.id)}
                    </button>
                  )}
                </p>
              </div>
              <Copy value={e.wallet || e.seller || e.winner} />
              <span>
                {e.type === 'Finalized'
                  ? 'Phạt ' + eth(e.forfeited) + ' ETH'
                  : e.amount || e.price || e.fee
                    ? eth(e.amount || e.price || e.fee) + ' ETH'
                    : '—'}
              </span>
              <Copy value={e.hash} label={'Tx ' + short(e.hash)} />
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
export function Ledger() {
  const { events, config, penalties, block, lots, act, me } = useApp()
  const absent = events.filter(
    (e) =>
      e.type === 'Committed' &&
      events.some((x) => x.type === 'Finalized' && x.id === e.id) &&
      !events.some((x) => x.type === 'Revealed' && x.id === e.id && eq(x.wallet, e.wallet)),
  )
  const unpaid = events.filter((e) => e.type === 'Defaulted')
  return (
    <section className="stack">
      <h1>Minh bạch giao dịch</h1>
      <div className="panel between">
        <div>
          <small>Tổng phạt đã ghi nhận</small>
          <h2>{eth(penalties)} ETH</h2>
        </div>
        <div>
          Quỹ <Copy value={config.treasury} />
          <p>
            Hợp đồng <Copy value={config.address} />
          </p>
        </div>
        <div>
          Khối #{block}
          <p>Hardhat · 31337</p>
        </div>
        {me?.admin && (
          <button
            className="btn light"
            onClick={() =>
              act(() => transact(config, config.treasury, 'withdraw'), 'Đã rút về ví quỹ')
            }
          >
            Rút bằng ví quỹ
          </button>
        )}
      </div>
      <div className="panel">
        <h3>Vi phạm ({absent.length + unpaid.length})</h3>
        {[...absent, ...unpaid].map((e) => (
          <div className="line" key={e.hash + e.wallet}>
            <span>
              {code(e.id)} · {e.type === 'Defaulted' ? 'Bỏ cọc' : 'Không mở giá'}
            </span>
            <Copy value={e.wallet} />
            <b>{lots.find((l) => l.lot === +e.id)?.deposit} ETH</b>
          </div>
        ))}
        {!absent.length && !unpaid.length && <p>Chưa có vi phạm đã chốt.</p>}
      </div>
      <History events={events} />
    </section>
  )
}
function Bid({ l, logs }) {
  const { config, me, link, setDialog, act, tx, now, busy, go } = useApp()
  const p = phase(l, now),
    mine = logs.filter((e) => eq(e.wallet, me?.wallet))
  const has = (type) => mine.some((e) => e.type === type)
  const win = eq(l.winner, me?.wallet)
  const [price, setPrice] = useState(''),
    [salt, setSalt] = useState(''),
    [saved, save] = useState(false)
  const tag = [config.run, config.address, l.lot, me?.wallet].join(':')
  function backup() {
    if (!/^\d{1,9}(\.\d{1,18})?$/.test(price) || parseEther(price) < parseEther(l.floor))
      throw Error('Giá phải đạt mức khởi điểm. Dùng dấu chấm thập phân.')
    const s = hexlify(randomBytes(32))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ tag, price, salt: s })], { type: 'application/json' }),
    )
    a.download = 'Bidora-' + l.lot + '-' + me.wallet.slice(0, 8) + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    setSalt(s)
    save(true)
  }
  async function restore(file) {
    if (!file || file.size > 4096) throw Error('Tệp không đúng.')
    const b = JSON.parse(await file.text())
    if (b.tag !== tag || !/^0x[0-9a-f]{64}$/.test(b.salt) || typeof b.price !== 'string')
      throw Error('Tệp không thuộc phiên và ví này.')
    setPrice(b.price)
    setSalt(b.salt)
  }
  const call = (label, method, ...args) => (
    <button
      className="btn primary"
      disabled={busy}
      onClick={() => act(() => tx(method, l.lot, ...args), 'Giao dịch đã xác nhận')}
    >
      {label}
      <ArrowRight size={17} />
    </button>
  )
  if (!me)
    return (
      <button className="btn primary" onClick={() => setDialog('login')}>
        Đăng nhập để tham gia
      </button>
    )
  if (!me.ready)
    return (
      <button className="btn primary" onClick={link}>
        Liên kết MetaMask
      </button>
    )
  const owner = eq(l.seller.wallet, me.wallet)
  return (
    <>
      {p === 0 &&
        (me.admin || owner ? (
          <p>Ví quản trị và người bán không được đặt giá.</p>
        ) : has('Committed') ? (
          <p className="success">Đã gửi cam kết. Giữ tệp bí mật để mở giá đúng hạn.</p>
        ) : (
          <>
            <label>
              Giá kín của bạn (ETH)
              <input
                value={price}
                inputMode="decimal"
                placeholder={'Tối thiểu ' + l.floor}
                onChange={(e) => {
                  setPrice(e.target.value)
                  save(false)
                  setSalt('')
                }}
              />
            </label>
            <p>
              Giữ riêng tệp mở giá. Mất tệp hoặc không mở đúng hạn sẽ mất toàn bộ cọc. Không chia sẻ
              tệp cho người khác.
            </p>
            {!saved ? (
              <button
                className="btn dark"
                disabled={busy}
                onClick={() => act(backup, 'Đã tạo tệp. Kiểm tra thư mục tải xuống.')}
              >
                <Download size={17} />
                Lưu tệp mở giá
              </button>
            ) : (
              <>
                <span className="success">Hãy kiểm tra tệp đã tải trước khi ký.</span>
                <button
                  className="btn primary"
                  disabled={busy}
                  onClick={() =>
                    act(
                      () =>
                        tx('commit', l.lot, digest(config, l.lot, me.wallet, price, salt), {
                          value: parseEther(l.deposit),
                        }),
                      'Đã đặt cọc và gửi cam kết',
                    )
                  }
                >
                  Cam kết và cọc {l.deposit} ETH
                </button>
              </>
            )}
          </>
        ))}
      {p === 1 &&
        (has('Revealed') ? (
          <span className="success">Mở giá thành công.</span>
        ) : has('Committed') ? (
          <>
            <label>
              Chọn tệp mở giá
              <input
                type="file"
                accept=".json"
                onChange={(e) => {
                  const file = e.target.files[0]
                  act(() => restore(file), 'Đã nạp tệp')
                  e.target.value = ''
                }}
              />
            </label>
            {salt && (
              <>
                <label>
                  Giá đã cam kết (ETH)
                  <input value={price} onChange={(e) => setPrice(e.target.value)} />
                </label>
                <button
                  className="btn primary"
                  disabled={busy}
                  onClick={() =>
                    act(() => tx('reveal', l.lot, parseEther(price), salt), 'Đã mở giá')
                  }
                >
                  Xác nhận mở giá
                </button>
              </>
            )}
          </>
        ) : (
          <p>Chỉ ví đã cam kết mới được mở giá.</p>
        ))}
      {(p === 2 || p === 4) &&
        call(now >= l.payEnd ? 'Chốt phiên và xử lý quá hạn' : 'Chốt kết quả', 'finalize')}
      {p >= 2 && has('Committed') && !has('Revealed') && (
        <p className="notice">Không mở giá hợp lệ. Mất {l.deposit} ETH cọc.</p>
      )}
      {p >= 2 &&
        win &&
        now < l.payEnd &&
        l.state < 2 &&
        call('Thanh toán ' + eth(BigInt(l.best) - parseEther(l.deposit)) + ' ETH', 'pay', {
          value: BigInt(l.best) - parseEther(l.deposit),
        })}
      {p >= 2 &&
        has('Revealed') &&
        !win &&
        !has('Refunded') &&
        call('Nhận lại cọc ' + l.deposit + ' ETH', 'refund')}
      {p === 6 && owner && (
        <button className="btn light" onClick={() => go('account')}>
          Quản lý đấu giá lại
        </button>
      )}
      {BigInt(me.balance) > 0n && (
        <button
          className="btn dark"
          disabled={busy}
          onClick={() => act(() => tx('withdraw'), 'Đã rút tiền về ví')}
        >
          Rút {eth(me.balance)} ETH về ví
        </button>
      )}
      {me.admin && p < 5 && now < l.payEnd && (
        <button
          className="btn light"
          disabled={busy}
          onClick={() => {
            if (confirm('Tua thời gian của TOÀN mạng Hardhat? Các phiên khác cũng có thể hết hạn.'))
              act(() => api('advance', { lot: l.lot }), 'Đã tua thời gian mạng cục bộ')
          }}
        >
          Demo · Tua tới mốc tiếp theo
        </button>
      )}
    </>
  )
}
export function Detail() {
  const { lots, param, go, events, now, me, walletKey } = useApp()
  const l = lots.find((x) => x.lot === Number(param))
  if (!l) return <Empty>Không tìm thấy phiên trên mạng hiện tại.</Empty>
  const logs = events.filter((e) => Number(e.id) === l.lot)
  const p = phase(l, now)
  return (
    <section className="stack">
      <button className="row back" onClick={() => go('home')}>
        <ArrowLeft size={17} />
        Sàn đấu giá
      </button>
      <div className="detail">
        <div className="stack">
          <img className="bigphoto" src={l.image} alt={l.title} />
          <div className="panel stack">
            <h3>Thông tin sản phẩm</h3>
            <p>{l.description}</p>
            <div>
              {l.seller.name} · <Copy value={l.seller.wallet} />
            </div>
          </div>
        </div>
        <div className="stack panel">
          <div className="between">
            <Phase l={l} />
            <Clock l={l} />
          </div>
          <div>
            <small>
              {l.category} · LOT {code(l.lot)}
            </small>
            <h1>{l.title}</h1>
          </div>
          <div className="between">
            <div>
              <small>Giá khởi điểm</small>
              <h3>{l.floor} ETH</h3>
            </div>
            <div>
              <small>Tiền cọc</small>
              <h3>{l.deposit} ETH</h3>
            </div>
            <div>
              <small>Đã mở / Đã đặt</small>
              <h3>
                {l.opened} / {l.bids}
              </h3>
            </div>
          </div>
          <div className="times">
            {['Hạn đặt giá', 'Hạn mở giá', 'Hạn thanh toán'].map((s, i) => (
              <div className="between" key={s}>
                <span>{s}</span>
                <b>{date([l.bidEnd, l.revealEnd, l.payEnd][i])}</b>
              </div>
            ))}
          </div>
          {p >= 2 && (
            <div>
              {l.winner ? (
                <>
                  {p === 6 ? 'Ví bỏ cọc' : 'Giá cao nhất'} · <b>{eth(l.best)} ETH</b> ·{' '}
                  <Copy value={l.winner} />
                </>
              ) : (
                'Không có giá hợp lệ.'
              )}
            </div>
          )}
          {me?.ready && <WalletAccess />}
          <Bid l={l} logs={logs} key={String(me?.id) + ':' + p + ':' + walletKey} />
          <details>
            <summary>Quy tắc đấu giá kín</summary>
            <p>
              Mỗi ví đặt một lần. Giá hợp lệ cao nhất thắng, bằng giá thì ưu tiên cam kết trước.
              Người thắng trả giá đã mở trừ cọc. Không mở giá hoặc không thanh toán đúng hạn sẽ mất
              toàn bộ tiền cọc vào quỹ. Người thua hợp lệ nhận lại cọc rồi rút về ví.
            </p>
          </details>
        </div>
      </div>
      <History events={logs} />
    </section>
  )
}
