import { HDNodeWallet } from 'ethers'
import fs from 'node:fs'
console.log('ONLY FOR LOCAL HARDHAT 31337. NEVER SEND REAL FUNDS.')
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
  const wallet = HDNodeWallet.fromPhrase(
    'test test test test test test test test test test test junk',
    '',
    "m/44'/60'/0'/0/" + i,
  )
  console.log(name, wallet.address, wallet.privateKey)
}
