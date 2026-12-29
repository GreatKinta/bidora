import React, { useState, useEffect } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { api, askPin, useApp, money, Copy } from './core'
export default function WalletManager({ verify }) {
  const { me, config, act, busy, block } = useApp()
  const [amount, setAmount] = useState('10000000')
  const [cashOut, setCashOut] = useState(false)
  const [rows, setRows] = useState([])
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    api('bank')
      .then((r) => {
        if (active) {
          setRows(r)
          setError('')
        }
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [block, me.id, me.bank.pending])
  const action = cashOut ? 'Rút' : 'Nạp'
  return (
    <div className="stack">
      {!me.emailOk ? (
        <button className="btn dark" onClick={verify}>
          Xác minh email để tạo PIN
        </button>
      ) : !me.bank.hasPin ? (
        <form
          className="panel stack"
          onSubmit={(e) => {
            e.preventDefault()
            const { pin, repeat, password } = Object.fromEntries(new FormData(e.currentTarget))
            act(async () => {
              if (pin !== repeat) throw Error('PIN xác nhận chưa khớp.')
              await api('pin', { pin, password })
            }, 'Đã tạo PIN giao dịch.')
          }}
        >
          <h2>Tạo PIN giao dịch</h2>
          <p>
            Nhập PIN khi đặt giá, xác nhận thanh toán hoặc chuyển tiền. Dùng mã riêng cho bản demo.
          </p>
          <label>
            Mật khẩu đăng nhập
            <input required type="password" autoComplete="current-password" name="password" />
          </label>
          <div className="row">
            {['pin', 'repeat'].map((name) => (
              <label key={name}>
                {name === 'pin' ? 'PIN mới (6 số)' : 'Nhập lại PIN'}
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  required
                  name={name}
                  pattern="[0-9]{6}"
                  maxLength={6}
                />
              </label>
            ))}
          </div>
          <button className="btn primary" disabled={busy}>
            Tạo PIN
          </button>
        </form>
      ) : (
        !me.admin &&
        (!me.ready ? (
          <button className="btn dark" onClick={verify}>
            Hoàn tất xác minh để nạp và rút
          </button>
        ) : (
          <form
            className="panel stack"
            onSubmit={(e) => {
              e.preventDefault()
              act(async () => {
                const pin = await askPin(action + ' ' + money(amount) + ' ₫ · Chờ Admin duyệt')
                await api('bank', {
                  run: config.run,
                  pin,
                  amount,
                  cashOut,
                  nonce: me.walletInfo.nonce,
                })
              }, 'Đã gửi yêu cầu. Số tiền được giữ đến khi Admin duyệt.')
            }}
          >
            <div className="between">
              <h2>Ngân hàng mô phỏng</h2>
              <b>{money(me.bank.available)} ₫</b>
            </div>
            <p>
              Số dư ban đầu 100.000.000 ₫. Không chuyển tiền thật. Nếu Admin từ chối, hệ thống trả
              tiền về tài khoản đã bị trừ.
            </p>
            <div className="chips">
              {['Nạp vào Bidora', 'Rút về ngân hàng'].map((label, i) => (
                <button
                  type="button"
                  key={label}
                  className={cashOut === !!i ? 'active' : ''}
                  onClick={() => setCashOut(!!i)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label>
              Số tiền (VNĐ)
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                inputMode="numeric"
                maxLength={15}
                pattern="[1-9][0-9]{0,14}"
              />
            </label>
            <button disabled={busy || !!me.bank.pending} className="btn primary">
              {me.bank.pending
                ? 'Đang chờ duyệt'
                : action + ' ' + (/^[1-9]\d{0,14}$/.test(amount) ? money(amount) + ' ₫' : '')}
            </button>
          </form>
        ))
      )}
      <h2>{me.admin ? 'Duyệt nạp và rút' : 'Lịch sử nạp và rút'}</h2>
      {error ? <p className="notice">{error}</p> : !rows.length && <p>Chưa có yêu cầu.</p>}
      {rows.map((r) => {
        const label = (r.cashOut ? 'Rút' : 'Nạp') + ' ' + money(r.amount) + ' ₫ · #' + r.number
        return (
          <section className="panel stack" key={r.number}>
            <div className="between">
              <h3>{label}</h3>
              <b>{['', 'Chờ duyệt', 'Đã duyệt', 'Đã từ chối'][r.status]}</b>
            </div>
            <div className="row">
              Tài khoản <Copy value={r.owner} /> Giao dịch <Copy value={r.hash} />
            </div>
            {r.status === 1 && me.admin && (
              <div className="row">
                {[true, false].map((approved) => {
                  const text = approved ? 'Duyệt' : 'Từ chối'
                  return (
                    <button
                      key={text}
                      className={'btn ' + (approved ? 'primary' : 'light')}
                      disabled={busy || !me.bank.hasPin}
                      onClick={() =>
                        act(async () => {
                          const pin = await askPin(text + ' · ' + label)
                          await api('bank/review', {
                            run: config.run,
                            pin,
                            number: r.number,
                            approved,
                          })
                        }, 'Đã xử lý yêu cầu.')
                      }
                    >
                      {text}
                    </button>
                  )
                })}
              </div>
            )}
            {r.status === 1 && !me.admin && !r.cashOut && (
              <div className="row">
                <QRCodeSVG
                  size={100}
                  marginSize={3}
                  value={'BIDORA-DEMO|VND|' + r.number + '|' + r.amount + '|' + r.hash}
                />
                <small>QR đối chiếu yêu cầu mô phỏng. Không dùng với ứng dụng ngân hàng.</small>
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
