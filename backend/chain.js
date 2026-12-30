import fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import {
  AbiCoder,
  getBytes,
  keccak256,
  JsonRpcProvider,
  ContractFactory,
  Contract,
  parseEther,
  id,
  ZeroAddress,
} from 'ethers'
export const dir = process.env.DATA_DIR || '.local'
fs.mkdirSync(dir, { recursive: true })
export const rpc = new JsonRpcProvider(process.env.RPC || 'http://127.0.0.1:8545', 31337, {
  cacheTimeout: -1,
  staticNetwork: true,
})
export const artifact = JSON.parse(fs.readFileSync('.local/contractVND.json'))
export const addresses = await rpc.send('eth_accounts', [])
const [admin, service, treasury, seller] = addresses
const meta = await rpc.send('hardhat_metadata', [])
if (meta.chainId !== 31337) throw Error('Expected local Hardhat')
export const persistent = process.env.BIDORA_PERSIST === '1'
export const networkRun = async () =>
  persistent
    ? (await rpc.send('bidora_status', [])).run
    : (await rpc.send('hardhat_metadata', [])).instanceId
export const run = await networkRun()
const adminSigner = await rpc.getSigner(0)
const serviceSigner = await rpc.getSigner(1)
if (fs.existsSync(dir + '/network-v2.json') || fs.existsSync(dir + '/network.json'))
  throw Error('Use separate VND volumes')
