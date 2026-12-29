import React, { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './style.css'
import {
  Gavel,
  Menu,
  Plus,
  UserRound,
  LogOut,
  ShieldCheck,
  X,
  Wallet,
  LoaderCircle,
} from 'lucide-react'
import { Context, useApp, api, Modal, Empty, linkWallet, transact } from './core'
import { walletError } from './wallet-errors.js'
import { Passwords, Verify } from './Security'
import Market from './Market'
import { OrderPage } from './Orders'
import { Detail, Ledger } from './Detail'
import { Account, Sell } from './Account'

function Auth() {
  const { dialog, setDialog, act, busy, error, setError } = useApp()
  if (dialog === 'forgot' || dialog === 'verify')
    return (
      <Modal
        close={() => setDialog('')}
        title={dialog === 'forgot' ? 'Khôi phục mật khẩu' : 'Xác minh email'}
      >
        {dialog === 'forgot' ? <Passwords reset /> : <Verify />}
        {error && <p className="notice">{error}</p>}
      </Modal>
    )
  const join = dialog === 'register'
  return (
    <Modal title={join ? 'Tạo tài khoản' : 'Đăng nhập'} close={() => setDialog('')}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const data = Object.fromEntries(new FormData(e.currentTarget))
          act(
            async () => {
              await api(dialog, data)
              setDialog(join ? 'verify' : '')
            },
            join ? 'Đã tạo tài khoản. Kiểm tra OTP.' : 'Đã đăng nhập',
          )
        }}
      >
        {join && (
          <label>
            Họ tên
            <input name="name" required minLength={2} maxLength={60} autoComplete="name" />
          </label>
        )}
        <label>
          Email
          <input type="email" name="email" required autoComplete="email" />
        </label>
        <label>
          Mật khẩu
          <input
            type="password"
            name="password"
            autoComplete={join ? 'new-password' : 'current-password'}
            minLength="8"
            required
            placeholder="Tối thiểu 8 ký tự"
          />
        </label>
        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}
        <button className="btn primary" disabled={busy}>
          {join ? 'Đăng ký' : 'Đăng nhập'}
        </button>
      </form>
      {!join && (
        <button className="link" onClick={() => setDialog('forgot')}>
          Quên mật khẩu?
        </button>
      )}
      <button
        className="link"
        onClick={() => {
          setError('')
          setDialog(join ? 'login' : 'register')
        }}
      >
        {join ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký'}
      </button>
    </Modal>
  )
}
function Header() {
  const { me, go, page, setDialog, act } = useApp()
  const [menu, open] = useState(false)
  const nav = (to) => {
    open(false)
    go(to)
  }
  return (
    <header>
      <div className="wrap head">
        <button className="brand" onClick={() => nav('home')}>
          <span className="mark">
            <Gavel size={23} strokeWidth={2.6} />
          </span>
          Bidora
        </button>
        <nav className={menu ? 'open' : ''}>
          {[
            ['home', 'Sàn đấu giá'],
            ['account', me?.admin ? 'Quản trị' : 'Đấu giá của tôi'],
            ['ledger', 'Minh bạch'],
          ].map(([to, name]) => (
            <button
              key={to}
              className={page === to || (to === 'home' && page === 'lot') ? 'current' : ''}
              onClick={() => nav(to)}
            >
              {name}
            </button>
          ))}
          <button className="mobileSell" onClick={() => nav(me?.admin ? 'account' : 'sell')}>
            {me?.admin ? 'Duyệt hồ sơ' : 'Đăng bán'}
          </button>
        </nav>
        <div className="row actions">
          {!me?.admin && (
            <button className="sell" onClick={() => nav('sell')}>
              <Plus size={18} /> Đăng bán
            </button>
          )}
          {me ? (
            <>
              <button className="btn dark user" onClick={() => nav('account')}>
                <UserRound size={17} />
                {me.name.slice(0, 16)}
              </button>
              <button
                aria-label="Đăng xuất"
                title="Đăng xuất"
                onClick={() =>
                  act(async () => {
                    await api('logout', {})
                    nav('home')
                  }, 'Đã đăng xuất')
                }
              >
                <LogOut size={18} />
              </button>
            </>
          ) : (
            <>
              <button
                className="sign"
                onClick={() => {
                  open(false)
                  setDialog('login')
                }}
              >
                Đăng nhập
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  open(false)
                  setDialog('register')
                }}
              >
                Đăng ký
              </button>
            </>
          )}
          <button aria-label="Menu" className="hamb" onClick={() => open(!menu)}>
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  )
}
function App() {
  const [route, set] = useState(location.hash.slice(1) || 'home'),
    [page, param] = route.split('/')
  const [me, user] = useState(null),
    [market, marketSet] = useState(null),
    [config, configure] = useState(null),
    [busy, wait] = useState(false),
    [dialog, modal] = useState(''),
    [error, setError] = useState(''),
    [note, notify] = useState(''),
    [now, time] = useState(0),
    [down, offline] = useState(false)
  const [likes, save] = useState(() => JSON.parse(localStorage.getItem('favorites') || '[]'))
  function toggle(id) {
    const n = likes.includes(id) ? likes.filter((x) => x !== id) : [...likes, id]
    save(n)
    localStorage.setItem('favorites', JSON.stringify(n))
  }
  function go(to) {
    location.hash = to
    set(to)
    window.scrollTo(0, 0)
  }
  function setDialog(v) {
    setError('')
    modal(v)
  }
  async function account() {
    try {
      user(await api('me'))
    } catch {
      user(null)
    }
  }
  const pref = 'bidora-wallet:' + config?.run + ':' + me?.id
  const local = sessionStorage.getItem(pref) === 'local'
  const [walletKey, updateKey] = useState(0)
  async function refresh(force = false) {
    try {
      const m = await api(force ? 'market?refresh=1' : 'market')
      if (config && config.run !== m.run) return location.reload()
      marketSet(m)
      offline(false)
      time((t) => Math.max(t, m.clock))
    } catch {
      offline(true)
    }
  }
  useEffect(() => {
    const hash = () => {
      set(location.hash.slice(1) || 'home')
      modal('')
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', hash)
    api('config')
      .then(configure)
      .catch(() => offline(true))
    account()
    return () => window.removeEventListener('hashchange', hash)
  }, [])
  useEffect(() => {
    if (local || !me) return
    const onAccount = () => {
      updateKey((k) => k + 1)
      account()
    }
    window.ethereum?.on?.('accountsChanged', onAccount)
    window.ethereum?.on?.('chainChanged', onAccount)
    return () => {
      window.ethereum?.removeListener?.('accountsChanged', onAccount)
      window.ethereum?.removeListener?.('chainChanged', onAccount)
    }
  }, [local, me?.id])
  useEffect(() => {
    if (!config) return
    refresh()
    const t = setInterval(() => {
      if (!document.hidden) refresh()
    }, 4500)
    return () => clearInterval(t)
  }, [config])
  useEffect(() => {
    const t = setInterval(() => time((t) => t + 1), 1000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    if (market) account()
    if (page !== 'account') return
    const t = setInterval(() => {
      if (!document.hidden) account()
    }, 6500)
    return () => clearInterval(t)
  }, [market?.block, page])
  useEffect(() => {
    const t = setTimeout(() => notify(''), 4300)
    return () => clearTimeout(t)
  }, [note])
  async function act(fn, message = 'Thành công') {
    if (busy) return
    wait(true)
    setError('')
    notify('')
    try {
      if ((await fn()) === false) return
      await refresh(true)
      await account()
      notify(message)
    } catch (e) {
      setError(walletError(e))
      if (e.nonceConflict) {
        await refresh(true)
        await account()
      }
    } finally {
      wait(false)
    }
  }
  const changeMode = (mode) => {
    if ((mode === 'local') === local) return
    sessionStorage.setItem(pref, mode)
    setError('')
    notify('')
    updateKey((k) => k + 1)
  }
  const signingConfig = { ...config, local }
  const link = () =>
    act(async () => {
      if (!local) return linkWallet(me.wallet)
      if (!confirm('Tạo ví Hardhat thử nghiệm riêng cho tài khoản này và liên kết với Bidora?'))
        return false
      await api('local/link', {})
    }, 'Đã liên kết ví. Kiểm tra tình trạng xác minh để tham gia đấu giá.')
  const tx = (name, ...args) => {
    const legacy =
      config.legacy &&
      ['refund', 'pay', 'commit', 'reveal', 'finalize'].includes(name) &&
      args[0] <= config.legacy.offset
    return transact(
      legacy ? { ...signingConfig, ...config.legacy } : signingConfig,
      me?.wallet,
      name,
      ...args,
    )
  }
  // Ephemeral, non-exportable keys. A new login, wallet or chain gets a new vault.
  const bidKeys = React.useMemo(() => new Map(), [me?.id, me?.wallet, config?.run])
  const value = {
    bidKeys,
    ...market,
    walletKey,
    local,
    changeMode,
    config: signingConfig,
    now,
    me,
    dialog,
    setDialog,
    page,
    param,
    go,
    act,
    busy,
    likes,
    toggle,
    link,
    tx,
    error,
    setError,
  }
  const protectedPage = ['account', 'sell', 'order'].includes(page)
  return (
    <Context.Provider value={value}>
      <Header />
      <main className="wrap">
        {me && config && (
          <div className="modeBar">
            <div className="modeSwitch" role="group" aria-label="Chế độ ký giao dịch">
              <button disabled={busy} aria-pressed={!local} onClick={() => changeMode('metamask')}>
                MetaMask
              </button>
              <button disabled={busy} aria-pressed={local} onClick={() => changeMode('local')}>
                Hardhat tích hợp
              </button>
            </div>
            <span>
              {local
                ? me.localAvailable
                  ? me.wallet
                    ? 'Ký bằng ví thử nghiệm · Hardhat 31337'
                    : 'Tạo ví thử nghiệm để nhận 10 ETH'
                  : 'Ví ngoài · Ký bằng MetaMask hoặc đổi địa chỉ trong Quản lý ví'
                : 'Ký bằng MetaMask · Địa chỉ liên kết giữ nguyên'}
            </span>
            {local && !me.localAvailable && !me.admin && (
              <button className="link" onClick={() => go('account/wallet')}>
                Quản lý ví
              </button>
            )}
          </div>
        )}
        {down && (
          <div className="notice">
            Mất kết nối tới máy chủ.{' '}
            <button className="link" onClick={() => location.reload()}>
              Kết nối lại
            </button>
          </div>
        )}
        {!config || !market ? (
          <Empty>Đang kết nối Hardhat…</Empty>
        ) : protectedPage && !me ? (
          <section className="panel stack welcome">
            <h2>{page === 'sell' ? 'Đăng sản phẩm đấu giá' : 'Đấu giá của tôi'}</h2>
            <p>Đăng nhập để quản lý sản phẩm và phiên đấu của bạn.</p>
            <button className="btn primary" onClick={() => setDialog('login')}>
              Đăng nhập
            </button>
          </section>
        ) : page === 'account' ? (
          <Account key={me.id + ':' + param} />
        ) : page === 'sell' ? (
          <Sell key={param} />
        ) : page === 'ledger' ? (
          <Ledger />
        ) : page === 'order' ? (
          <OrderPage key={me.id + ':' + param + ':' + me.wallet} />
        ) : page === 'lot' ? (
          <Detail key={param} />
        ) : (
          <Market />
        )}
      </main>
      <footer>
        <div className="wrap between">
          <strong>Bidora</strong>
          <span className="row">
            <ShieldCheck size={16} /> Hardhat Local · 31337 · ETH thử nghiệm
            {config?.persistent && ' · Lưu trên Docker'}
          </span>
        </div>
      </footer>
      {dialog && <Auth />}
      {!dialog && (error || note || busy) && (
        <div role="status" className={'toast ' + (error ? 'fault' : '')}>
          {busy ? (
            <>
              <LoaderCircle className="animate-spin" size={18} />{' '}
              {local ? 'Đang xử lý trên Hardhat…' : 'Đang xử lý, kiểm tra MetaMask nếu cần ký…'}
            </>
          ) : (
            error || note
          )}
          {!busy && (
            <button
              aria-label="Đóng thông báo"
              onClick={() => {
                setError('')
                notify('')
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>
      )}
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')).render(<App />)
