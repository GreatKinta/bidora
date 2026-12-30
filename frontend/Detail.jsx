import React, { useState } from 'react'
import { ArrowLeft, ShieldCheck, LockKeyhole, ArrowRight } from 'lucide-react'
import { hexlify, randomBytes } from 'ethers'

import { Order, canViewOrder, Reputation } from './Orders'
import { backupKey, seal, unseal } from './backup'
import { hasOrder } from '../shared/orders'
import Advance from './Advance'
import WalletAccess from './WalletAccess'
import {
  useApp,
  api,
  Copy,
  eq,
  money,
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
  Status: 'Cập nhật đơn',
  Settled: 'Phân bổ tiền',
  Moderated: 'Xử lý đơn',
  Fake: 'Xác minh hàng giả',
  Created: 'Mở phiên',
  BidUpdated: 'Cập nhật giá kín',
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
              {e.wallet || e.seller || e.winner ? (
                <Copy value={e.wallet || e.seller || e.winner} />
              ) : (
                <span>{e.type === 'Settled' ? 'Hoàn ' + money(e.refund) + ' VNĐ' : '—'}</span>
              )}
              <span>
                {e.type === 'Finalized'
                  ? 'Cọc chưa mở ' + money(e.forfeited) + ' VNĐ'
                  : e.amount || e.price || e.fee
                    ? money(e.amount || e.price || e.fee) + ' VNĐ'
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
  const { events, config, penalties, block, lots, act, me, fees, legacyTreasury } = useApp()
  const absent = events.filter(
    (e) =>
      e.type === 'Committed' &&
      !lots.some((l) => l.lot === +e.id && ((l.fake && !l.collected) || l.state === 4)) &&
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
          <h2>{money(penalties)} VNĐ</h2>
        </div>
        <div>
          <small>Phí sàn đã thu</small>
          <h2>{money(fees)} VNĐ</h2>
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
      {me?.admin && legacyTreasury && legacyTreasury !== '0' && (
        <button
          className="btn light"
          onClick={() =>
            act(
              () => transact({ ...config, ...config.legacy }, config.treasury, 'withdraw'),
              'Đã rút quỹ phiên cũ',
            )
          }
        >
          Rút quỹ V1 · {money(legacyTreasury)} VNĐ
        </button>
      )}
      {me?.admin && (
        <div className="panel">
          <h3>Vi phạm ({absent.length + unpaid.length})</h3>
          {[...absent, ...unpaid].map((e) => (
            <div className="line" key={e.hash + e.wallet}>
              <span>
                {code(e.id)} · {e.type === 'Defaulted' ? 'Bỏ cọc' : 'Không mở giá'}
              </span>
              <Copy value={e.wallet} />
              <b>{money(lots.find((l) => l.lot === +e.id)?.deposit)} VNĐ</b>
            </div>
          ))}
          {!absent.length && !unpaid.length && <p>Chưa có vi phạm đã chốt.</p>}
        </div>
      )}
      <History events={events} />
    </section>
  )
}
function downloadBid(lot, wallet, data, hash) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  a.download = 'Bidora-' + lot + '-' + wallet.slice(0, 8) + '-' + hash.slice(2, 10) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

function PrivateBids({ l, mine, tag }) {
  const { config, me, act, busy } = useApp()
  const [password, setPassword] = useState('')
  const [index, select] = useState(0)
  const [opened, show] = useState(null)
  const versions = mine.filter((e) => e.type === 'Committed' || e.type === 'BidUpdated').reverse()
  const previous = versions[index - 1]?.previous
  async function read() {
    const r = await api('backup/' + l.lot + (previous ? '?digest=' + previous : ''))
    if (versions[0].digest && r.current !== versions[0].digest)
      throw Error('Giá đã thay đổi. Tải lại trang.')
    const key = await backupKey(password)
    const data = await unseal(r.cipher, key, tag)
    if (
      digest(l.legacy ? config.legacy : config, l.lot, me.wallet, data.price, data.salt) !==
      r.digest
    )
      throw Error('Bản sao không khớp.')
    show({ data, hash: r.digest })
    setPassword('')
    return false
  }
  return (
    <details
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          setPassword('')
          show(null)
        }
      }}
    >
      <summary>Lịch sử giá của tôi · {versions.length - 1} lần cập nhật</summary>
      <div className="stack">
        <label>
          Chọn cam kết
          <select
            disabled={busy}
            value={index}
            onChange={(e) => {
              select(Number(e.target.value))
              show(null)
              setPassword('')
            }}
          >
            {versions.map((v, i) => (
              <option key={v.hash} value={i}>
                {i ? 'Đã thay thế' : 'Hiện tại'} · Khối {v.block} · {date(v.stamp)}
              </option>
            ))}
          </select>
        </label>
        {opened ? (
          <>
            <b>Giá kín · {money(opened.data.price)} VNĐ</b>
            {!index ? (
              <button
                className="btn light"
                onClick={() => downloadBid(l.lot, me.wallet, opened.data, opened.hash)}
              >
                Tải lại tệp mở giá
              </button>
            ) : (
              <p>Giá cũ chỉ để đối chiếu, không thể dùng để mở giá.</p>
            )}
            <button className="link" onClick={() => show(null)}>
              Ẩn giá
            </button>
          </>
        ) : (
          <>
            <label>
              Mật khẩu sao lưu của bản cam kết này
              <input
                type="password"
                autoComplete="off"
                placeholder="Nhập mật khẩu sao lưu (ít nhất 10 ký tự)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <button
              className="btn light"
              disabled={busy || password.length < 10}
              onClick={() => act(read)}
            >
              Xem giá kín
            </button>
          </>
        )}
      </div>
    </details>
  )
}
function Bid({ l, logs }) {
  const { config, me, setDialog, act, tx, now, busy, go } = useApp()
  const p = phase(l, now),
    mine = logs.filter((e) => eq(e.wallet, me?.wallet))
  const has = (type) => mine.some((e) => e.type === type)
  const win = eq(l.winner, me?.wallet)
  const [price, setPrice] = useState(''),
    [salt, setSalt] = useState('')
  const [pass, setPass] = useState(''),
    [repeat, setRepeat] = useState('')
  const [exportFile, setExport] = useState(false)
  const tag = [
    config.run,
    l.legacy ? config.legacy.address : config.address,
    l.lot,
    me?.wallet,
  ].join(':')
  const updating = has('Committed') && !l.legacy
  const [editing, edit] = useState(false)
  async function current(key) {
    const r = await api('backup/' + l.lot)
    const data = await unseal(r.cipher, key, tag)
    if (
      digest(l.legacy ? config.legacy : config, l.lot, me.wallet, data.price, data.salt) !==
      r.digest
    )
      throw Error('Bản sao không khớp.')
    return { ...r, data }
  }
  const cleanPrice = price.trim()
  const numericPrice = /^(0|[1-9]\d{0,14})$/.test(cleanPrice)
  const belowFloor = numericPrice && BigInt(cleanPrice) < BigInt(l.floor)
  const validPrice = numericPrice && !belowFloor
  const priceError = !cleanPrice
    ? ''
    : !numericPrice
      ? 'Chỉ nhập số đồng nguyên, không dùng dấu phân cách.'
      : belowFloor
        ? 'Giá đặt không được thấp hơn giá khởi điểm (' + money(l.floor) + ' VNĐ).'
        : ''
  async function submitBid() {
    if (!numericPrice) throw Error('Chỉ nhập số đồng nguyên, không dùng dấu phân cách.')
    if (belowFloor)
      throw Error('Giá đặt không được thấp hơn giá khởi điểm (' + money(l.floor) + ' VNĐ).')
    const data = { tag, price: cleanPrice, salt: hexlify(randomBytes(32)) }
    const hash = digest(l.legacy ? config.legacy : config, l.lot, me.wallet, cleanPrice, data.salt)
    let previous, proof, key
    {
      if (!updating && pass !== repeat) throw Error('Mật khẩu xác nhận không khớp.')
      key = await backupKey(pass)
      if (updating) {
        const latest = await current(key)
        previous = latest.digest
        const changes = mine.filter((e) => e.type === 'BidUpdated')
        if (changes.length && changes.at(-1).digest !== previous)
          throw Error('Giá đã thay đổi. Tải lại trang.')
      }
      const cipher = await seal(data, key)
      const response = await api('backup/' + l.lot, { digest: hash, cipher, previous })
      const checked = await unseal(response.cipher, key, tag)
      if (
        digest(l.legacy ? config.legacy : config, l.lot, me.wallet, checked.price, checked.salt) !==
        hash
      )
        throw Error('Sao lưu không khớp.')
      proof = response.proof
    }
    if (updating) await tx('updateBid', l.lot, previous, hash, proof)
    else
      await tx('commit', l.lot, hash, ...(l.legacy ? [] : [proof]), {
        vnd: BigInt(l.deposit),
      })
    setPass('')
    setRepeat('')
    if (exportFile) downloadBid(l.lot, me.wallet, data, hash)
  }
  async function openBackup() {
    const key = await backupKey(pass)
    const { data } = await current(key)
    setPass('')
    setPrice(data.price)
    setSalt(data.salt)
  }
  async function restore(file) {
    if (!file || file.size > 4096) throw Error('Tệp không đúng.')
    const b = JSON.parse(await file.text())
    if (b.tag !== tag || !/^0x[0-9a-f]{64}$/.test(b.salt) || typeof b.price !== 'string')
      throw Error('Tệp không thuộc phiên và ví này.')
    const contract = l.legacy ? config.legacy : config
    const offer = await api('local/offer/' + l.lot)
    if (offer.digest !== digest(contract, l.lot, me.wallet, b.price, b.salt))
      throw Error(
        'Tệp không khớp cam kết hiện tại. Hãy dùng tệp của lần đặt giá thành công cuối cùng.',
      )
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
  if (p === 7)
    return (
      <>
        <p className="notice">Tạm dừng đến {date(l.paused + 172800)} để kiểm duyệt.</p>
        {me.admin && !hasOrder(l) && <Advance l={l} />}
      </>
    )
  if (p === 8) return <p className="notice">Đã hủy. Tiền cọc được hoàn vào số dư có thể rút.</p>
  if (p === 0 && !l.legacy && (!me.ready || me.buyUntil > now))
    return (
      <button className="btn light" onClick={() => go('account/security')}>
        {me.buyUntil > now ? 'Đang bị hạn chế đấu giá' : 'Hoàn tất xác minh KYC'}
      </button>
    )
  const owner = eq(l.seller.wallet, me.wallet)
  return (
    <>
      {p === 0 &&
        (me.admin || owner ? (
          <p>Ví quản trị và người bán không được đặt giá.</p>
        ) : has('Committed') && !editing ? (
          <>
            <p className="success">
              Đã gửi cam kết. Hãy giữ mật khẩu hoặc tệp dự phòng để mở giá đúng hạn.
            </p>
            {updating && (
              <>
                <p>
                  Đã cọc {money(l.deposit)} VNĐ. Bạn có thể tăng hoặc giảm giá trước hạn. Chỉ cam
                  kết cuối cùng có hiệu lực.
                </p>
                <button className="btn primary" disabled={busy} onClick={() => edit(true)}>
                  Cập nhật giá kín
                </button>
              </>
            )}
          </>
        ) : (
          <>
            <label>
              {updating ? 'Giá kín mới (VNĐ)' : 'Giá kín của bạn (VNĐ)'}
              <input
                value={price}
                disabled={busy}
                inputMode="numeric"
                placeholder={'Tối thiểu ' + money(l.floor)}
                onChange={(e) => {
                  setPrice(e.target.value)
                  setSalt('')
                }}
              />
            </label>
            {priceError ? (
              <p className="notice" role="alert">
                {priceError}
              </p>
            ) : (
              validPrice && (
                <small>
                  Giá bạn đặt: <b>{money(cleanPrice)} VNĐ</b>
                </small>
              )
            )}
            <>
              <label>
                {updating ? 'Mật khẩu sao lưu của phiên' : 'Mật khẩu sao lưu riêng'}
                <input
                  type="password"
                  disabled={busy}
                  autoComplete="new-password"
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                  placeholder="Ít nhất 10 ký tự"
                />
              </label>
              {!updating && (
                <label>
                  Xác nhận mật khẩu sao lưu
                  <input
                    type="password"
                    disabled={busy}
                    autoComplete="new-password"
                    value={repeat}
                    onChange={(e) => setRepeat(e.target.value)}
                  />
                </label>
              )}
              <p>
                Bidora mã hóa giá của bạn bằng mật khẩu sao lưu trước khi ký. Đến bước Mở giá, bạn
                bắt buộc nhập lại mật khẩu sao lưu này (hoặc nạp tệp JSON dự phòng). Không mở đúng
                hạn sẽ mất cọc.
              </p>
              <label className="row">
                <input
                  style={{ width: 'auto', minHeight: 0 }}
                  type="checkbox"
                  disabled={busy}
                  checked={exportFile}
                  onChange={(e) => setExport(e.target.checked)}
                />
                Tải thêm tệp JSON sau khi ký thành công
              </label>
              {exportFile && <small>Tệp chứa giá và mã bí mật. Hãy giữ riêng.</small>}
            </>
            {updating && (
              <p>
                Không thu thêm tiền cọc. Nếu bằng giá, ưu tiên cam kết cuối được xác nhận sớm hơn.
              </p>
            )}
            <button
              className="btn primary"
              disabled={busy || !validPrice || pass.length < 10 || (!updating && pass !== repeat)}
              onClick={() =>
                act(
                  submitBid,
                  updating ? 'Đã cập nhật giá và sao lưu mã hóa.' : 'Đã đặt cọc và gửi cam kết',
                )
              }
            >
              {updating
                ? 'Xác nhận cập nhật · Không cọc thêm'
                : 'Cam kết và cọc ' + money(l.deposit) + ' VNĐ'}
            </button>
            {updating && (
              <button
                className="btn light"
                disabled={busy}
                onClick={() => {
                  edit(false)
                  setExport(false)
                  setSalt('')
                  setPrice('')
                  setPass('')
                }}
              >
                Hủy chỉnh sửa
              </button>
            )}
          </>
        ))}
      {has('Committed') && !editing && <PrivateBids l={l} mine={mine} tag={tag} />}
      {p === 1 &&
        (has('Revealed') ? (
          <span className="success">Mở giá thành công.</span>
        ) : has('Committed') ? (
          <>
            {!salt && (
              <>
                <label>
                  Mật khẩu sao lưu (bắt buộc để mở giá)
                  <input
                    type="password"
                    autoComplete="off"
                    placeholder="Nhập mật khẩu sao lưu đã đặt (ít nhất 10 ký tự)"
                    value={pass}
                    onChange={(e) => setPass(e.target.value)}
                  />
                </label>
                <button
                  className="btn primary"
                  disabled={busy || pass.length < 10}
                  onClick={() => act(openBackup, 'Đã giải mã dữ liệu mở giá')}
                >
                  Giải mã & Khôi phục giá đã cam kết
                </button>
              </>
            )}
            {!salt && (
              <details open={l.legacy}>
                <summary>Dùng tệp JSON dự phòng</summary>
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
              </details>
            )}
            {salt && (
              <>
                <label>
                  Giá đã cam kết (VNĐ)
                  <input value={money(price) + ' VNĐ'} readOnly />
                </label>
                <button
                  className="btn primary"
                  disabled={busy}
                  onClick={() => act(() => tx('reveal', l.lot, BigInt(price), salt), 'Đã mở giá')}
                >
                  Xác nhận mở giá
                </button>
              </>
            )}
          </>
        ) : (
          <p>Chỉ ví đã cam kết mới được mở giá.</p>
        ))}
      {(p === 2 || (l.legacy && p === 4)) &&
        (me.admin ? (
          call(now >= l.payEnd ? 'Chốt phiên và xử lý quá hạn' : 'Chốt kết quả', 'finalize')
        ) : (
          <p className="notice">Phiên đã hết giờ mở giá. Đang chờ Admin chốt kết quả.</p>
        ))}
      {p >= 2 && (!l.fake || l.collected) && has('Committed') && !has('Revealed') && (
        <p className="notice">Không mở giá hợp lệ. Mất {money(l.deposit)} VNĐ cọc.</p>
      )}
      {l.legacy &&
        l.state > 0 &&
        win &&
        now < l.payEnd &&
        l.state < 2 &&
        call('Thanh toán ' + money(BigInt(l.best) - BigInt(l.deposit)) + ' VNĐ', 'pay', {
          vnd: BigInt(l.best) - BigInt(l.deposit),
        })}
      {l.state > 0 &&
        has('Revealed') &&
        !win &&
        !has('Refunded') &&
        call('Nhận lại cọc ' + money(l.deposit) + ' VNĐ', 'refund')}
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
          Rút {money(me.balance)} VNĐ về ví
        </button>
      )}
      {me.admin && (l.state === 0 || l.legacy) && p < 5 && now < l.payEnd && <Advance l={l} />}
    </>
  )
}
export function Detail() {
  const { lots, param, go, events, now, me } = useApp()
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
          <Reputation l={l} />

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
            <Phase l={l} auction />
            {!hasOrder(l) && <Clock l={l} />}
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
              <h3>{money(l.floor)} VNĐ</h3>
            </div>
            <div>
              <small>Tiền cọc</small>
              <h3>{money(l.deposit)} VNĐ</h3>
            </div>
            <div>
              <small>Đã mở / Đã đặt</small>
              <h3>
                {l.opened} / {l.bids}
              </h3>
            </div>
          </div>
          <div className="times">
            {['Hạn đặt giá', 'Hạn mở giá', 'Hạn thanh toán']
              .slice(0, hasOrder(l) ? 2 : 3)
              .map((s, i) => (
                <div className="between" key={s}>
                  <span>{s}</span>
                  <b>{date([l.bidEnd, l.revealEnd, l.payEnd][i])}</b>
                </div>
              ))}
          </div>
          {l.advances?.length > 0 && (
            <details>
              <summary>Đã tua riêng phiên này · {l.advances.length} lần</summary>
              {l.advances.map((a) => (
                <p key={a.block}>
                  Khối {a.block} · Hạn {date(a.next)} được đưa về {date(a.stamp)}
                </p>
              ))}
            </details>
          )}
          {((p >= 2 && p < 7) || hasOrder(l)) && (
            <div>
              {l.winner ? (
                <>
                  {p === 6 ? 'Ví bỏ cọc' : 'Giá cao nhất'} · <b>{money(l.best)} VNĐ</b> ·{' '}
                  <Copy value={l.winner} />
                </>
              ) : (
                'Không có giá hợp lệ.'
              )}
            </div>
          )}
          {l.legacy ? (
            <p className="notice">Phiên cũ · Dùng quy tắc hợp đồng V1, thanh toán trực tiếp.</p>
          ) : (
            <p>Phí sàn 2% do người bán chịu · Hợp đồng giữ tiền đến khi hoàn tất.</p>
          )}
          {canViewOrder(l, me) && (
            <button className="btn primary" onClick={() => go('order/' + l.lot)}>
              {l.state === 1 && eq(l.winner, me.wallet)
                ? 'Vào đơn hàng để thanh toán'
                : 'Xem đơn hàng'}
              <ArrowRight size={17} />
            </button>
          )}
          {me?.ready && !hasOrder(l) && <WalletAccess />}
          <Bid
            l={l}
            logs={logs}
            key={
              String(me?.id) +
              ':' +
              l.lot +
              ':' +
              p +
              ':' +
              logs.filter(
                (e) => eq(e.wallet, me?.wallet) && ['Committed', 'BidUpdated'].includes(e.type),
              ).length
            }
          />
          {!hasOrder(l) && l.state === 0 && <Order key={String(me?.id) + ':' + l.lot} l={l} />}
          <details>
            <summary>Quy tắc đấu giá kín</summary>
            <p>
              Giá đặt phải lớn hơn hoặc bằng giá khởi điểm ({money(l.floor)} VNĐ).{' '}
              {l.legacy
                ? 'Mỗi ví đặt một lần.'
                : 'Mỗi ví cọc một lần và có thể cập nhật giá trước hạn. Chỉ mở được cam kết cuối cùng.'}{' '}
              Giá hợp lệ cao nhất thắng. Nếu bằng giá, ưu tiên cam kết có hiệu lực được xác nhận
              trước. Người thắng trả giá đã mở trừ cọc. Không mở giá hoặc không thanh toán đúng hạn
              sẽ mất toàn bộ tiền cọc vào quỹ. Người thua hợp lệ nhận lại cọc rồi rút về ví.
            </p>
          </details>
        </div>
      </div>
      <History events={logs} />
    </section>
  )
}
