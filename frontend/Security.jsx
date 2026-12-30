import React, { useState, useEffect, useCallback } from 'react'
import { api, useApp, date } from './core'
import { ShieldCheck, LockKeyhole, FileCheck2, Mail, RefreshCw } from 'lucide-react'
export function fileData(file) {
  if (!file?.size) return ''
  if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type) || file.size > 1300000)
    throw Error('Dùng ảnh JPG, PNG hoặc WebP dưới 1,3 MB.')
  return new Promise((ok, no) => {
    const r = new FileReader()
    r.onload = () => ok(r.result)
    r.onerror = no
    r.readAsDataURL(file)
  })
}
function otpField(code, setCode) {
  return (
    <label>
      Mã OTP · 5 phút
      <input
        required
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        placeholder="6 chữ số"
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
    </label>
  )
}
export function DemoMailbox({ resetEmail = '', onPick, refreshKey = 0, full = false }) {
  const { config } = useApp()
  const [items, setItems] = useState([])
  const [email, setEmail] = useState('')
  const [restricted, setRestricted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const load = useCallback(async () => {
    if (!config?.demoMail) return
    setLoading(true)
    setErr('')
    try {
      const data = resetEmail
        ? await api('mailbox/reset', { email: resetEmail })
        : await api('mailbox')
      setItems(data.messages || [])
      setEmail(data.email || resetEmail)
      setRestricted(!!data.restricted)
    } catch (e) {
      setErr(e.message || 'Không thể tải hộp thư.')
    } finally {
      setLoading(false)
    }
  }, [config?.demoMail, resetEmail])
  useEffect(() => {
    load()
  }, [load, refreshKey])
  if (!config?.demoMail) return null
  const shown = full ? items : items.slice(0, 3)
  return (
    <div className={'mailbox stack compact' + (full ? ' mailboxFull' : '')}>
      <div className="between">
        <span className="row mailTitle">
          <Mail size={16} />
          <b>{full ? email || 'Hộp thư của tôi' : 'Hộp thư OTP của bạn'}</b>
        </span>
        <button type="button" className="link row" disabled={loading} onClick={load}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Làm mới
        </button>
      </div>
      {restricted ? (
        <p className="notice">
          Tài khoản quản trị chỉ xem mã OTP trong Mailpit cục bộ trên máy chủ.
        </p>
      ) : err ? (
        <p className="notice">{err}</p>
      ) : !shown.length ? (
        <small>{loading ? 'Đang tải hộp thư…' : 'Chưa có thư nào cho tài khoản này.'}</small>
      ) : (
        <div className="mailList">
          {shown.map((m) => {
            const match = onPick && m.text.match(/\b(\d{6})\b/)
            const stamp = m.date && !Number.isNaN(Date.parse(m.date))
              ? new Date(m.date).toLocaleString('vi-VN')
              : ''
            return (
              <div className="mailItem stack compact" key={m.id}>
                <div className="between">
                  <b>{m.subject || 'Thông báo Bidora'}</b>
                  {stamp && <small>{stamp}</small>}
                </div>
                <p className="mailBody">{m.text}</p>
                {match && (
                  <button
                    type="button"
                    className="btn light mailPick"
                    onClick={() => onPick(match[1])}
                  >
                    Điền mã {match[1]}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
export function Verify() {
  const { me, act, busy, setDialog, config } = useApp()
  const [code, setCode] = useState('')
  const [tick, setTick] = useState(0)
  return (
    <form
      className="stack compact"
      onSubmit={(e) => {
        e.preventDefault()
        const data = Object.fromEntries(new FormData(e.currentTarget))
        act(async () => {
          await api('email', data)
          setCode('')
          setDialog('')
          location.hash = 'account'
        }, 'Email đã xác minh')
      }}
    >
      <p>Nhập mã đã gửi tới {me?.email || 'email của bạn'}.</p>
      {config?.demoMail && <DemoMailbox refreshKey={tick} onPick={setCode} />}
      {otpField(code, setCode)}
      <button className="btn primary" disabled={busy}>
        Xác minh email
      </button>
      <button
        type="button"
        className="link"
        disabled={busy}
        onClick={() =>
          act(async () => {
            await api('email', {})
            setTick((t) => t + 1)
          }, 'Đã gửi lại mã')
        }
      >
        Gửi lại sau 60 giây
      </button>
    </form>
  )
}
export function Passwords({ reset = false }) {
  const { act, busy, setDialog, config } = useApp()
  const [sent, set] = useState(false)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [tick, setTick] = useState(0)
  return (
    <form
      className="stack compact"
      onSubmit={(e) => {
        e.preventDefault()
        const f = e.currentTarget,
          data = Object.fromEntries(new FormData(f))
        act(
          async () => {
            if (sent && data.confirm !== data.password) throw Error('Mật khẩu xác nhận chưa khớp.')
            await api('password/' + (reset ? 'reset' : 'change'), data)
            if (sent) {
              f.reset()
              setCode('')
              if (reset) {
                setEmail('')
                setDialog('login')
              }
            } else {
              setCode('')
              setTick((t) => t + 1)
            }
            set(!sent)
          },
          sent ? 'Mật khẩu đã cập nhật' : 'Kiểm tra email để lấy mã OTP',
        )
      }}
    >
      {reset ? (
        <label>
          Email
          <input
            name="email"
            type="email"
            required
            readOnly={sent}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
      ) : (
        <label>
          Mật khẩu hiện tại
          <input name="current" type="password" autoComplete="current-password" required />
        </label>
      )}
      {sent && (
        <>
          {config?.demoMail && (
            <DemoMailbox resetEmail={reset ? email : ''} refreshKey={tick} onPick={setCode} />
          )}
          {otpField(code, setCode)}
          <label>
            Mật khẩu mới
            <input
              name="password"
              minLength={8}
              required
              autoComplete="new-password"
              type="password"
            />
          </label>
          <label>
            Nhập lại mật khẩu
            <input
              name="confirm"
              minLength={8}
              required
              autoComplete="new-password"
              type="password"
            />
          </label>
        </>
      )}
      <button disabled={busy} className="btn dark">
        {sent ? 'Đặt mật khẩu mới' : 'Gửi OTP qua email'}
      </button>
      {sent && (
        <button
          type="button"
          className="link"
          onClick={() => {
            set(false)
            setCode('')
          }}
        >
          Quay lại để gửi mã mới
        </button>
      )}
    </form>
  )
}
const kycNames = {
  OK: 'Đã xác minh',
  NONE: 'Chưa nộp',
  REJECTED: 'Cần bổ sung',
  PENDING: 'Đang chờ duyệt',
}
function Review({ person: p }) {
  const { act, busy } = useApp()
  const [doc, set] = useState(),
    [note, reason] = useState('')
  const decide = (approve) =>
    act(async () => {
      await api('kyc', { id: p.id, approve, note })
      set(null)
    }, 'Đã xử lý hồ sơ')
  return (
    <article className="panel stack">
      <div className="between">
        <div>
          <h3>{p.name}</h3>
          <p>{p.email}</p>
        </div>
        <button
          className="btn light"
          onClick={() => act(async () => set(await api('identity/' + p.id)), 'Đã mở hồ sơ')}
        >
          Xem hồ sơ
        </button>
      </div>
      {doc && (
        <>
          <p>CCCD mô phỏng · {doc.number}</p>
          <p>Ví hiện tại · {p.wallet}</p>
          <input
            value={note}
            onChange={(e) => reason(e.target.value)}
            placeholder="Lý do khi cần bổ sung"
          />
          <div className="row">
            <button className="btn primary" disabled={busy} onClick={() => decide(true)}>
              Duyệt KYC
            </button>
            <button
              className="btn light"
              disabled={busy || note.trim().length < 3}
              onClick={() => decide(false)}
            >
              Từ chối
            </button>
          </div>
        </>
      )}
    </article>
  )
}
export function Security({ passwordOnly = false, manage }) {
  const { me, act, busy, now } = useApp()
  if (passwordOnly)
    return (
      <section className="panel stack">
        <h3>Đổi mật khẩu</h3>
        <Passwords />
      </section>
    )
  const waiting = me.people.filter((p) => p.kyc === 'PENDING')
  if (me.admin)
    return (
      <section className="stack">
        <h2>Hồ sơ KYC chờ duyệt · {waiting.length}</h2>
        {waiting.map((p) => (
          <Review person={p} key={p.id} />
        ))}
        {!waiting.length && <div className="panel">Không có yêu cầu mới.</div>}
      </section>
    )
  return (
    <div className="workgrid">
      <div className="stack">
        <section className="panel stack">
          <div className="between">
            <h2 className="row">
              <ShieldCheck /> Danh tính
            </h2>
            <b>{kycNames[me.kyc]}</b>
          </div>
          {!me.emailOk ? (
            <Verify />
          ) : me.kyc === 'PENDING' ? (
            <p>Admin đang kiểm tra hồ sơ. Bạn có thể tiếp tục xem các phiên đấu giá.</p>
          ) : me.kyc !== 'OK' || me.recheck ? (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                const f = new FormData(e.currentTarget)
                act(async () => {
                  await api('identity', { number: f.get('number') })
                }, 'Đã gửi hồ sơ xác minh')
              }}
            >
              {me.kycNote && <p>{me.kycNote}</p>}
              <p className="notice">Chỉ dùng số CCCD mô phỏng. Mỗi số dùng cho một tài khoản.</p>
              <label>
                Số CCCD mô phỏng
                <input
                  name="number"
                  inputMode="numeric"
                  autoComplete="off"
                  pattern="[0-9]{12}"
                  minLength={12}
                  maxLength={12}
                  placeholder="12 chữ số"
                  required
                />
              </label>
              <button className="btn primary" disabled={busy}>
                <FileCheck2 size={18} /> Gửi Admin xét duyệt
              </button>
            </form>
          ) : (
            <>
              <p className="success">Email, hồ sơ và ví đã xác minh.</p>
              <button className="btn light" onClick={manage}>
                Quản lý ví VNĐ
              </button>
            </>
          )}
        </section>
      </div>
      <div className="stack">
        <section className="panel stack">
          <h3 className="row">
            <LockKeyhole size={18} /> Đổi mật khẩu
          </h3>
          <Passwords />
        </section>
        {!me.admin && (
          <div className="panel stack compact">
            <b>Điểm người bán · {me.reputation}/100</b>
            {['buyUntil', 'sellUntil'].map(
              (k, i) =>
                me[k] > now && (
                  <p className="notice" key={k}>
                    Khóa {i ? 'bán' : 'đấu giá'}{' '}
                    {me[k] === 2147483647 ? 'vĩnh viễn' : 'đến ' + date(me[k])}
                  </p>
                ),
            )}
          </div>
        )}
      </div>
    </div>
  )
}
const incidentNames = {
  ABSENT: 'Không mở giá',
  DEFAULT: 'Bỏ thanh toán',
  NO_RETURN: 'Không gửi trả',
  NO_SHIP: 'Không gửi hàng',
  FAKE: 'Hàng giả',
  FAULT: 'Lỗi người bán',
  SUCCESS: 'Giao dịch thành công',
}
export function Violations() {
  const { me, go, config } = useApp()
  return (
    <div className="panel stack">
      <h3>Lịch sử uy tín và vi phạm</h3>
      {!me.history.length && <p>Chưa có lịch sử.</p>}
      {me.history.map((e) => (
        <div className="line" key={e.id}>
          {!e.id.startsWith(config.run + ':') ? (
            <span>Phiên cũ #{e.lot}</span>
          ) : (
            <button className="link" onClick={() => go('lot/' + e.lot)}>
              Phiên #{e.lot}
            </button>
          )}
          <span>
            {incidentNames[e.kind]} · {date(e.stamp)}
          </span>
          <b>
            {me.admin ? me.people.find((p) => p.id === e.userId)?.name : ''}{' '}
            {e.points ? -e.points + ' điểm' : ''}
          </b>
        </div>
      ))}
    </div>
  )
}
