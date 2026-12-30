import React, { useState, useEffect } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { api, askPin, useApp, money, Copy } from './core'

const defaultBanks = [
  'MBBank',
  'Vietcombank',
  'Techcombank',
  'VietinBank',
  'BIDV',
  'ACB',
  'VPBank',
  'TPBank',
  'Sacombank',
  'Agribank',
  'VIB',
  'MSB',
  'HDBank',
  'OCB',
  'SHB',
]

export default function WalletManager({ verify }) {
  const { me, config, act, busy, block } = useApp()
  const live = me.bank.sepay
  const [payments, setPayments] = useState({
    orders: [],
    issues: [],
    banks: defaultBanks,
    totalIn: 0,
    totalOut: 0,
    reserve: 0,
    fetchedAt: 0,
  })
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
            setPayments({ ...p, fetchedAt: Date.now() })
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
  const waitingPayouts = payments.orders.filter((o) => o.cashOut && o.waiting)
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
      ) : live && me.admin ? (
        <section className="panel stack">
          <div className="between">
            <h2>Quỹ đối soát & Chi trả SePay</h2>
            <b>{waitingPayouts.length} lệnh rút chờ chuyển</b>
          </div>
          <div className="adminStats">
            <div>
              <small>Tổng tiền thật đã thu</small>
              <h3>{money(payments.totalIn || 0)} ₫</h3>
            </div>
            <div>
              <small>Đã chi / Đang giữ lệnh rút</small>
              <h3>{money(payments.totalOut || 0)} ₫</h3>
            </div>
            <div>
              <small>Quỹ tiền thật khả dụng</small>
              <h3>{money(payments.reserve || 0)} ₫</h3>
            </div>
          </div>
          <small>
            Quét mã VietQR trên từng lệnh rút bên dưới để chuyển khoản cho người dùng. Nếu SePay đã
            bật webhook Tiền ra, hệ thống tự động chốt lệnh ngay sau khi chuyển; hoặc bấm xác nhận
            thủ công bằng PIN Admin.
          </small>
        </section>
      ) : (
        !me.admin &&
        (!me.ready ? (
          <button className="btn dark" onClick={verify}>
            Hoàn tất xác minh để nạp và rút
          </button>
        ) : live ? (
          <SepayForm
            disabled={busy || !!me.bank.pending}
            amount={amount}
            setAmount={setAmount}
            cashOut={cashOut}
            setCashOut={setCashOut}
            payments={payments}
          />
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
        if (order)
          return (
            <SepayReceipt
              key={r.number}
              order={order}
              fetchedAt={payments.fetchedAt}
              live={live}
              admin={me.admin}
            />
          )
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

function loadSavedBank(banks) {
  try {
    const saved = JSON.parse(localStorage.getItem('bidora_payout_bank') || '{}')
    return {
      bank: banks.includes(saved.bank) ? saved.bank : banks[0],
      account: typeof saved.account === 'string' ? saved.account : '',
      holder: typeof saved.holder === 'string' ? saved.holder : '',
    }
  } catch {
    return { bank: banks[0], account: '', holder: '' }
  }
}

function SepayForm({ disabled, amount, setAmount, cashOut, setCashOut, payments }) {
  const { act, me, config, tx, busy } = useApp()
  const banks = payments.banks?.length ? payments.banks : defaultBanks
  const [recipient, setRecipient] = useState(() => loadSavedBank(banks))
  const [simWithdraw, setSimWithdraw] = useState('1000000')
  const depositLimit = Math.floor(Number(me.bank.available) / 1000)
  const walletMaxReal = Number(BigInt(me.walletInfo?.vnd || 0) / 1000n)
  const reserveMaxReal = Number(payments.reserve ?? 0)
  const maxWithdrawReal = Math.min(2000000, walletMaxReal, reserveMaxReal)
  const maxWithdrawSim = maxWithdrawReal * 1000

  const validDeposit = /^[1-9][0-9]{4,5}$/.test(amount) && +amount >= 10000 && +amount <= 100000
  const cleanSim = simWithdraw.trim()
  const validSimFormat = /^[1-9][0-9]{5,11}$/.test(cleanSim)
  const simNum = validSimFormat ? Number(cleanSim) : 0
  const validWithdraw =
    validSimFormat && simNum >= 1000000 && simNum % 1000 === 0 && simNum <= 2000000000
  const realOut = validWithdraw ? Math.floor(simNum / 1000) : 0
  const credit = cashOut ? (validWithdraw ? simNum : 0) : validDeposit ? +amount * 1000 : 0

  const cleanAcc = recipient.account.trim()
  const cleanHolder = recipient.holder.trim().toUpperCase()
  const bankValid =
    !cashOut ||
    (banks.includes(recipient.bank) && /^[0-9A-Za-z]{4,25}$/.test(cleanAcc) && cleanHolder.length >= 2)
  const withdrawPresets = [
    ...[1000000, 5000000, 10000000, 20000000].filter(
      (v) => v <= maxWithdrawSim || maxWithdrawSim === 0,
    ),
    ...(maxWithdrawSim >= 1000000 &&
    ![1000000, 5000000, 10000000, 20000000].includes(maxWithdrawSim)
      ? [maxWithdrawSim]
      : []),
  ]
  const withdrawError =
    cashOut && cleanSim
      ? !validSimFormat || simNum < 1000000
        ? 'Số dư rút tối thiểu là 1.000.000 ₫ (tương đương 1.000 ₫ thật).'
        : simNum % 1000 !== 0
          ? 'Nhập bội số của 1.000 ₫ (3 chữ số cuối là 000) để quy đổi chẵn sang tiền thật.'
          : simNum > maxWithdrawSim
            ? 'Vượt quá mức rút khả dụng hiện tại (' + money(maxWithdrawSim) + ' ₫).'
            : ''
      : ''
  const canSubmit = cashOut
    ? validWithdraw && simNum <= maxWithdrawSim && bankValid && !disabled
    : validDeposit && +amount <= depositLimit && !disabled

  return (
    <form
      className="panel stack"
      onSubmit={(e) => {
        e.preventDefault()
        act(
          async () => {
            if (cashOut) {
              localStorage.setItem(
                'bidora_payout_bank',
                JSON.stringify({ bank: recipient.bank, account: cleanAcc, holder: cleanHolder }),
              )
              const pin = await askPin(
                'Rút ' +
                  money(credit) +
                  ' ₫ ví Bidora → Nhận ' +
                  money(realOut) +
                  ' ₫ thật về ' +
                  recipient.bank +
                  ' · ' +
                  cleanAcc +
                  ' (' +
                  cleanHolder +
                  ')',
              )
              await api('bank', {
                mode: 'sepay',
                cashOut: true,
                amount: String(realOut),
                bank: recipient.bank,
                account: cleanAcc,
                holder: cleanHolder,
                run: config.run,
                pin,
                nonce: me.walletInfo.nonce,
              })
            } else {
              const pin = await askPin(
                'Tạo mã chuyển ' +
                  money(amount) +
                  ' ₫ thật để nhận ' +
                  money(credit) +
                  ' ₫ mô phỏng.',
              )
              await api('bank', {
                mode: 'sepay',
                amount,
                run: config.run,
                pin,
                nonce: me.walletInfo.nonce,
                cashOut: false,
              })
            }
          },
          cashOut
            ? 'Đã gửi lệnh rút tiền và tạm khóa số dư. Chờ chuyển khoản về tài khoản của bạn.'
            : 'Đã tạo mã. Kiểm tra người nhận trước khi chuyển khoản.',
        )
      }}
    >
      <div className="between">
        <h2>{cashOut ? 'Rút tiền về ngân hàng' : 'Nạp tiền qua SePay'}</h2>
        <b>{cashOut ? '÷ 1.000' : '× 1.000'}</b>
      </div>
      <div className="chips">
        {['Nạp qua VietQR', 'Rút về ngân hàng'].map((label, i) => (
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
      {cashOut ? (
        <>
          {BigInt(me.balance || 0) > 0n && (
            <div className="claimBanner between">
              <small>
                Bạn đang có <b>{money(me.balance)} ₫</b> đã quyết toán trên hợp đồng đấu giá chưa
                rút về ví.
              </small>
              <button
                type="button"
                className="btn dark"
                disabled={busy}
                onClick={() => act(() => tx('withdraw'), 'Đã rút số dư hợp đồng về ví')}
              >
                Rút về ví trước
              </button>
            </div>
          )}
          <p className="notice">
            Rút từ <b>1.000.000 ₫</b> số dư ví trở lên (quy đổi 1.000 ₫ ví = 1 ₫ thật, trong phạm vi
            quỹ tiền thật SePay trên sàn). Số dư rút sẽ tạm khóa trên hợp đồng cho đến khi hoàn tất.
          </p>
          <div className="row">
            <label>
              Ngân hàng nhận
              <select
                value={recipient.bank}
                onChange={(e) => setRecipient({ ...recipient, bank: e.target.value })}
              >
                {banks.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Số tài khoản nhận
              <input
                required
                value={recipient.account}
                pattern="[0-9A-Za-z]{4,25}"
                maxLength={25}
                placeholder="VD: 0123456789"
                onChange={(e) => setRecipient({ ...recipient, account: e.target.value })}
              />
            </label>
          </div>
          <label>
            Tên chủ tài khoản (viết không dấu)
            <input
              required
              minLength={2}
              maxLength={80}
              value={recipient.holder}
              placeholder="VD: NGUYEN VAN A"
              onChange={(e) => setRecipient({ ...recipient, holder: e.target.value })}
            />
          </label>
          <label>
            Số dư ví Bidora muốn rút (VNĐ · tối thiểu 1.000.000)
            <input
              inputMode="numeric"
              value={simWithdraw}
              required
              maxLength={10}
              placeholder="VD: 1000000"
              onChange={(e) => setSimWithdraw(e.target.value)}
            />
          </label>
          {withdrawError && (
            <p className="notice" role="alert">
              {withdrawError}
            </p>
          )}
          <div className="chips">
            {withdrawPresets.map((v) => (
              <button
                type="button"
                key={v}
                disabled={v > maxWithdrawSim}
                className={simNum === v ? 'active' : ''}
                onClick={() => setSimWithdraw(String(v))}
              >
                {v === maxWithdrawSim && ![1000000, 5000000, 10000000, 20000000].includes(v)
                  ? 'Tối đa · ' + money(v) + ' ₫'
                  : money(v) + ' ₫'}
              </button>
            ))}
          </div>
          <small>
            Rút tối đa hiện tại: <b>{money(maxWithdrawSim)} ₫</b> ví Bidora (Số dư ví của bạn:{' '}
            {money(me.walletInfo?.vnd || 0)} ₫ · Quỹ SePay khả dụng: {money(reserveMaxReal)} ₫ thật)
          </small>
          <div className="between">
            <span>Nhận chuyển khoản ngân hàng</span>
            <h3>{money(realOut)} ₫ thật</h3>
          </div>
        </>
      ) : (
        <>
          <p className="notice">
            Bạn chuyển tiền thật để nhận số dư đấu giá (× 1.000). Có thể yêu cầu rút lại về tài khoản
            ngân hàng từ 1.000.000 ₫ số dư ví trở lên.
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
                disabled={v > depositLimit}
                className={+amount === v ? 'active' : ''}
                onClick={() => setAmount(String(v))}
              >
                {money(v)} ₫
              </button>
            ))}
          </div>
          <small>
            Từ 10.000 đến 100.000 ₫ mỗi lần · Hạn mức còn lại {money(depositLimit)} ₫ thật
          </small>
          <div className="between">
            <span>Nhận trong Bidora</span>
            <h3>{money(credit)} ₫ mô phỏng</h3>
          </div>
        </>
      )}
      <button className="btn primary" disabled={!canSubmit}>
        {me.bank.pending
          ? 'Đang có yêu cầu chờ xử lý'
          : cashOut
            ? 'Yêu cầu rút ' + (validWithdraw ? money(credit) + ' ₫ (Nhận ' + money(realOut) + ' ₫ thật)' : 'về ngân hàng')
            : 'Tạo mã VietQR'}
      </button>
    </form>
  )
}
function SepayReceipt({ order: o, fetchedAt, admin, live }) {
  const { act, busy, config } = useApp()
  const isOut = !!o.cashOut || o.code.startsWith('OUT')
  const qr = new URLSearchParams({
    bank: o.bank,
    acc: o.account,
    des: o.code,
    amount: String(o.amount),
    template: 'compact',
  })
  const elapsed = fetchedAt ? Math.max(0, Date.now() - fetchedAt) : 0
  const remainingMs =
    typeof o.remainingMs === 'number'
      ? Math.max(0, o.remainingMs - elapsed)
      : Math.max(0, new Date(o.expires).getTime() - Date.now())
  const waiting = o.state === 'WAITING' && remainingMs > 0
  const expires = new Date(Date.now() + remainingMs)
  const status = isOut
    ? {
        WAITING: waiting ? 'Chờ chuyển khoản trả' : 'Đã hủy · Hoàn số dư',
        RECEIVED: 'Đang xác nhận trên chuỗi',
        CREDITED: 'Đã chuyển khoản',
        EXPIRING: 'Đã hủy · Hoàn số dư',
        EXPIRED: 'Đã hủy · Hoàn số dư',
      }
    : {
        WAITING: waiting ? 'Chờ chuyển khoản' : 'Hết hạn',
        RECEIVED: 'Đang cộng số dư',
        CREDITED: 'Đã cộng số dư',
        EXPIRING: 'Hết hạn',
        EXPIRED: 'Hết hạn',
      }
  return (
    <section className="panel stack">
      <div className="between">
        <h3>
          {isOut ? 'Rút về ngân hàng · ' : 'SePay · '}
          {o.code}
        </h3>
        <b>{status[o.state]}</b>
      </div>
      {isOut ? (
        <p>
          Trừ {money(o.credit)} ₫ mô phỏng → Nhận <b>{money(o.amount)} ₫ thật</b> · {o.bank} ·{' '}
          {o.account} ({o.holder})
        </p>
      ) : (
        <p>
          {money(o.amount)} ₫ thật → {money(o.credit)} ₫ mô phỏng
        </p>
      )}
      {admin && (
        <div>
          Tài khoản ví <Copy value={o.owner} /> · Yêu cầu #{o.number}
        </div>
      )}
      {o.payment && <small>Giao dịch SePay #{o.payment}</small>}
      {!isOut && live && waiting && !admin && (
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
          <button
            type="button"
            className="btn light"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  'Chỉ hủy nếu bạn CHƯA chuyển khoản. Nếu đã chuyển tiền, không hủy mà hãy đợi hệ thống đối soát.',
                )
              )
                act(() => api('sepay/cancel', { code: o.code }), 'Đã hủy yêu cầu và hoàn hạn mức.')
            }}
          >
            Hủy yêu cầu (chưa chuyển khoản)
          </button>
        </>
      )}
      {isOut && live && waiting && !admin && (
        <>
          <p className="notice">
            Số dư <b>{money(o.credit)} ₫</b> đã được tạm khóa trên hợp đồng. Tiền thật{' '}
            <b>{money(o.amount)} ₫</b> sẽ được chuyển về <b>{o.bank}</b> · <b>{o.account}</b> (
            {o.holder}) kèm mã đối soát <b>{o.code}</b>.
          </p>
          <button
            type="button"
            className="btn light"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  'Hủy yêu cầu rút tiền và nhận lại ngay số dư vào ví Bidora? (Chỉ hủy khi chưa nhận tiền chuyển khoản)',
                )
              )
                act(
                  () => api('sepay/cancel', { code: o.code }),
                  'Đã hủy yêu cầu rút và hoàn lại số dư ví.',
                )
            }}
          >
            Hủy yêu cầu rút & hoàn số dư
          </button>
        </>
      )}
      {isOut && live && waiting && admin && (
        <>
          <img
            style={{ width: 250, maxWidth: '100%', alignSelf: 'center' }}
            referrerPolicy="no-referrer"
            alt="VietQR chi trả cho người dùng"
            src={'https://vietqr.app/img?' + qr}
          />
          <div className="shippingGrid">
            <div>
              <small>Chủ tài khoản nhận</small>
              <b>{o.holder}</b>
            </div>
            <div>
              <small>Ngân hàng & Số tài khoản</small>
              <b>
                {o.bank} · <Copy value={o.account} label={o.account} />
              </b>
            </div>
            <div>
              <small>Số tiền cần chuyển</small>
              <b>{money(o.amount)} ₫ thật</b>
            </div>
            <div>
              <small>Nội dung chuyển khoản</small>
              <b>
                <Copy value={o.code} label={o.code} />
              </b>
            </div>
          </div>
          <p className="notice">
            Mở ứng dụng ngân hàng liên kết SePay quét mã VietQR trên (giữ nguyên nội dung{' '}
            <b>{o.code}</b>). Nếu đã bật webhook Tiền ra trên SePay, lệnh sẽ tự động hoàn tất; hoặc
            bấm xác nhận thủ công bên dưới sau khi đã chuyển.
          </p>
          <div className="row">
            <button
              type="button"
              className="btn primary"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  const pin = await askPin(
                    'Xác nhận đã chuyển ' +
                      money(o.amount) +
                      ' ₫ thật cho ' +
                      o.holder +
                      ' · ' +
                      o.code,
                  )
                  await api('sepay/payout', {
                    code: o.code,
                    approved: true,
                    pin,
                    run: config.run,
                  })
                }, 'Đã xác nhận hoàn tất chuyển khoản rút tiền.')
              }
            >
              Đã chuyển khoản · Xác nhận
            </button>
            <button
              type="button"
              className="btn light"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  const pin = await askPin(
                    'Từ chối lệnh rút ' + o.code + ' và hoàn lại số dư trên chuỗi cho người dùng?',
                  )
                  await api('sepay/payout', {
                    code: o.code,
                    approved: false,
                    pin,
                    run: config.run,
                  })
                }, 'Đã từ chối lệnh rút và hoàn số dư cho người dùng.')
              }
            >
              Từ chối & Hoàn số dư
            </button>
          </div>
        </>
      )}
    </section>
  )
}
