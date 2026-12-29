import React, { useState } from 'react'
import { Wallet, History, ArrowRight } from 'lucide-react'
import { useApp, api, linkWallet, transact, eth, Copy, short, Modal, eq } from './core'
import { EthAmount } from './WalletAccess'

function WalletCard({ w, current, onRequest }) {
  const { config, act, busy } = useApp()
  const kind = w.localAvailable ? 'Hardhat tích hợp' : 'MetaMask'
  const withdraw = (legacy) =>
    act(
      () =>
        transact(
          { ...config, ...(legacy ? config.legacy : {}), local: w.localAvailable },
          w.address,
          'withdraw',
        ),
      'Đã rút về ' + short(w.address),
    )
  return (
    <article className={'panel walletCard stack ' + (current ? 'currentWallet' : '')}>
      <div className="between">
        <b className="row">
          <Wallet size={18} />
          {current ? 'Ví đang sử dụng' : 'Ví cũ'}
        </b>
        <span className="walletKind">{kind}</span>
      </div>
      <Copy value={w.address} label={w.address} />
      <div className="walletAmounts">
        <div>
          <small>Số dư ví</small>
          <EthAmount wei={w.wei} />
        </div>
        <div>
          <small>Có thể rút từ hợp đồng</small>
          <EthAmount wei={BigInt(w.balance) + BigInt(w.legacyBalance)} />
        </div>
      </div>
      <div className="walletActions">
        {['balance', 'legacyBalance'].map(
          (key) =>
            BigInt(w[key]) > 0n && (
              <button
                key={key}
                disabled={busy}
                className="btn primary"
                onClick={() => withdraw(key === 'legacyBalance')}
              >
                Rút {eth(w[key])} ETH {key === 'legacyBalance' ? '(V1) ' : ''}bằng {kind}
              </button>
            ),
        )}
        {!current && onRequest && (
          <button className="btn light" disabled={busy} onClick={() => onRequest(w)}>
            Dùng lại ví này
          </button>
        )}
      </div>
    </article>
  )
}
export default function WalletManager({ verify }) {
  const { me, busy, act, link, local } = useApp()
  const [target, choose] = useState(null)
  const [lost, setLost] = useState(false)
  const request = (w) => {
    setLost(false)
    choose(w)
  }
  const close = () => choose(null)
  const can = me.ready && !me.pendingWallet && !me.recheck
  const current = {
    ...me.walletInfo,
    address: me.wallet,
    balance: me.balance,
    legacyBalance: me.legacyBalance,
    localAvailable: me.localAvailable,
  }
  const older = me.oldWallets.filter(
    (w) => !me.walletChanges.some((h) => eq(h.previous, w.address)),
  )
  const submit = () =>
    act(async () => {
      if (target.localAvailable) await api('local/link', { swap: true, lost })
      else await linkWallet(target.address || null, true, lost)
      close()
    }, 'Đã ghi nhận yêu cầu. Hãy xác minh lại danh tính để Admin duyệt.')
  return (
    <section className="stack walletHub">
      <div className="between">
        <h2>Quản lý ví</h2>
        <small>Hardhat 31337 · ETH thử nghiệm</small>
      </div>
      <p>
        Số dư ví là ETH đã có trong ví. Chỉ khoản được hợp đồng ghi có mới cần rút. Bấm địa chỉ để
        sao chép.
      </p>
      {!me.wallet ? (
        <button className="btn dark" disabled={busy} onClick={link}>
          {local ? 'Tạo ví Hardhat' : 'Liên kết MetaMask'}
        </button>
      ) : (
        <div className="walletCards">
          <WalletCard current w={current} />
          {me.oldWallets.map((w) => (
            <WalletCard key={w.address} w={w} onRequest={can ? request : null} />
          ))}
        </div>
      )}
      {me.pendingWallet ? (
        <div className="panel stack">
          <b>
            {me.kyc === 'PENDING' ? 'Đang chờ Admin duyệt đổi ví' : 'Cần xác minh lại danh tính'}
          </b>
          <div className="walletActions">
            <Copy value={me.wallet} />
            <ArrowRight size={16} />
            <Copy value={me.pendingWallet} />
          </div>
          <p>Địa chỉ hiện tại được giữ đến khi Admin duyệt. ETH vẫn ở từng ví.</p>
          {me.kyc === 'OK' && (
            <div className="walletActions">
              <button className="btn dark" onClick={verify}>
                Xác minh lại danh tính
              </button>
              <button
                className="btn light"
                disabled={busy}
                onClick={() =>
                  act(
                    () => api('wallet/cancel', { address: me.pendingWallet }),
                    'Đã hủy yêu cầu đổi ví',
                  )
                }
              >
                Hủy yêu cầu
              </button>
            </div>
          )}
        </div>
      ) : can ? (
        <div className="panel stack">
          <h3>Đổi địa chỉ liên kết</h3>
          <p>
            Chuyển cách ký ở đầu trang vẫn giữ nguyên địa chỉ. Để giao dịch bằng địa chỉ khác, hãy
            xác minh lại danh tính và chờ Admin duyệt. Tiền không tự chuyển giữa hai ví.
          </p>
          <div className="walletActions">
            <button
              disabled={busy}
              className="btn dark"
              onClick={() => request({ localAvailable: false })}
            >
              Liên kết địa chỉ MetaMask khác
            </button>
            {!me.localAvailable && !me.oldWallets.some((w) => w.localAvailable) && (
              <button
                disabled={busy}
                className="btn light"
                onClick={() => request({ localAvailable: true })}
              >
                Yêu cầu ví Hardhat mới
              </button>
            )}
          </div>
        </div>
      ) : (
        <button className="btn light" onClick={verify}>
          Xem tình trạng xác minh
        </button>
      )}
      <div className="panel stack">
        <h3 className="row">
          <History size={19} />
          Lịch sử đổi ví
        </h3>
        {!me.walletChanges.length && !older.length && <p>Chưa đổi ví lần nào.</p>}
        {me.walletChanges.map((h) => (
          <div className="between walletChange" key={h.approvedAt}>
            <div className="walletActions">
              <Copy value={h.previous} />
              <ArrowRight size={16} />
              <Copy value={h.next} />
            </div>
            <small>Đã duyệt · {new Date(h.approvedAt).toLocaleString('vi-VN')}</small>
          </div>
        ))}
        {older.map((w) => (
          <div key={w.address} className="between walletChange">
            <Copy value={w.address} />
            <small>Ví từng liên kết · Chưa lưu ngày đổi</small>
          </div>
        ))}
      </div>
      {target && (
        <Modal title={target.address ? 'Liên kết lại ví cũ' : 'Yêu cầu đổi ví'} close={close}>
          <p>
            Địa chỉ hiện tại <b>{short(me.wallet)}</b>
          </p>
          <p>
            {target.localAvailable
              ? 'Dùng ví Hardhat tích hợp'
              : 'Chọn đúng ví trong MetaMask rồi ký xác minh'}{' '}
            <b>{target.address && short(target.address)}</b>
          </p>
          <div className="notice">
            ETH không chuyển sang địa chỉ mới. Hoàn tất các phiên và đơn hàng, nhận lại cọc và rút
            tiền từ hợp đồng trước khi đổi. Sau đó nộp lại KYC bằng cùng CCCD mô phỏng.
          </div>
          <label className="check">
            <input type="checkbox" checked={lost} onChange={(e) => setLost(e.target.checked)} />
            Tôi đã mất quyền truy cập ví đang sử dụng
          </label>
          {lost && <p>Admin sẽ kiểm tra lại. Khoản chưa rút vẫn thuộc ví cũ.</p>}
          <div className="walletActions">
            <button className="btn light" onClick={close} disabled={busy}>
              Giữ ví hiện tại
            </button>
            <button className="btn primary" disabled={busy} onClick={submit}>
              {target.localAvailable ? 'Gửi yêu cầu' : 'Ký bằng MetaMask'}
            </button>
          </div>
        </Modal>
      )}
    </section>
  )
}
