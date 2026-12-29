import React, { useState, useEffect } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { api, askPin, useApp, money, Copy } from './core'
export default function WalletManager({ verify }) {
  const { me, config, act, busy, block } = useApp()
  const live = me.bank.sepay
  const [payments, setPayments] = useState({ orders: [], issues: [] })
  const [amount, setAmount] = useState(live ? '10000' : '10000000')
  const [cashOut, setCashOut] = useState(false)
  const [rows, setRows] = useState([])
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    const refresh = () =>
      Promise.all([api('bank'), api('sepay')])
        .then(([r, p]) => {
          if (active) {
            setRows(r)
            setPayments(p)
            setError('')
          }
        })
        .catch((e) => {
          if (active) setError(e.message)
        })
    refresh()
    const timer = live
      ? setInterval(() => {
          if (!document.hidden) refresh()
        }, 5000)
      : null
    return () => {
      clearInterval(timer)
      active = false
    }
  }, [block, me.id, me.bank.pending, live])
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
        ) : live ? (
          <SepayForm disabled={busy || !!me.bank.pending} amount={amount} setAmount={setAmount} />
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
      {payments.issues.map((i) => (
        <div key={i.id} className="notice">
          Cần đối chiếu SePay #{i.id} · {i.code || 'Không rõ mã'} · {money(i.amount)} ₫ thật ·{' '}
          {i.reason}. Kiểm tra sao kê trước khi xử lý.
        </div>
      ))}
      <h2>{live ? 'Lịch sử giao dịch' : me.admin ? 'Duyệt nạp và rút' : 'Lịch sử nạp và rút'}</h2>
      {error ? <p className="notice">{error}</p> : !rows.length && <p>Chưa có yêu cầu.</p>}
      {rows.map((r) => {
        const order = payments.orders.find((o) => o.number === r.number)
        if (order) return <SepayReceipt key={r.number} order={order} live={live} admin={me.admin} />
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
            {!live && r.status === 1 && me.admin && (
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
            {!live && r.status === 1 && !me.admin && !r.cashOut && (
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

function SepayForm({ disabled, amount, setAmount }) {
  const { act, me, config } = useApp()
  const valid = /^[1-9][0-9]{4,5}$/.test(amount) && +amount <= 100000
  const credit = valid ? +amount * 1000 : 0
  const limit = Math.floor(Number(me.bank.available) / 1000)
  return (
    <form
      className="panel stack"
      onSubmit={(e) => {
        e.preventDefault()
        act(async () => {
          const pin = await askPin(
            'Tạo mã chuyển ' +
              money(amount) +
              ' ₫ thật để nhận ' +
              money(credit) +
              ' ₫ mô phỏng. Số dư này chỉ dùng trong Bidora.',
          )
          await api('bank', {
            mode: 'sepay',
            amount,
            run: config.run,
            pin,
            nonce: me.walletInfo.nonce,
            cashOut: false,
          })
        }, 'Đã tạo mã. Kiểm tra người nhận trước khi chuyển khoản.')
      }}
    >
      <div className="between">
        <h2>Nạp tiền qua SePay</h2>
        <b>× 1.000</b>
      </div>
      <p className="notice">
        Bạn chuyển tiền thật. Số dư nhận được dùng để đấu giá mô phỏng và không thể rút thành tiền
        thật.
      </p>
      <label>
        Số tiền chuyển khoản thật (VNĐ)
        <input
          inputMode="numeric"
          value={amount}
          required
          maxLength="6"
          onChange={(e) => setAmount(e.target.value)}
        />
      </label>
      <div className="chips">
        {[10000, 20000, 50000, 100000].map((v) => (
          <button
            type="button"
            key={v}
            disabled={v > limit}
            className={+amount === v ? 'active' : ''}
            onClick={() => setAmount(String(v))}
          >
            {money(v)} ₫
          </button>
        ))}
      </div>
      <small>Từ 10.000 đến 100.000 ₫ mỗi lần · Hạn mức còn lại {money(limit)} ₫ thật</small>
      <div className="between">
        <span>Nhận trong Bidora</span>
        <h3>{money(credit)} ₫ mô phỏng</h3>
      </div>
      <button className="btn primary" disabled={!valid || +amount > limit || disabled}>
        {me.bank.pending ? 'Đang có yêu cầu chờ xử lý' : 'Tạo mã VietQR'}
      </button>
    </form>
  )
}
function SepayReceipt({ order: o, admin, live }) {
  const qr = new URLSearchParams({
    bank: o.bank,
    acc: o.account,
    des: o.code,
    amount: String(o.amount),
    template: 'compact',
  })
  const expires = new Date(o.expires)
  const waiting = o.state === 'WAITING' && expires > Date.now()
  const status = {
    WAITING: waiting ? 'Chờ chuyển khoản' : 'Hết hạn',
    RECEIVED: 'Đang cộng số dư',
    CREDITED: 'Đã cộng số dư',
    EXPIRING: 'Hết hạn',
    EXPIRED: 'Hết hạn',
  }
  return (
    <section className="panel stack">
      <div className="between">
        <h3>SePay · {o.code}</h3>
        <b>{status[o.state]}</b>
      </div>
      <p>
        {money(o.amount)} ₫ thật → {money(o.credit)} ₫ mô phỏng
      </p>
      {admin && (
        <div>
          Tài khoản <Copy value={o.owner} /> · Yêu cầu #{o.number}
        </div>
      )}
      {o.payment && <small>Giao dịch SePay #{o.payment}</small>}
      {live && waiting && !admin && (
        <>
          <img
            style={{ width: 250, maxWidth: '100%', alignSelf: 'center' }}
            referrerPolicy="no-referrer"
            alt="VietQR chuyển khoản"
            src={'https://vietqr.app/img?' + qr}
          />
          <div>
            <b>{o.holder}</b>
            <p>
              {o.bank} · {o.account}
            </p>
          </div>
          <div>
            Nội dung <Copy value={o.code} label={o.code} />
          </div>
          <p className="notice">
            Kiểm tra đúng người nhận, số tiền và nội dung. Chỉ chuyển một lần trước{' '}
            {expires.toLocaleString('vi-VN')}. Nếu đã chuyển, chờ đối soát hoặc liên hệ Admin kèm mã
            trên.
          </p>
        </>
      )}
    </section>
  )
}
