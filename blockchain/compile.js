import solc from 'solc'
import fs from 'node:fs'
const source = fs.readFileSync('blockchain/contracts/Bidora.sol', 'utf8')
const result = JSON.parse(
  solc.compile(
    JSON.stringify({
      language: 'Solidity',
      sources: { 'Bidora.sol': { content: source } },
      settings: {
        optimizer: { enabled: true, runs: 200 },
        viaIR: true,
        outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
      },
    }),
  ),
)
for (const e of result.errors || []) console.error(e.formattedMessage)
if (result.errors?.some((e) => e.severity === 'error')) process.exit(1)
const c = result.contracts['Bidora.sol'].Bidora
fs.mkdirSync('.local', { recursive: true })
fs.writeFileSync(
  '.local/contract.json',
  JSON.stringify({ abi: c.abi, bytecode: '0x' + c.evm.bytecode.object }),
)
console.log('Bidora compiled', solc.version())
