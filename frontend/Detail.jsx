import React, { useState } from 'react'
import { ArrowLeft, ShieldCheck, LockKeyhole, ArrowRight } from 'lucide-react'
import { hexlify, randomBytes, parseEther } from 'ethers'
import { Contract, BrowserProvider } from 'ethers'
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
                <span>{e.type === 'Settled' ? 'Hoàn ' + eth(e.refund) + ' ETH' : '—'}</span>
              )}
              <span>
                {e.type === 'Finalized'
                  ? 'Cọc chưa mở ' + eth(e.forfeited) + ' ETH'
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
          <h2>{eth(penalties)} ETH</h2>
        </div>
        <div>
          <small>Phí sàn đã thu</small>
          <h2>{eth(fees)} ETH</h2>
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
          Rút quỹ V1 · {eth(legacyTreasury)} ETH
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
              <b>{lots.find((l) => l.lot === +e.id)?.deposit} ETH</b>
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
  const { config, me, act, busy, bidKeys } = useApp()
  const [password, setPassword] = useState('')
  const [index, select] = useState(0)
  const [opened, show] = useState(null)
  const versions = mine.filter((e) => e.type === 'Committed' || e.type === 'BidUpdated').reverse()
  const previous = versions[index - 1]?.previous
  async function read() {
    const r = await api('backup/' + l.lot + (previous ? '?digest=' + previous : ''))
    if (versions[0].digest && r.current !== versions[0].digest)
      throw Error('Giá đã thay đổi. Tải lại trang.')
    const key = password ? await backupKey(password) : bidKeys.get(tag)
    const data = await unseal(r.cipher, key, tag)
    if (
      digest(l.legacy ? config.legacy : config, l.lot, me.wallet, data.price, data.salt) !==
      r.digest
    )
      throw Error('Bản sao không khớp.')
    if (!index) bidKeys.set(tag, key)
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
            <b>Giá kín · {opened.data.price} ETH</b>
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
              {bidKeys.has(tag)
                ? 'Để trống để dùng khóa phiên hoặc nhập mật khẩu cũ'
                : 'Mật khẩu của bản sao lưu này'}
              <input
                type="password"
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <button
              className="btn light"
              disabled={busy || (!password && !bidKeys.has(tag))}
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
  const { config, me, link, setDialog, act, tx, now, busy, go, bidKeys } = useApp()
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
  const unlocked = bidKeys.has(tag)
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
  async function submitBid() {
    if (!/^\d{1,9}(\.\d{1,18})?$/.test(price) || parseEther(price) < parseEther(l.floor))
      throw Error('Giá phải đạt mức khởi điểm. Dùng dấu chấm thập phân.')
    const data = { tag, price, salt: hexlify(randomBytes(32)) }
    const hash = digest(l.legacy ? config.legacy : config, l.lot, me.wallet, price, data.salt)
    let previous, proof, key
    {
      if (!updating && pass !== repeat) throw Error('Mật khẩu xác nhận không khớp.')
      key = updating && unlocked ? bidKeys.get(tag) : await backupKey(pass)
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
        value: parseEther(l.deposit),
      })
    if (key) {
      bidKeys.set(tag, key)
      setPass('')
      setRepeat('')
      if (exportFile) downloadBid(l.lot, me.wallet, data, hash)
    }
  }
  async function openBackup() {
    const key = bidKeys.get(tag) ?? (await backupKey(pass))
    const { data } = await current(key)
    bidKeys.set(tag, key)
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
    const offer = config.local
      ? await api('local/offer/' + l.lot)
      : await new Contract(
          contract.address,
          contract.abi,
          new BrowserProvider(window.ethereum),
        ).offers(l.lot, me.wallet)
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
  if (!me.ready && !me.wallet)
    return (
      <button className="btn primary" onClick={link}>
        {config.local ? 'Tạo ví Hardhat' : 'Liên kết MetaMask'}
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
                  Đã cọc {l.deposit} ETH. Bạn có thể tăng hoặc giảm giá trước hạn. Chỉ cam kết cuối
                  cùng có hiệu lực.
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
              {updating ? 'Giá kín mới (ETH)' : 'Giá kín của bạn (ETH)'}
              <input
                value={price}
                disabled={busy}
                inputMode="decimal"
                placeholder={'Tối thiểu ' + l.floor}
                onChange={(e) => {
                  setPrice(e.target.value)
                  setSalt('')
                }}
              />
            </label>
            <>
              {!updating || !unlocked ? (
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
                </>
              ) : (
                <span className="success">Đã mở khóa sao lưu cho phiên này.</span>
              )}
              <p>
                Bidora tự mã hóa và sao lưu trước khi ký. Sau khi tải lại trang, bạn cần mật khẩu
                hoặc tệp JSON để mở giá. Không mở đúng hạn sẽ mất cọc.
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
              <p>Chỉ trả phí mạng. Nếu bằng giá, ưu tiên cam kết cuối được xác nhận sớm hơn.</p>
            )}
            <button
              className="btn primary"
              disabled={busy}
              onClick={() =>
                act(
                  submitBid,
                  updating ? 'Đã cập nhật giá và sao lưu mã hóa.' : 'Đã đặt cọc và gửi cam kết',
                )
              }
            >
              {updating
                ? 'Xác nhận cập nhật · Không cọc thêm'
                : 'Cam kết và cọc ' + l.deposit + ' ETH'}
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
                {unlocked ? (
                  <p className="success">Đã mở khóa bản sao lưu của phiên này.</p>
                ) : (
                  <label>
                    Mật khẩu sao lưu
                    <input
                      type="password"
                      autoComplete="off"
                      value={pass}
                      onChange={(e) => setPass(e.target.value)}
                    />
                  </label>
                )}
                <button
                  className="btn primary"
                  disabled={busy || (!unlocked && !pass)}
                  onClick={() => act(openBackup, 'Đã khôi phục dữ liệu mở giá')}
                >
                  Khôi phục giá mới nhất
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
                  Giá đã cam kết (ETH)
                  <input value={price} readOnly />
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
      {(p === 2 || (l.legacy && p === 4)) &&
        call(now >= l.payEnd ? 'Chốt phiên và xử lý quá hạn' : 'Chốt kết quả', 'finalize')}
      {p >= 2 && (!l.fake || l.collected) && has('Committed') && !has('Revealed') && (
        <p className="notice">Không mở giá hợp lệ. Mất {l.deposit} ETH cọc.</p>
      )}
      {l.legacy &&
        p >= 2 &&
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
      {me.admin && (l.state === 0 || l.legacy) && p < 5 && now < l.payEnd && <Advance l={l} />}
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
                  {p === 6 ? 'Ví bỏ cọc' : 'Giá cao nhất'} · <b>{eth(l.best)} ETH</b> ·{' '}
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
              walletKey +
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
