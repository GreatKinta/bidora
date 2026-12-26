require('@nomicfoundation/hardhat-ethers')
module.exports = {
  solidity: '0.8.28',
  paths: {
    tests: 'blockchain/test',
    sources: 'blockchain/contracts',
    cache: '.local/cache',
    artifacts: '.local/artifacts',
  },
  networks: { hardhat: { chainId: 31337 } },
}
