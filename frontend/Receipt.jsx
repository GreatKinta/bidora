import React from 'react'
import { useApp, Copy, eth, short, date, Phase, eq, code } from './core'
import { receipt } from '../shared/receipt'

const methods = {
  create: 'Mở phiên',
  updateBid: 'Cập nhật giá kín',
  commit: 'Cam kết và nộp cọc',
  reveal: 'Mở giá',
  finalize: 'Chốt phiên',
  pay: 'Thanh toán phần còn lại',
  withdraw: 'Rút về ví',
  receiveGoods: 'Người mua xác nhận nhận hàng',
  dispute: 'Mở tranh chấp',
}
const actions = [
  '',
  'Cập nhật vận đơn',
  'Bàn giao vận chuyển',
  'Giao thành công',
  'Xác nhận thất lạc',
  'Xác nhận không gửi hàng',
  'Phân xử',
  'Gia hạn trả hàng',
  'Bác yêu cầu hoàn tiền',
  'Đã nhận hàng trả',
  'Từ chối nhận hàng trả',
  'Hủy phiên',
  'Tạm dừng',
  'Tiếp tục phiên',
  'Xác minh hàng giả',
  'Xác minh biên nhận',
]
export default function Receipt({ l }) {
  const { events } = useApp()
  const { txs, paid, settled, buyer, seller, incoming, gas, allocated, balanced } = receipt(
    l,
    events,
  )
  if (!paid) return null
  const deposit = txs.find((t) => t.method === 'commit' && eq(t.signer, l.winner))
  const credit = (v, t) =>
    BigInt(v) > 0n ? (t ? 'Đã rút · Khối ' + t.block : 'Đã ghi có · Chưa rút') : ''
  const label = (t) =>
    t.method === 'expire'
      ? l.fault === 20
        ? 'Quá 72 giờ chưa gửi hàng · Hoàn đủ, trừ 20 điểm'
        : 'Tự giải ngân sau 48 giờ'
      : t.type === 'Moderated'
        ? actions[t.action] || t.method
        : methods[t.method] || t.method
  return (
    <section className="panel stack receipt">
      <div className="between">
        <h3>Biên lai · {code(l.lot)}</h3>
        <button className="link" onClick={() => window.print()}>
          In / Lưu PDF
        </button>
      </div>
      <b>{l.title}</b>
      <small>Hardhat · 31337 · Hợp đồng {paid.contract}</small>
      <small>Ví thắng {l.winner}</small>
      <div>
        <Phase l={l} />
      </div>
      <div className="receiptGrid">
        {[
          ['Cọc của người thắng', deposit?.value],
          ['Thanh toán thêm', paid.value],
          ['Tổng đã nộp', incoming],
          ['Gas người mua', gas],
          ...(settled
            ? [
                ['Hoàn cho người mua', settled.refund, credit(settled.refund, buyer)],
                ['Người bán nhận', settled.sellerNet, credit(settled.sellerNet, seller)],
                ['Phí sàn', settled.fee],
                ['Tổng phân bổ', allocated],
              ]
            : []),
        ].map(([key, v, note]) => (
          <div key={key}>
            <small>{key}</small>
            <b>{v === undefined ? '—' : eth(v) + ' ETH'}</b>
            {note && <small>{note}</small>}
          </div>
        ))}
      </div>
      {settled && (
        <div className={balanced ? 'success' : 'notice'}>
          {balanced
            ? 'Đã đối soát · Tổng nộp bằng giá trúng và tổng phân bổ.'
            : 'Chưa khớp số tiền. Kiểm tra lịch sử giao dịch.'}
        </div>
      )}
      <small>
        Gas tính theo giao dịch trong dòng thời gian, tách khỏi giá mua. Một lần rút có thể gộp
        nhiều phiên.
      </small>
      <h3>Dòng thời gian</h3>
      <div className="timeline">
        {txs.map((t) => (
          <div key={t.hash}>
            <small>
              {date(t.stamp)} · Khối {t.block}
            </small>
            <b>{label(t)}</b>
            <small>
              {short(t.signer)} · Gas {eth(t.gas)} ETH
            </small>
            {t.type === 'Withdrawn' && <small>Tổng rút về ví {eth(t.amount)} ETH</small>}
            <Copy value={t.hash} label={'Tx ' + short(t.hash)} />
            <small className="printHash">{t.hash}</small>
          </div>
        ))}
      </div>
    </section>
  )
}
