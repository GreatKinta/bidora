import solc from 'solc'
import fs from 'node:fs'
for (const version of ['V1', '', 'VND']) {
  const source = fs.readFileSync(
    'blockchain/contracts/Bidora' + (version === 'VND' ? '' : version) + '.sol',
    'utf8',
  )
  const result = JSON.parse(
    solc.compile(
      JSON.stringify({
        language: 'Solidity',
        sources: {
          'Bidora.sol': { content: source },
          ...(version === 'VND'
            ? {
                'BidoraVND.sol': {
                  content: fs.readFileSync('blockchain/contracts/BidoraVND.sol', 'utf8'),
                },
              }
            : {}),
        },
        settings: {
          optimizer: { enabled: true, runs: 200 },
          viaIR: true,
          outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'storageLayout'] } },
        },
      }),
    ),
  )
  for (const e of result.errors || []) console.error(e.formattedMessage)
  if (result.errors?.some((e) => e.severity === 'error')) process.exit(1)
  const c =
    version === 'VND'
      ? result.contracts['BidoraVND.sol'].BidoraVND
      : result.contracts['Bidora.sol'].Bidora
  if (version === 'VND')
    fs.writeFileSync(
      '.local/bank.json',
      JSON.stringify({ abi: result.contracts['BidoraVND.sol'].DemoBank.abi }),
    )
  fs.mkdirSync('.local', { recursive: true })
  fs.writeFileSync(
    '.local/contract' + version + '.json',
    JSON.stringify({
      abi: c.abi,
      storageLayout: c.storageLayout,
      bytecode: '0x' + c.evm.bytecode.object,
    }),
  )
  console.log('Bidora compiled', version, solc.version())
}