export const legacy = null
const state = dir + '/network-vnd.json'
const old = fs.existsSync(state) ? JSON.parse(fs.readFileSync(state)) : null
async function load() {
  if (old?.persistent && (old.run !== run || !persistent))
    throw Error('Wrong Hardhat volume. Restore the matching Bidora chain and database.')
  if (old?.run === run && (await rpc.getCode(old.address)) !== '0x')
    return new Contract(old.address, artifact.abi, adminSigner)
  if (old?.persistent || (!legacy && persistent && (await rpc.getBlockNumber()) !== 0))
    throw Error('Missing contract or database. Check both Bidora volumes before continuing.')
  const contract = await new ContractFactory(artifact.abi, artifact.bytecode, serviceSigner).deploy(
    admin,
    service,
    treasury,
  )
  await contract.waitForDeployment()
  fs.writeFileSync(state + '.tmp', JSON.stringify({ run, address: contract.target, persistent }), {
    flush: true,
  })
  fs.renameSync(state + '.tmp', state)
  return contract.connect(adminSigner)
}
export const chain = await load()
export const ledger = new Contract(
  await chain.ledger(),
  JSON.parse(fs.readFileSync('.local/bank.json')).abi,
  adminSigner,
)
// Refuse a stale node instead of offering transactions its runtime cannot process.
await chain.revisions(0)
export const offset = 0
export const config = {
  currency: 'VND',
  bank: ledger.target,
  demoMail: process.env.MAIL_MODE !== 'smtp',
  mailPort: process.env.MAIL_PORT || 8025,
  legacy: null,
  address: chain.target,
  run,
  persistent,
  admin,
  service,
  treasury,
  abi: artifact.abi,
}
let queue = Promise.resolve()
export function send(method, ...args) {
  const task = queue.then(async () => (await chain.connect(serviceSigner)[method](...args)).wait())
  queue = task.catch(() => {})
  return task
}
export async function ticket(n, who, digest) {
  const h = keccak256(
    AbiCoder.defaultAbiCoder().encode(
      ['uint256', 'address', 'uint256', 'address', 'bytes32'],
      [31337, chain.target, n, who, digest],
    ),
  )
  return serviceSigner.signMessage(getBytes(h))
}
export async function fund(wallet) {
  if ((await rpc.getBalance(wallet)) === 0n)
    await rpc.send('hardhat_setBalance', [wallet, '0x' + parseEther('10').toString(16)])
}
export async function register(u) {
  if (!u.wallet || u.admin) return
  const active = !!(u.emailOk && u.kyc === 'OK' && !u.blocked)
  const sell = u.recheck ? 2147483647 : u.sellUntil
  const [v, b, s] = await Promise.all([
    chain.verified(u.wallet),
    chain.buyLock(u.wallet),
    chain.sellLock(u.wallet),
  ])
  if (v !== active || Number(b) !== u.buyUntil || Number(s) !== sell)
    await send('permissions', u.wallet, active, u.buyUntil, sell)
}
export function creation(row) {
  const { product, version, title, category, description, image, floor, deposit, minutes } = row
  return [
    id(product),
    id(row.id),
    row.seller.wallet,
    BigInt(floor).toString(),
    BigInt(deposit).toString(),
    minutes.split(',').map((n) => Number(n) * 60),
    keccak256(
      Buffer.from(
        JSON.stringify([
          product,
          version,
          title,
          category,
          description,
          image,
          floor,
          deposit,
          minutes,
        ]),
      ),
    ),
  ]
}
const samples = [
  [
    1,
    'Leica M6 Classic',
    'Máy ảnh',
    '24000000',
    '2000000',
    1542,
    'Máy ảnh phim 35 mm màu đen, ngàm M. Thân máy kèm ống kính, bề mặt da sần.',
  ],
  [
    8,
    'MacBook Pro 14″',
    'Công nghệ',
    '10000000',
    '2000000',
    540,
    'Vỏ nhôm bạc, màn hình Retina, RAM 16 GB, SSD 512 GB. Kèm bộ sạc.',
  ],
  [
    25,
    'Tai nghe Sony WH-1000XM4',
    'Âm thanh',
    '1200000',
    '200000',
    182,
    'Tai nghe không dây màu đen, chống ồn chủ động. Kèm hộp đựng và cáp sạc.',
  ],
  [
    4,
    'IWC Schaffhausen',
    'Đồng hồ',
    '18000000',
    '2000000',
    902,
    'Đồng hồ chronograph mặt trắng, vỏ thép không gỉ, dây da nâu.',
  ],
  [
    28,
    'Nike Air Max 90 Red',
    'Thời trang',
    '900000',
    '100000',
    384,
    'Giày thể thao tông đỏ, đế trắng. Kích cỡ EU 42.',
  ],
  [
    22,
    'Vespa cổ điển',
    'Xe máy',
    '11500000',
    '1500000',
    1245,
    'Xe tay ga kiểu dáng cổ điển, sơn màu xanh dương.',
  ],
  [
    20,
    'iPhone Pro 256 GB',
    'Công nghệ',
    '4800000',
    '800000',
    700,
    'Điện thoại dung lượng 256 GB với cụm ba camera.',
  ],
  [
    0,
    'Leica 35 mm Vintage',
    'Máy ảnh',
    '8500000',
    '1000000',
    1860,
    'Thân máy kim loại bạc, ống kính 50 mm và nắp bảo vệ.',
  ],
  [
    26,
    'Đồng hồ thông minh',
    'Đồng hồ',
    '800000',
    '100000',
    2850,
    'Mặt tròn, dây đeo trắng, kèm đế sạc.',
  ],
]
// Reconcile successful on-chain creations even after a browser refresh.
const include = { seller: { select: { wallet: true, name: true } } }
export async function confirm(db, row, log) {
  const tx = await rpc.getTransaction(log.transactionHash)
  const args = creation(row)
  if (
    !tx ||
    tx.to?.toLowerCase() !== chain.target.toLowerCase() ||
    tx.from.toLowerCase() !== admin ||
    tx.data !== chain.interface.encodeFunctionData('create', args)
  )
    return false
  await db.listing.update({
    where: { id: row.id },
    data: { status: 'OPEN', lot: Number(log.args.id), run, tx: tx.hash },
  })
  return true
}
export async function bootstrap(db, password) {
  const demo = await db.user.upsert({
    where: { email: 'seller@bidora.local' },
    create: { name: 'Bidora Studio', email: 'seller@bidora.local', password, wallet: seller },
    update: {},
  })
  await db.user.updateMany({
    where: { admin: true },
    data: { wallet: admin, emailOk: true, kyc: 'OK' },
  })
  await db.user.updateMany({
    where: { id: demo.id, kyc: 'NONE' },
    data: { emailOk: true, kyc: 'OK' },
  })
  for (const u of await db.user.findMany({ where: { admin: false, wallet: { not: null } } })) {
    await fund(u.wallet)
    await register(u)
  }
  const creations = await chain.queryFilter(chain.filters.Created())
  for (const [i, title, category, floor, deposit, mins, description] of samples) {
    const key = 'sample-v2-' + run + '-' + i
    const row = await db.listing.upsert({
      where: { id: key },
      update: {},
      create: {
        id: key,
        product: randomUUID(),
        sellerId: demo.id,
        title,
        category,
        description,
        image: '/lots/' + i + '.jpg',
        floor,
        deposit,
        minutes: mins + ',60,60',
        run,
      },
      include,
    })
    if (
      row.lot ||
      !(await chain.verified(row.seller.wallet)) ||
      (await chain.sellLock(row.seller.wallet)) >
        BigInt(await chainTime(await rpc.getBlock('latest')))
    )
      continue
    const previous = creations.find((e) => e.args.request === id(key))
    if (previous) await confirm(db, row, previous)
    else {
      const receipt = await (await chain.create(...creation(row))).wait()
      await confirm(db, row, receipt.logs[0])
    }
  }
}
// A new sample represents another simulated item. Keep the previous listing and its funds intact.
let seeding = false
export async function renewSamples(db, market, fail) {
  if (seeding) fail('Đang tạo phiên mẫu.', 409)
  seeding = true
  try {
    const owner = await db.user.findUnique({ where: { email: 'seller@bidora.local' } })
    if (
      !owner ||
      owner.blocked ||
      owner.recheck ||
      owner.sellUntil > market.clock ||
      !owner.wallet ||
      !(await chain.verified(owner.wallet))
    )
      fail('Người bán mẫu chưa đủ điều kiện.')
    const opened = []
    for (const [i, title, category, floor, deposit, mins, description] of samples) {
      const image = '/lots/' + i + '.jpg'
      const history = market.lots.filter((l) => l.id.startsWith('sample-v2-') && l.image === image)
      if (history.some((l) => l.state < 2 || (l.stage && l.stage !== 7))) continue
      const key = 'sample-v2-' + run + '-renew-' + i + '-' + (history.at(-1)?.lot || 0)
      const row = await db.listing.upsert({
        where: { id: key },
        update: {},
        create: {
          id: key,
          product: randomUUID(),
          sellerId: owner.id,
          title,
          category,
          description,
          image,
          floor,
          deposit,
          minutes: mins + ',60,60',
          run,
        },
        include,
      })
      if (row.lot) continue
      const existing = await chain.queryFilter(chain.filters.Created(null, null, id(key)))
      const log = existing[0] || (await (await chain.create(...creation(row))).wait()).logs[0]
      if (!(await confirm(db, row, log))) fail('Không thể đối chiếu phiên mẫu.')
      opened.push(Number(log.args.id))
    }
    return opened
  } finally {
    seeding = false
  }
}

