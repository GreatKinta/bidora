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
  const { me, busy, act, link, local, changeMode } = useApp()
  const [target, choose] = useState(null)
  const request = choose
  const close = () => choose(null)
  const can = me.wallet && me.emailOk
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
      close()
      if (target.localAvailable) await api('local/link', { swap: true, address: target.address })
      else await linkWallet(target.address || null, true)
      changeMode(target.localAvailable ? 'local' : 'metamask')
    }, 'Đã đổi ví. Tiền trong ví cũ được giữ nguyên.')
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
      {can ? (
        <div className="panel stack">
          <h3>Đổi địa chỉ liên kết</h3>
          <p>
            Chọn cách ký ở đầu trang để giữ nguyên địa chỉ. Khi đổi địa chỉ tại đây, ví mới sẽ được
            dùng ngay sau khi xác nhận. Trạng thái KYC và uy tín được giữ nguyên.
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
                Chuyển sang ví Hardhat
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
            <small>Đã đổi · {new Date(h.approvedAt).toLocaleString('vi-VN')}</small>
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
        <Modal title={target.address ? 'Liên kết lại ví cũ' : 'Đổi ví'} close={close}>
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
            ETH và tiền có thể rút vẫn thuộc ví cũ. Hãy giữ quyền truy cập ví đó. Nếu đang có phiên,
            đơn hàng hoặc hồ sơ đăng bán chưa xong, hãy hoàn tất trước khi đổi.
          </div>
          <div className="walletActions">
            <button className="btn light" onClick={close} disabled={busy}>
              Giữ ví hiện tại
            </button>
            <button className="btn primary" disabled={busy} onClick={submit}>
              {target.localAvailable ? 'Xác nhận đổi ví' : 'Ký bằng MetaMask'}
            </button>
          </div>
        </Modal>
      )}
    </section>
  )
}
