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
  Mail,
} from 'lucide-react'
import { Context, useApp, api, Modal, Empty, transact } from './core'

import { Passwords, Verify, DemoMailbox } from './Security'
import Market from './Market'
import { OrderPage } from './Orders'
import { Detail, Ledger } from './Detail'
import { Account, Sell } from './Account'

function Auth() {
  const { dialog, setDialog, act, busy, error, setError } = useApp()
  if (dialog === 'mailbox')
    return (
      <Modal close={() => setDialog('')} title="Hộp thư của tôi">
        <DemoMailbox full />
      </Modal>
    )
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
  const { me, go, page, setDialog, act, config } = useApp()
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
              {config?.demoMail && (
                <button
                  aria-label="Hộp thư của tôi"
                  title="Hộp thư của tôi"
                  onClick={() => {
                    open(false)
                    setDialog('mailbox')
                  }}
                >
                  <Mail size={18} />
                </button>
              )}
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
      setError(e.message || 'Không thể thực hiện giao dịch.')
    } finally {
      wait(false)
    }
  }
  const signingConfig = { ...config, hasPin: me?.bank?.hasPin }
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
  const value = {
    ...market,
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

    tx,
    error,
    setError,
  }
  const protectedPage = ['account', 'sell', 'order'].includes(page)
  return (
    <Context.Provider value={value}>
      <Header />
      <main className="wrap">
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
            <ShieldCheck size={16} /> VNĐ mô phỏng · Hardhat 31337
            {config?.persistent && ' · Lưu trên Docker'}
          </span>
        </div>
      </footer>
      {dialog && <Auth />}
      {!dialog && (error || note || busy) && (
        <div role="status" className={'toast ' + (error ? 'fault' : '')}>
          {busy ? (
            <>
              <LoaderCircle className="animate-spin" size={18} /> {'Đang xử lý giao dịch…'}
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
