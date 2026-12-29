// Read-only preview. Time changes require confirmation in the authenticated Admin UI.
import { timePreview } from '../shared/orders.js'
const lot = Number(process.argv[2])
const market = await (await fetch('http://127.0.0.1:3080/api/market?refresh=1')).json()
const plan = timePreview(market, lot)
if (!plan) throw Error('Không có mốc tiếp theo.')
console.table(
  plan.affected.map((a) => ({ lot: a.lot, title: a.title, impact: a.steps.join(', ') })),
)
console.log('Chưa thay đổi thời gian. Hãy xác nhận trong trang Admin của phiên #' + lot)