// Return only public hashes. Never cache calldata, proofs or the reveal salt.
function bidHashes(tx) {
  if (tx.to?.toLowerCase() !== chain.target.toLowerCase()) return {}
  const method = chain.interface.getFunction(tx.data.slice(0, 10))?.name
  if (!['commit', 'updateBid', 'reveal'].includes(method)) return {}
  const args = chain.interface.decodeFunctionData(method, tx.data)
  if (method !== 'reveal') return { commitmentHash: args.digest }
  return {
    revealedHash: keccak256(
      AbiCoder.defaultAbiCoder().encode(
        ['uint256', 'address', 'uint256', 'address', 'uint256', 'bytes32'],
        [tx.chainId, tx.to, args.id, tx.from, args.price, args.salt],
      ),
    ),
  }
}

const facts = new Map()
async function fact(e) {
  const key = e.blockHash + ':' + e.transactionHash
  if (!facts.has(key)) {
    const [tx, receipt, block] = await Promise.all([
      rpc.getTransaction(e.transactionHash),
      rpc.getTransactionReceipt(e.transactionHash),
      rpc.getBlock(e.blockNumber),
    ])
    if (!tx || !receipt || block.hash !== e.blockHash || receipt.blockHash !== e.blockHash)
      throw Error('Receipt mismatch')
    if (facts.size >= 4096) facts.delete(facts.keys().next().value)
    facts.set(key, {
      blockHash: block.hash,
      ...bidHashes(tx),
      stamp: block.timestamp,
      signer: tx.from,
      gas: String(receipt.fee),
      value: String(
        BigInt(
          receipt.logs.find(
            (log) =>
              log.address.toLowerCase() === ledger.target.toLowerCase() &&
              log.topics[0] === id('Debited(address,uint256)'),
          )?.data ?? 0,
        ),
      ),
      method: (e.address.toLowerCase() === chain.target.toLowerCase()
        ? chain
        : legacy
      ).interface.getFunction(tx.data.slice(0, 10))?.name,
      contract: e.address,
    })
  }
  return facts.get(key)
}
export function logEntry(e) {
  const data = Object.fromEntries(e.fragment.inputs.map((k, i) => [k.name, String(e.args[i])]))
  return { ...data, type: e.eventName, hash: e.transactionHash, block: e.blockNumber }
}
export async function snapshot(db) {
  const [head, current, fees, oldEvents, revenue, oldPenalties, legacyTreasury] = await Promise.all(
    [
      rpc.getBlock('latest'),
      chain.queryFilter('*'),
      chain.penalties(),
      legacy ? legacy.queryFilter('*') : [],
      chain.fees(),
      legacy ? legacy.penalties() : 0n,
      legacy ? legacy.balance(treasury) : 0n,
    ],
  )
  const events = [...oldEvents, ...current].sort(
    (a, b) => a.blockNumber - b.blockNumber || a.index - b.index,
  )
  const unique = new Map(
    events
      .filter((e) => e.fragment && e.eventName !== 'Registered')
      .map((e) => [e.transactionHash, e]),
  )
  const details = new Map()
  const list = [...unique.values()]
  for (let i = 0; i < list.length; i += 12)
    await Promise.all(
      list.slice(i, i + 12).map(async (e) => details.set(e.transactionHash, await fact(e))),
    )
  const created = current.filter((e) => e.eventName === 'Created')
  for (const row of await db.listing.findMany({
    where: { status: { in: ['PENDING', 'RELIST'] } },
    include,
  })) {
    const event = created.find((e) => e.args.request === id(row.id))
    if (event) await confirm(db, row, event)
  }
  const rows = await db.listing.findMany({
    where: { run, status: 'OPEN' },
    include,
    orderBy: { lot: 'asc' },
  })
  const clocks = persistent ? await rpc.send('bidora_clocks', []) : []
  const lots = await Promise.all(
    rows.map(async (row) => {
      const n = row.lot,
        prior = n <= offset
      const [l, o, paused, fake, collected] = await Promise.all([
        (prior ? legacy : chain).lot(n),
        prior ? null : chain.orders(n),
        prior ? 0 : chain.paused(n),
        prior ? false : chain.counterfeit(n),
        prior ? true : chain.collected(n),
      ])
      const { sellerId, reason, ...publicRow } = row
      if (row.image.startsWith('data:')) publicRow.image = '/api/image/' + row.id
      return {
        ...publicRow,
        seller: { name: row.seller.name, wallet: l.seller.toLowerCase() },
        legacy: prior,
        advances: clocks.filter(
          (c) => c.lot === n && c.address === (prior ? legacy : chain).target.toLowerCase(),
        ),
        paused: Number(paused),
        fake,
        collected,
        stage: Number(o?.stage || 0),
        previous: Number(o?.previous || 0),
        due: Number(o?.due || 0),
        updated: Number(o?.updated || 0),
        refund: String(o?.refund || 0),
        fault: Number(o?.fault || 0),
        resolution:
          current
            .find(
              (e) =>
                e.eventName === 'Moderated' &&
                Number(e.args.id) === n &&
                current.some(
                  (s) => s.eventName === 'Settled' && s.transactionHash === e.transactionHash,
                ),
            )
            ?.args.action.toString() || null,
        tracked: !!o?.tracked,
        returnTracked: !!o?.returnTracked,
        extended: !!o?.extended,
        bidEnd: Number(l.bidEnd),
        revealEnd: Number(l.revealEnd),
        payEnd: Number(l.payEnd),
        state: Number(l.state),
        bids: Number(l.bids),
        opened: Number(l.opened),
        winner: l.winner === ZeroAddress ? null : l.winner,
        best: String(l.best),
      }
    }),
  )
  return {
    run,
    lots,
    events: events
      .filter((e) => e.fragment && e.eventName !== 'Registered')
      .map((e) => ({ ...logEntry(e), ...details.get(e.transactionHash) })),
    block: head.number,
    clock: await chainTime(head),
    fees: String(revenue),
    penalties: String(fees + oldPenalties),
    legacyTreasury: String(legacyTreasury),
  }
}
// Hardhat's virtual timestamp keeps moving between blocks, even after a time jump.
export async function chainTime(head) {
  const offset = Number(await rpc.send('evm_increaseTime', [0]))
  return Math.max(head.timestamp, Math.floor(Date.now() / 1000) + offset)
}
