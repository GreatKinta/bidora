import React, { useState } from 'react'
import { api, useApp, linkWallet, transact, short, date, eth } from './core'
import { ShieldCheck, LockKeyhole, FileCheck2 } from 'lucide-react'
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
const pin = (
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
    />
  </label>
)
export function Verify() {
  const { me, act, busy, setDialog, config } = useApp()
  return (
    <form
      className="stack compact"
      onSubmit={(e) => {
        e.preventDefault()
        const data = Object.fromEntries(new FormData(e.currentTarget))
        act(async () => {
          await api('email', data)
          setDialog('')
          location.hash = 'account'
        }, 'Email đã xác minh')
      }}
    >
      <p>Nhập mã đã gửi tới {me?.email || 'email của bạn'}.</p>
      {config.demoMail && (
        <a
          className="link"
          href={'http://127.0.0.1:' + config.mailPort}
          target="_blank"
          rel="noreferrer"
        >
          Mở hộp thư Mailpit ↗
        </a>
      )}
      {pin}
      <button className="btn primary" disabled={busy}>
        Xác minh email
      </button>
      <button
        type="button"
        className="link"
        disabled={busy}
        onClick={() => act(() => api('email', {}), 'Đã gửi lại mã')}
      >
        Gửi lại sau 60 giây
      </button>
    </form>
  )
}
export function Passwords({ reset = false }) {
  const { act, busy, setDialog, config } = useApp()
  const [sent, set] = useState(false)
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
              if (reset) setDialog('login')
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
          <input name="email" type="email" required readOnly={sent} />
        </label>
      ) : (
        <label>
          Mật khẩu hiện tại
          <input name="current" type="password" autoComplete="current-password" required />
        </label>
      )}
      {sent && (
        <>
          {pin}
          {config.demoMail && (
            <a
              target="_blank"
              rel="noreferrer"
              className="link"
              href={'http://127.0.0.1:' + config.mailPort}
            >
              Mở Mailpit ↗
            </a>
          )}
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
        <button type="button" className="link" onClick={() => set(false)}>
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
          <p>
            {doc.fullName} · {doc.dob} · CCCD {doc.number}
          </p>
          <div className="proofs">
            {doc.photos.map((src, i) => (
              <img key={i} src={src} alt={['Mặt trước', 'Mặt sau', 'Chân dung'][i]} />
            ))}
          </div>
          <p>Ví hiện tại · {p.wallet}</p>
          {p.pendingWallet && (
            <div className="notice">
              Yêu cầu đổi sang {p.pendingWallet} {p.lost ? ' · Báo mất ví cũ' : ''}
            </div>
          )}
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
export function Security() {
  const { me, act, busy, now, config, link, local } = useApp()
  const [lost, setLost] = useState(false)
  const waiting = me.people.filter((p) => p.kyc === 'PENDING')
  return (
    <div className="workgrid">
      <div className="stack">
        {me.admin ? (
          <>
            <h2>Hồ sơ chờ duyệt · {waiting.length}</h2>
            {waiting.map((p) => (
              <Review person={p} key={p.id} />
            ))}
            {!waiting.length && <div className="panel">Không có yêu cầu mới.</div>}
          </>
        ) : (
          <section className="panel stack">
            <div className="between">
              <h2 className="row">
                <ShieldCheck /> Danh tính
              </h2>
              <b>{kycNames[me.kyc]}</b>
            </div>
            {!me.emailOk ? (
              <Verify />
            ) : !me.wallet ? (
              <button className="btn dark" onClick={link}>
                {local ? 'Tạo ví Hardhat' : 'Liên kết MetaMask'}
              </button>
            ) : me.kyc === 'PENDING' ? (
              <p>Admin đang kiểm tra hồ sơ. Bạn có thể tiếp tục xem các phiên đấu giá.</p>
            ) : me.kyc !== 'OK' || me.pendingWallet || me.recheck ? (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  const f = new FormData(e.currentTarget)
                  act(async () => {
                    const photos = await Promise.all(f.getAll('photo').map(fileData))
                    await api('identity', {
                      fullName: f.get('name'),
                      number: f.get('number'),
                      dob: f.get('dob'),
                      photos,
                    })
                  }, 'Đã gửi hồ sơ xác minh')
                }}
              >
                {me.pendingWallet && (
                  <strong>Xác minh lại để đổi sang {short(me.pendingWallet)}</strong>
                )}
                {me.kycNote && <p>{me.kycNote}</p>}
                <p className="notice">
                  KYC mô phỏng · Chỉ dùng giấy tờ và ảnh giả lập. Không tải dữ liệu thật.
                </p>
                <label>
                  Họ tên
                  <input name="name" defaultValue={me.name} minLength={3} required />
                </label>
                <label>
                  Ngày sinh
                  <input type="date" name="dob" required />
                </label>
                <label>
                  Số CCCD giả lập
                  <input name="number" pattern="[0-9]{12}" placeholder="12 chữ số" required />
                </label>
                {['Mặt trước', 'Mặt sau', 'Chân dung'].map((k) => (
                  <label key={k}>
                    {k}
                    <input
                      type="file"
                      name="photo"
                      accept="image/jpeg,image/png,image/webp"
                      required
                    />
                  </label>
                ))}
                <button className="btn primary" disabled={busy}>
                  <FileCheck2 size={18} /> Gửi Admin xét duyệt
                </button>
              </form>
            ) : (
              <>
                <p className="success">Email, hồ sơ và ví đã xác minh.</p>
                <details hidden={local && me.localAvailable}>
                  <summary>Yêu cầu đổi ví</summary>
                  <div className="stack compact">
                    <p>
                      Hoàn tất nghĩa vụ và rút hết tiền trước khi chuyển sang ví mới.{' '}
                      {local
                        ? 'Gửi yêu cầu cấp địa chỉ Hardhat rồi nộp lại KYC.'
                        : 'Chọn ví mới trong MetaMask, ký và nộp lại KYC.'}{' '}
                      Tiền cũ không chuyển theo.
                    </p>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={lost}
                        onChange={(e) => setLost(e.target.checked)}
                      />{' '}
                      Tôi đã mất quyền truy cập ví cũ
                    </label>
                    <button
                      disabled={busy}
                      className="btn light"
                      onClick={() =>
                        act(
                          () =>
                            local
                              ? api('local/link', { swap: true, lost })
                              : linkWallet(null, true, lost),
                          'Hãy nộp hồ sơ xác minh lại',
                        )
                      }
                    >
                      {local ? 'Yêu cầu ví Hardhat mới' : 'Ký bằng ví mới'}
                    </button>
                  </div>
                </details>
              </>
            )}
            {me.oldWallets.map((w) => (
              <button
                key={w.address}
                className="btn light"
                onClick={() =>
                  act(() => transact(config, w.address, 'withdraw'), 'Đã rút bằng ví cũ')
                }
              >
                Rút với ví cũ {short(w.address)}
              </button>
            ))}
          </section>
        )}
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
  const { me, go } = useApp()
  return (
    <div className="panel stack">
      <h3>Lịch sử uy tín và vi phạm</h3>
      {!me.history.length && <p>Chưa có lịch sử.</p>}
      {me.history.map((e) => (
        <div className="line" key={e.id}>
          <button className="link" onClick={() => go('lot/' + e.lot)}>
            Phiên #{e.lot}
          </button>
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
