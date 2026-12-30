import React from 'react'
import { Wallet, Lock, CheckCircle2 } from 'lucide-react'
import { useApp, Copy, money, short, date, Phase, eq, code } from './core'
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
function pct(part, total) {
  if (!total || total <= 0n || !part || part <= 0n) return 0
  return Number((part * 1000n) / total) / 10
}
export default function Receipt({ l }) {
  const { events, me, act, tx, busy } = useApp()
  const { txs, paid, settled, buyer, seller, incoming, allocated, balanced } = receipt(l, events)
  if (!paid) return null
  const deposit = txs.find((t) => t.method === 'commit' && eq(t.signer, l.winner))
  const credit = (v, t) =>
    BigInt(v) > 0n ? (t ? 'Đã rút · Khối ' + t.block : 'Đã ghi có · Chờ rút về ví') : ''
  const label = (t) =>
    t.method === 'expire'
      ? l.fault === 20
        ? 'Quá 72 giờ chưa gửi hàng · Hoàn đủ, trừ 20 điểm'
        : 'Tự giải ngân sau 48 giờ'
      : t.type === 'Moderated'
        ? actions[t.action] || t.method
        : methods[t.method] || t.method
  const sellerShare = settled ? BigInt(settled.sellerNet) : 0n
  const refundShare = settled ? BigInt(settled.refund) : 0n
  const feeShare = settled ? BigInt(settled.fee) : 0n
  const sellerPct = settled ? pct(sellerShare, allocated) : 0
  const refundPct = settled ? pct(refundShare, allocated) : 0
  const feePct = settled ? pct(feeShare, allocated) : 0
  const claimable = me && BigInt(me.balance || 0) > 0n
  return (
    <section className="panel stack receipt">
      <div className="between">
        <h3>Quyết toán & Biên lai · {code(l.lot)}</h3>
        <button className="link" onClick={() => window.print()}>
          In / Lưu PDF
        </button>
      </div>
      <div className="between">
        <b>{l.title}</b>
        <Phase l={l} />
      </div>
      <small>Hardhat · 31337 · Hợp đồng {paid.contract}</small>
      <small>Ví thắng {l.winner}</small>

      <div className="escrowBox stack compact">
        <div className="between">
          <span className="row escrowTitle">
            {settled ? (
              <CheckCircle2 size={16} aria-hidden="true" />
            ) : (
              <Lock size={16} aria-hidden="true" />
            )}
            <b>{settled ? 'Phân bổ dòng tiền từ hợp đồng' : 'Tiền đang khóa giữ hộ (Escrow)'}</b>
          </span>
          <b>{money(settled ? allocated : incoming)} VNĐ</b>
        </div>
        {!settled ? (
          <>
            <div className="splitBar" aria-label="Tiền đang giữ hộ trong hợp đồng">
              <span className="segHeld" style={{ width: '100%' }} />
            </div>
            <div className="splitLegend">
              <span>
                <i className="dotHeld" /> Cọc ban đầu: <b>{money(deposit?.value || 0)} VNĐ</b>
              </span>
              <span>
                Thanh toán thêm: <b>{money(paid.value)} VNĐ</b>
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="splitBar" aria-label="Tỷ lệ phân bổ dòng tiền quyết toán">
              {sellerShare > 0n && (
                <span
                  className="segSeller"
                  style={{ width: Math.max(sellerPct, 4) + '%' }}
                  title={'Người bán nhận: ' + money(sellerShare) + ' VNĐ'}
                />
              )}
              {refundShare > 0n && (
                <span
                  className="segBuyer"
                  style={{ width: Math.max(refundPct, 4) + '%' }}
                  title={'Hoàn người mua: ' + money(refundShare) + ' VNĐ'}
                />
              )}
              {feeShare > 0n && (
                <span
                  className="segFee"
                  style={{ width: Math.max(feePct, 3) + '%' }}
                  title={'Phí sàn 2%: ' + money(feeShare) + ' VNĐ'}
                />
              )}
            </div>
            <div className="splitLegend">
              {sellerShare > 0n && (
                <span>
                  <i className="dotSeller" /> Người bán ({sellerPct}%):{' '}
                  <b>{money(sellerShare)} VNĐ</b>
                </span>
              )}
              {refundShare > 0n && (
                <span>
                  <i className="dotBuyer" /> Hoàn người mua ({refundPct}%):{' '}
                  <b>{money(refundShare)} VNĐ</b>
                </span>
              )}
              {feeShare > 0n && (
                <span>
                  <i className="dotFee" /> Phí sàn ({feePct}%): <b>{money(feeShare)} VNĐ</b>
                </span>
              )}
            </div>
          </>
        )}
      </div>

      {claimable && (
        <div className="claimBanner between">
          <div className="stack compact">
            <b className="row">
              <Wallet size={17} aria-hidden="true" /> Số dư hợp đồng chờ rút về ví
            </b>
            <small>
              Bạn đang có <b>{money(me.balance)} VNĐ</b> đã quyết toán trên hợp đồng, bấm rút để
              chuyển về số dư ví VNĐ khả dụng.
            </small>
          </div>
          <button
            className="btn primary"
            disabled={busy}
            onClick={() => act(() => tx('withdraw'), 'Đã rút tiền về ví')}
          >
            Rút {money(me.balance)} VNĐ về ví
          </button>
        </div>
      )}

      <div className="receiptGrid">
        {[
          ['Cọc của người thắng', deposit?.value],
          ['Thanh toán thêm', paid.value],
          ['Tổng đã nộp', incoming],
          ...(settled
            ? [
                ['Hoàn cho người mua', settled.refund, credit(settled.refund, buyer)],
                ['Người bán nhận', settled.sellerNet, credit(settled.sellerNet, seller)],
                ['Phí sàn (2%)', settled.fee],
                ['Tổng phân bổ', allocated],
              ]
            : []),
        ].map(([key, v, note]) => (
          <div key={key}>
            <small>{key}</small>
            <b>{v === undefined ? '—' : money(v) + ' VNĐ'}</b>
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
      <small>Hệ thống chi trả phí mạng. Một lần rút có thể gộp nhiều phiên.</small>
      <h3>Nhật ký giao dịch chuỗi khối</h3>
      <div className="timeline">
        {txs.map((t) => (
          <div key={t.hash}>
            <small>
              {date(t.stamp)} · Khối {t.block}
            </small>
            <b>{label(t)}</b>
            <small>{short(t.signer)}</small>
            {t.type === 'Withdrawn' && <small>Tổng rút về ví {money(t.amount)} VNĐ</small>}
            <Copy value={t.hash} label={'Tx ' + short(t.hash)} />
            <small className="printHash">{t.hash}</small>
          </div>
        ))}
      </div>
    </section>
  )
}
