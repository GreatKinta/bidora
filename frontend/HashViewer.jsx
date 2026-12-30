import React, { useState } from 'react'
import { Copy, code, money, short } from './core'
import './HashViewer.css'

function Hash({ label, value }) {
  if (!value) return null
  return (
    <div className="hashField">
      <div><strong>{label}</strong><Copy value={value} label="Sao chép" /></div>
      <code>{value}</code>
    </div>
  )
}

export default function HashViewer({ events }) {
  const [selected, select] = useState('')
  const [tx, selectTx] = useState('')
  const bids = new Map()
  const transactions = new Map()
  for (const e of events) {
    if (e.blockHash && !transactions.has(e.hash)) transactions.set(e.hash, e)
    if (!['Committed', 'BidUpdated', 'Revealed'].includes(e.type)) continue
    const key = e.contract + ':' + e.id + ':' + e.wallet.toLowerCase()
    if (!bids.has(key)) bids.set(key, [])
    bids.get(key).push(e)
  }
  if (!transactions.size) return null
  const key = bids.has(selected) ? selected : [...bids.keys()].at(-1)
  const history = bids.get(key) || []
  const reveal = history.find(e => e.type === 'Revealed')
  const versions = history.filter(e => e.type !== 'Revealed')
  const current = versions.at(-1)?.commitmentHash
  const match = current && reveal?.revealedHash && current === reveal.revealedHash
  const focused = transactions.get(tx) || history.at(-1) || [...transactions.values()].at(-1)
  return (
    <div className="hashViewer">
      <h3>Đối chiếu mã băm</h3>
      {key && <>
        <label>Phiên và ví đặt giá
          <select value={key} onChange={e => { select(e.target.value); selectTx('') }}>
            {[...bids].reverse().map(([id, rows]) =>
              <option key={id} value={id}>{code(rows[0].id)} · {short(rows[0].wallet)} · Khối {rows[0].block}</option>
            )}
          </select>
        </label>
        <small>Keccak-256 · Mã băm kết hợp mã mạng, hợp đồng, phiên, ví, giá và chuỗi ngẫu nhiên (salt).</small>
        {versions.map((e,i) =>
          <Hash key={e.hash} label={`Lần ${i+1} · Khối ${e.block} · ${i === versions.length-1 ? 'Cam kết cuối' : 'Đã thay thế'}`} value={e.commitmentHash} />
        )}
        {reveal ? <>
          <Hash label={`Tính lại khi mở giá · Khối ${reveal.block}`} value={reveal.revealedHash} />
          <div className={match ? 'success' : 'notice'}>
            {match ? 'Trùng khớp với cam kết cuối' : !current || !reveal.revealedHash ? 'Thiếu dữ liệu đối chiếu' : 'Mã băm không khớp'} · {money(reveal.price)} VNĐ
          </div>
        </> : <p>Chưa có giao dịch mở giá của ví này. Giá vẫn được giữ kín.</p>}
      </>}
      <details>
        <summary>Mã giao dịch và mã khối · Khối {focused.block}</summary>
        <label>Chọn giao dịch để xem mã đầy đủ
          <select value={focused.hash} onChange={e => selectTx(e.target.value)}>
            {[...transactions.values()].reverse().map(e =>
              <option key={e.hash} value={e.hash}>{e.id ? code(e.id) : 'Ví'} · Khối {e.block} · {e.method || e.type} · {short(e.hash)}</option>
            )}
          </select>
        </label>
        <Hash label="Mã giao dịch (Tx)" value={focused.hash} />
        <Hash label="Mã khối (Block hash)" value={focused.blockHash} />
      </details>
    </div>
  )
}
