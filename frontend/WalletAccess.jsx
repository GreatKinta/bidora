import React, { useEffect, useState } from 'react'
import { chooseWallet, eq, eth, short, useApp } from './core'
import { nonceWarning, parseNonce } from './nonce.js'
import { Wallet, CircleCheck, CircleAlert } from 'lucide-react'

function EthAmount({ wei }) {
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

export default function WalletAccess() {
  const { me, act, busy, walletKey, block, local } = useApp()
  const [address, setAddress] = useState('')
  const [warning, warn] = useState('')
  const info = me.walletInfo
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
        if (active && count !== null && count !== info.nonce)
          warn(nonceWarning(info.nonce, count))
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
      if (me.wallet && !eq(me.wallet, selected))
        throw Error(
          'Hãy chọn riêng ví ' + short(me.wallet) + ' cho ' + location.host + ' trong MetaMask.',
        )
    }, message)
  return (
    <div className="walletBox">
      {info && (
        <div className="walletFigures">
          <div>
            <small className="row">
              <Wallet size={15} />
              Số dư ví Hardhat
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
      {me.demoWallet && (
        <small>
          Ví demo #{me.id} · Để dùng MetaMask, nhập đúng ví thử này theo hướng dẫn trong DEMO.md.
        </small>
      )}
      {local ? (
        <div className={me.localAvailable ? 'success' : 'notice'}>
          {me.localAvailable
            ? me.wallet
              ? 'Ví tích hợp ' +
                short(me.wallet) +
                ' · Xác nhận trực tiếp trên Bidora. Chỉ dùng ETH thử nghiệm.'
              : 'Liên kết ví Hardhat sau khi xác minh email.'
            : 'Địa chỉ này cần MetaMask. Để đổi địa chỉ, mở Xác minh & bảo mật và gửi yêu cầu cho Admin.'}
        </div>
      ) : (
        <div className={(match && me.ready && !warning ? 'success' : 'notice') + ' stack compact'}>
          <div className="between">
            <span className="row">
              {match && !warning ? <CircleCheck size={16} /> : <CircleAlert size={16} />}
              {address ? 'Ví đang kết nối ' + short(address) : 'Chưa thấy ví kết nối'}
              {match && me.ready && (me.admin ? ' · Khớp ví Admin' : ' · Khớp tài khoản')}
            </span>
            <button className="link" disabled={busy} onClick={select}>
              Chọn lại ví MetaMask
            </button>
          </div>
          {warning && <span role="alert">{warning}</span>}
          {me.wallet && !match && (
            <span>
              Chọn riêng ví {short(me.wallet)} cho {location.host} trên mạng Bidora Hardhat.
            </span>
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
