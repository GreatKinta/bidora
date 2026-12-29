import { testWallet, demo } from '../backend/demo-key.js'
import fs from 'node:fs'
console.log('ONLY FOR LOCAL HARDHAT 31337. NEVER SEND REAL FUNDS.')
if (process.argv[2]) {
  const id = Number(process.argv[2])
  if (!Number.isSafeInteger(id) || id <= 0 || id >= 2 ** 31 - 20)
    throw Error('Expected a numeric demo user ID')
  const w = demo({ id })
  console.log('Hardhat demo #' + id, w.address, w.privateKey)
  process.exit(0)
}
console.log(
  'admin@bidora.local / seller@bidora.local • initial password only (ignore if changed):',
  fs.readFileSync((process.env.DATA_DIR || '.local') + '/password', 'utf8'),
)
for (const [i, name] of [
  'Admin',
  null,
  'Quỹ',
  'Người bán mẫu',
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
].entries()) {
  if (!name) continue
  const wallet = testWallet(i)
  console.log(name, wallet.address, wallet.privateKey)
}
