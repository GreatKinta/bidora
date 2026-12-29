// V1 pays immediately. V2 credits sellers only on settlement.
export const settled = (l) => (l.legacy ? l.state === 2 : l.stage === 7)
export const sold = (l) => settled(l) && BigInt(l.best) > BigInt(l.refund)
export function totals(lots) {
  const result = { sales: 0, full: 0, partial: 0, volume: 0n, refunds: 0n, held: 0n }
  for (const l of lots) {
    if (!settled(l)) {
      if (l.state === 2) result.held += BigInt(l.best)
      continue
    }
    result.volume += BigInt(l.best) - BigInt(l.refund)
    result.refunds += BigInt(l.refund)
    if (!sold(l)) result.full++
    else {
      result.sales++
      if (BigInt(l.refund) > 0n) result.partial++
    }
  }
  return result
}
export function outcome(l) {
  if (!BigInt(l.refund)) return 15
  if (sold(l)) return 16
  if (l.fault === 20) return 17
  if (l.resolution === '4') return 18
  return 19
}
const stages = [
  '',
  'Hết hạn gửi hàng',
  'Chuyển tra soát',
  'Tự giải ngân',
  'Đến hạn phân xử',
  'Kiểm tra trả hàng',
  'Tra soát hàng trả',
]
export function milestones(l) {
  if (l.paused) return [[l.paused + 172800, 'Hủy và hoàn cọc']]
  if (l.stage === 1 && !l.tracked) return [[l.due, 'Hoàn toàn bộ và phạt người bán −20 điểm']]
  if (l.stage) return l.due ? [[l.due, stages[l.stage]]] : []
  return l.state < 2
    ? [
        [l.bidEnd, 'Hết đặt giá'],
        [l.revealEnd, 'Hết mở giá'],
        [l.payEnd, 'Hết thanh toán'],
      ]
    : []
}
export function timePreview(m, lot) {
  const target = m.lots.find((l) => l.lot === lot)
  const next = target && milestones(target).find(([time]) => time > m.clock)?.[0]
  if (!next) return null
  const affected = m.lots.flatMap((l) => {
    const crosses = milestones(l).filter(([time]) => time > m.clock && time <= next)
    return crosses.length
      ? [
          {
            lot: l.lot,
            title: l.title,
            steps: crosses.map(([, s]) => s),
            bids: l.bids,
            opened: l.opened,
          },
        ]
      : []
  })
  return {
    lot,
    next,
    block: m.block,
    affected: affected.sort((a, b) => Number(b.lot === lot) - Number(a.lot === lot)),
  }
}
