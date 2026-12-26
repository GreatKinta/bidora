require('@nomicfoundation/hardhat-ethers')
const journal = process.env.BIDORA_CHAIN_DIR
  ? require('./blockchain/journal.cjs')(process.env.BIDORA_CHAIN_DIR)
  : {}
module.exports = {
  solidity: '0.8.28',
  paths: {
    tests: 'blockchain/test',
    sources: 'blockchain/contracts',
    cache: '.local/cache',
    artifacts: '.local/artifacts',
  },
  networks: { hardhat: { chainId: 31337, ...journal } },
}
