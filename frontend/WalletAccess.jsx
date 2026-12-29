import React, { useEffect, useState } from 'react'
import { chooseWallet, eq, eth, short, useApp } from './core'
import { nonceWarning, parseNonce } from './nonce.js'
import { Wallet, CircleCheck, CircleAlert } from 'lucide-react'

export function EthAmount({ wei }) {
  const amount = eth(wei)
  const [whole, fraction] = amount.split('.')
  const text =
    !fraction || fraction.length <= 6
      ? amount
      : BigInt(wei) < 1000000000000n
        ? '< 0.000001'
        : whole + '.' + fraction.slice(0, 6)
  return <b title={amount + ' ETH'}>{text} ETH</b>
}

export default function WalletAccess({ manage }) {
  const { me, act, busy, walletKey, block, local, changeMode, go } = useApp()
  const [address, setAddress] = useState('')
  const [warning, warn] = useState('')
  const info = me.walletInfo
  const old = me.oldWallets.some((w) => eq(w.address, address))
  const open = manage || (() => go('account/wallet'))
  const match = eq(me.wallet, address)
  useEffect(() => {
    if (local) return
    let active = true
    async function readAccount() {
      const mm = window.ethereum
      try {
        const accounts = await mm?.request({ method: 'eth_accounts' })
        if (!active) return
        const addr = accounts?.[0] || ''
        setAddress(addr)
        warn('')
        if (!eq(addr, me.wallet) || !info) return
        const chain = await mm.request({ method: 'eth_chainId' })
        if (Number(chain) !== 31337) {
          if (active) warn('Hãy chuyển MetaMask sang mạng Bidora Hardhat (31337).')
          return
        }
        const pending = await mm.request({
          method: 'eth_getTransactionCount',
          params: [addr, 'pending'],
        })
        const count = parseNonce(pending)
        if (active && count !== null && count !== info.nonce) warn(nonceWarning(info.nonce, count))
      } catch {
        if (active) {
          setAddress('')
          warn('Chưa đọc được thông tin MetaMask. Kiểm tra kết nối ví.')
        }
      }
    }
    readAccount()
    return () => {
      active = false
    }
  }, [local, walletKey, me.wallet, info, block])

  const message = me.ready
    ? 'Địa chỉ ví đã khớp. Kiểm tra mạng Bidora Hardhat rồi thực hiện lại thao tác.'
    : me.wallet
      ? 'Hãy hoàn tất xác minh email và danh tính trong mục Xác minh & bảo mật.'
      : 'Kiểm tra địa chỉ, rồi bấm Liên kết MetaMask để ký.'
  const select = () =>
    act(async () => {
      const selected = await chooseWallet()
      setAddress(selected)
      if (me.wallet && !eq(me.wallet, selected)) return false
    }, message)
  return (
    <div className="walletBox">
      {info && (
        <div className="walletFigures">
          <div>
            <small className="row">
              <Wallet size={15} />
              Số dư ví liên kết · {me.localAvailable ? 'Hardhat tích hợp' : 'MetaMask'}
            </small>
            <EthAmount wei={info.wei} />
          </div>
          {!me.admin && (
            <div>
              <small>Có thể rút từ hợp đồng</small>
              <EthAmount wei={me.balance} />
            </div>
          )}
          <div title="Số thứ tự giao dịch tiếp theo của ví trên Hardhat">
            <small>Nonce tiếp theo</small>
            <b>{info.nonce}</b>
          </div>
        </div>
      )}
      {local ? (
        <div className={me.localAvailable ? 'success' : 'notice'}>
          {me.localAvailable
            ? me.wallet
              ? 'Ví tích hợp ' +
                short(me.wallet) +
                ' · Xác nhận trực tiếp trên Bidora. Chỉ dùng ETH thử nghiệm.'
              : 'Liên kết ví Hardhat sau khi xác minh email.'
            : 'Ví đang liên kết cần MetaMask.'}
          {!me.localAvailable && (
            <button className="link" onClick={() => changeMode('metamask')}>
              {' '}
              Ký bằng MetaMask
            </button>
          )}
        </div>
      ) : (
        <div className={(match && me.ready && !warning ? 'success' : 'notice') + ' stack compact'}>
          <div className="between">
            <span className="row">
              {match && !warning ? <CircleCheck size={16} /> : <CircleAlert size={16} />}
              {address
                ? 'MetaMask đang chọn ' + short(address) + (old ? ' · Ví cũ' : '')
                : 'Chưa thấy ví kết nối'}
              {match && me.ready && (me.admin ? ' · Khớp ví Admin' : ' · Khớp tài khoản')}
            </span>
            <button className="link" disabled={busy} onClick={select}>
              Chọn lại ví MetaMask
            </button>
          </div>
          {warning && <span role="alert">{warning}</span>}
          {me.wallet && !match && (
            <>
              <span>
                Bidora đang dùng {short(me.wallet)}. Chọn MetaMask chỉ đổi cách ký. Để ký bằng tiện
                ích, chọn đúng địa chỉ này trên mạng Hardhat 31337.
              </span>
              <div className="walletActions">
                {me.localAvailable && (
                  <button className="btn dark" disabled={busy} onClick={() => changeMode('local')}>
                    Dùng Hardhat tích hợp
                  </button>
                )}
                {!me.admin && (
                  <button className="link" onClick={open}>
                    {old ? 'Liên kết lại ví cũ' : 'Quản lý ví'}
                  </button>
                )}
              </div>
            </>
          )}
          {!me.ready && (
            <span>
              Chỉ dùng ví thử nghiệm. Sau khi ký xác minh, ví mới có số dư bằng 0 trên Hardhat sẽ
              nhận 10 ETH thử nghiệm.
            </span>
          )}
        </div>
      )}
    </div>
  )
}
