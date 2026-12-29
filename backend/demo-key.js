import { HDNodeWallet } from 'ethers'

// Public Hardhat test phrase. Never fund these addresses on a live network.
const root = HDNodeWallet.fromPhrase(
  'test test test test test test test test test test test junk',
  '',
  "m/44'/60'/0'/0",
)
export const testWallet = (index) => root.deriveChild(index)
export const demo = (user) => testWallet(20 + user.id)
