import React, { useEffect, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Heart,
  Search,
  LayoutGrid,
  Camera,
  Laptop,
  Watch,
  Headphones,
  Bike,
  Shirt,
  Boxes,
  Clock3,
  ChevronsUpDown,
  Layers3,
} from 'lucide-react'
import {
  useApp,
  cats,
  auctionPhase as phase,
  deadline,
  auctionLabels as phases,
  code,
  Clock,
  Phase,
  EthIcon,
  Empty,
} from './core'
const icons = [LayoutGrid, Laptop, Camera, Watch, Headphones, Bike, Shirt, Boxes]
function Hero({ items }) {
  const [index, set] = useState(0)
  const { go } = useApp()
  const list = items.slice(0, 3)
  const l = list[index % list.length]
  const step = (n) => set((index + n + list.length) % list.length)
  return (
    <section className="hero">
      <img key={l.id} className="heroPhoto" src={l.image} alt={l.title} />
      <div className="heroText">
        <div className="eyebrow">
          <span className="signal" />
          Phiên nổi bật <b /> <span className="lotid">LOT {code(l.lot)}</span>
        </div>
        <h1>{l.title}</h1>
        <div className="metrics">
          <div>
            <small>Giá khởi điểm</small>
            <strong>
              <EthIcon />
              {l.floor} ETH
            </strong>
          </div>
          <div>
            <small>Thời gian còn lại</small>
            <strong>
              <Clock l={l} />
            </strong>
          </div>
        </div>
        <button className="btn primary" onClick={() => go('lot/' + l.lot)}>
          Xem phiên đấu <ArrowRight size={18} />
        </button>
      </div>
      <div className="arrows">
        <button aria-label="Phiên trước" onClick={() => step(-1)}>
          <ChevronLeft />
        </button>
        <button aria-label="Phiên sau" onClick={() => step(1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="dots">
        {list.map((x, i) => (
          <button
            key={x.id}
            className={l.id === x.id ? 'on' : ''}
            aria-label={'Xem ' + x.title}
            onClick={() => set(i)}
          />
        ))}
      </div>
    </section>
  )
}
export function Card({ l }) {
  const { go, likes, toggle, now } = useApp()
  const fav = likes.includes(l.id)
  return (
    <article className="card">
      <button
        className="cardLink"
        aria-label={'Xem ' + l.title}
        onClick={() => go('lot/' + l.lot)}
      />
      <div className={'picture picture' + l.lot}>
        <img src={l.image} alt={l.title} />
        <Phase l={l} auction />
        <button
          aria-label={fav ? 'Bỏ lưu' : 'Lưu phiên'}
          aria-pressed={fav}
          onClick={() => toggle(l.id)}
          className="heart"
        >
          <Heart
            size={18}
            color={fav ? '#ed501f' : 'currentColor'}
            fill={fav ? '#ed501f' : 'none'}
          />
        </button>
      </div>
      <div className="cardText">
        <div className="between">
          <small>
            {l.category} · {code(l.lot)}
            {l.legacy ? ' · V1' : ''}
          </small>
          <ArrowUpRight size={16} />
        </div>
        <h3>{l.title}</h3>
        <div className="between values">
          <div>
            <small>Giá khởi điểm</small>
            <b>{l.floor} ETH</b>
          </div>
          <div>
            <small>{phase(l, now) > 4 ? 'Trạng thái' : 'Còn lại'}</small>
            <b>{phase(l, now) > 4 ? phases[phase(l, now)] : <Clock l={l} />}</b>
          </div>
        </div>
      </div>
    </article>
  )
}
export default function Market() {
  const { lots, likes, now } = useApp()
  const [q, search] = useState(''),
    [cat, choose] = useState('Tất cả'),
    [sort, order] = useState('featured'),
    [status, filter] = useState(''),
    [filters, show] = useState(false)
  const match = (s) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
  const items = lots.filter(
    (l) =>
      (cat === 'Tất cả' || (cat === 'Đã lưu' ? likes.includes(l.id) : l.category === cat)) &&
      match(l.title + ' ' + l.category + ' ' + code(l.lot)).includes(match(q.trim())) &&
      (!status || phase(l, now) === Number(status)),
  )
  if (sort === 'time')
    items.sort(
      (a, b) =>
        (a.state === 0 ? deadline(a, now) : Infinity) -
        (b.state === 0 ? deadline(b, now) : Infinity),
    )
  if (sort === 'new') items.reverse()
  if (sort === 'price') items.sort((a, b) => Number(a.floor) - Number(b.floor))
  const recentFirst = (a, b) =>
    Number(a.legacy) - Number(b.legacy) ||
    Number(a.state > 0) - Number(b.state > 0) ||
    b.lot - a.lot
  if (sort === 'featured') items.sort(recentFirst)
  const active = lots.filter((l) => phase(l, now) < 2).sort(recentFirst)
  const cards =
    sort === 'featured' &&
    !q &&
    cat === 'Tất cả' &&
    !status &&
    items.length > 1 &&
    items[0].id === active[0]?.id
      ? [...items.slice(1), items[0]]
      : items
  return (
    <>
      {active.length > 0 && <Hero items={active} />}
      <section className="explore">
        <div className="between tools">
          <h2>Khám phá phiên đấu</h2>
          <div className="row searchGroup">
            <div className="search">
              <Search size={18} />
              <input
                placeholder="Tìm kiếm sản phẩm..."
                aria-label="Tìm kiếm"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            <button
              className={'btn light ' + (filters || status || sort !== 'featured' ? 'chosen' : '')}
              onClick={() => show(!filters)}
            >
              <SlidersHorizontal size={17} /> Bộ lọc
            </button>
          </div>
        </div>
        {filters && (
          <div className="row filterBox">
            <label>
              Trạng thái
              <select value={status} onChange={(e) => filter(e.target.value)}>
                <option value="">Tất cả trạng thái</option>
                {phases.map((p, i) => (
                  <option key={p} value={i}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Sắp xếp
              <select value={sort} onChange={(e) => order(e.target.value)}>
                <option value="featured">Nổi bật</option>
                <option value="time">Sắp hết giờ</option>
                <option value="new">Mới nhất</option>
                <option value="price">Giá tăng dần</option>
              </select>
            </label>
            <button
              className="link"
              onClick={() => {
                filter('')
                order('featured')
                search('')
                choose('Tất cả')
              }}
            >
              Đặt lại
            </button>
          </div>
        )}
        <div className="chips">
          {[
            ...cats.slice(0, 7),
            ...(lots.some((l) => l.category === 'Khác') ? ['Khác'] : []),
            'Đã lưu',
          ].map((c, i) => {
            const Icon = c === 'Đã lưu' ? Heart : icons[i]
            return (
              <button className={cat === c ? 'active' : ''} key={c} onClick={() => choose(c)}>
                <Icon size={16} />
                {c}
              </button>
            )
          })}
        </div>
        {cards.length ? (
          <div className="catalog">
            {cards.map((l) => (
              <Card l={l} key={l.id} />
            ))}
          </div>
        ) : (
          <Empty>
            {cat === 'Đã lưu'
              ? 'Nhấn biểu tượng trái tim trên sản phẩm để lưu.'
              : 'Không tìm thấy phiên phù hợp.'}
          </Empty>
        )}
      </section>
    </>
  )
}
