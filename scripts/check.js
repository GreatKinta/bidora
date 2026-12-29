// Disposable service: independent SQLite, network and ports inside compose run.
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { ethers } from 'ethers'
import { seal, unseal } from '../frontend/backup.js'
execFileSync(
  process.execPath,
  [
    '--test',
    'scripts/policy.test.js',
    'scripts/backup.test.js',
    'scripts/nonce.test.js',
    'scripts/orders.test.js',
    'scripts/wallet-errors.test.js',
  ],
  {
    stdio: 'inherit',
  },
)
const dir = mkdtempSync(join(tmpdir(), 'bidora-check-'))
const env = {
  ...process.env,
  DATA_DIR: dir,
  TEST_MAIL_DIR: dir,
  MAIL_MODE: 'demo',
  DATABASE_URL: 'file:' + dir + '/test.db',
  RPC: 'http://127.0.0.1:8545',
  BIDORA_CHAIN_DIR: dir + '/chain',
  BIDORA_PERSIST: '1',
}
const url = 'http://127.0.0.1:3080/api/'
writeFileSync(dir + '/test.db', '')
execFileSync('node_modules/.bin/prisma', ['db', 'push', '--skip-generate'], {
  env,
  stdio: 'inherit',
})
const signer = (i) =>
  ethers.HDNodeWallet.fromPhrase(
    'test test test test test test test test test test test junk',
    '',
    "m/44'/60'/0'/0/" + i,
  )
const node = () =>
  spawn('node_modules/.bin/hardhat', ['node', '--hostname', '0.0.0.0'], {
    env,
    stdio: ['ignore', 'ignore', 'inherit'],
  })
let hh = node(),
  api
async function waitFor(fn) {
  for (let i = 0; i < 120; i++) {
    try {
      if (await fn()) return
    } catch {}
    await wait(250)
  }
  throw Error('Service failed to start')
}
async function start() {
  await waitFor(async () => {
    const r = await fetch(env.RPC, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'bidora_status', params: [] }),
    })
    return !!(await r.json()).result?.run
  })
  api = spawn(process.execPath, ['backend/server.js'], { env, stdio: 'inherit' })
  await waitFor(async () => (await fetch(url + 'config')).ok)
}
function session() {
  let cookie = ''
  return async (endpoint, data, status = 200) => {
    const r = await fetch(url + endpoint, {
      method: data ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify(data),
    })
    if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0]
    const text = await r.text()
    assert.equal(r.status, status, endpoint + ' ' + r.status + ' ' + text.slice(0, 160))
    return r.headers.get('content-type')?.includes('application/json') ? JSON.parse(text) : text
  }
}
async function link(call, i, expected = 200) {
  const w = signer(i),
    wallet = w.address
  const { nonce } = await call('challenge', { wallet })
  const signature = await w.signMessage(nonce)
  await call('link', { wallet, signature }, expected)
  if (expected === 200) await call('link', { wallet, signature }, 400)
}
async function main() {
  await start()
  if (process.argv.includes('--serve')) {
    console.log('Ready for UI checks')
    await new Promise(() => {})
  }
  const user = session(),
    admin = session(),
    other = session()
  const credentials = { name: 'Người bán', email: 'new@example.org', password: 'password-test' }
  const root = { email: 'admin@bidora.local', password: readFileSync(dir + '/password', 'utf8') }
  await admin('login', root)
  await user('register', { ...credentials, admin: true })
  assert.equal((await user('me')).admin, false)
  await user('register', credentials, 400)
  await user('review', {}, 403)
  await user('listings', {}, 400)
  function otp(target, subject = 'Xác minh email') {
    const msgs = readFileSync(dir + '/outbox', 'utf8')
      .trim()
      .split('\n')
      .map((x) => JSON.parse(x))
    return msgs
      .reverse()
      .find((m) => m.to[0].address === target && m.subject.startsWith(subject))
      .text.match(/\d{6}/)[0]
  }
  const image = 'data:image/png;base64,iVBORw0KGgo='
  async function kyc(who, doc) {
    const { email, id } = await who('me')
    const code = otp(email)
    await who('email', { code })
    if (doc === '000000000009') await who('identity', { number: '000000000008' }, 400)
    await who('identity', { number: '123' }, 400)
    await who('identity', { number: doc, photos: [image] }, 400)
    await who('identity', { number: doc })
    assert.deepEqual(await admin('identity/' + id), { number: doc })
    assert.equal((await who('me')).kyc, 'PENDING')
    await admin('kyc', { id, approve: true })
    assert((await who('me')).ready)
  }
  await user('logout', {})
  await user('login', { ...credentials, password: 'invalid-password' }, 400)
  await user('login', credentials)
  await link(user, 8)
  await other('register', { ...credentials, email: 'other@example.org' })
  await link(other, 8, 400)
  await link(other, 9)
  await user('listings', {}, 400)
  await kyc(user, '000000000008')
  await kyc(other, '000000000009')
  await other('identity/' + (await user('me')).id, undefined, 403)
  const stranger = session()
  await stranger('register', { ...credentials, email: 'guest@example.org' })
  const fresh = ethers.Wallet.createRandom()
  const challenge = await stranger('challenge', { wallet: fresh.address })
  await stranger(
    'link',
    { wallet: fresh.address, signature: await signer(4).signMessage(challenge.nonce) },
    400,
  )
  await stranger('link', {
    wallet: fresh.address,
    signature: await fresh.signMessage(challenge.nonce),
  })
  const checkRPC = new ethers.JsonRpcProvider(env.RPC, 31337, { cacheTimeout: -1 })
  assert.equal(await checkRPC.getBalance(fresh.address), ethers.parseEther('10'))
  const info = await stranger('wallet?address=' + fresh.address)
  assert.equal(info.wei, String(ethers.parseEther('10')))
  assert.equal(info.nonce, 0)
  assert.equal(info.latest, 0)
  assert.equal(info.hash, (await checkRPC.getBlock(info.block)).hash)
  assert.equal((await stranger('me')).walletInfo.wei, info.wei)
  await user('wallet?address=' + fresh.address, undefined, 403)
  await session()('wallet?address=' + fresh.address, undefined, 401)
  console.log('PASS wallet balance, nonce, chain identity and access checks')
  await kyc(stranger, '000000000010')
  const guest = (await stranger('me')).id
  await admin('block', { id: guest, blocked: true })
  await stranger('me', undefined, 401)
  await admin('block', { id: guest, blocked: false })
  await stranger('me', undefined, 401)
  await stranger('login', { ...credentials, email: 'guest@example.org' })
  assert.equal((await stranger('me')).ready, true)
  console.log('PASS fresh wallet, signature mismatch, test funding and login lock')
  console.log('PASS registration, sessions, roles, signature replay, wallet uniqueness')
  const form = {
    title: 'Máy ảnh kiểm thử',
    category: 'Máy ảnh',
    image: '/lots/1.jpg',
    description: 'Ảnh chụp minh họa',
    floor: '1',
    deposit: '0.2',
    minutes: [10, 10, 10],
  }
  await user('listings', { ...form, deposit: '2' }, 400)
  const first = await user('listings', form)
  await admin('review', { id: first.id, hash: ethers.ZeroHash }, 400)
  await admin('review', { id: first.id, reason: 'Bổ sung ảnh' })
  await other('listings', { ...form, parent: first.id }, 403)
  const picture = readFileSync('frontend/public/lots/1.jpg')
  const request = await user('listings', {
    ...form,
    image: 'data:image/jpeg;base64,' + picture.toString('base64'),
    parent: first.id,
  })
  const config = await admin('config')
  const rpc = new ethers.JsonRpcProvider(env.RPC, 31337, { cacheTimeout: -1 })
  assert.equal((await admin('wallet?address=' + config.treasury)).nonce, 0)
  const transfer = await fresh.connect(rpc).sendTransaction({ to: signer(9).address, value: 1n })
  const mined = await transfer.wait()
  const c = new ethers.Contract(config.address, config.abi, await rpc.getSigner(0))
  const previousHead = await rpc.getBlockNumber()
  const beforeCalls = await rpc.send('bidora_diagnostics', [])
  await assert.rejects(rpc.send('eth_call', [{ to: c.target, data: '0xdeadbeef' }, 'latest']))
  assert.equal((await rpc.send('bidora_diagnostics', [])).unknown, beforeCalls.unknown + 1)
  assert((await c.count()) > 0n)
  assert.equal(await rpc.getBlockNumber(), previousHead)
  const local = session()
  const demoEmail = 'local-test@example.org'
  await local('register', { ...credentials, email: demoEmail })
  await local('local/link', {}, 403)
  await local('email', { code: otp(demoEmail) })
  const linked = await local('local/link', {})
  assert.equal((await local('me')).wallet, linked.wallet)
  assert.equal(await rpc.getBalance(linked.wallet), ethers.parseEther('10'))
  await local('local/link', {}, 400)
  await admin('local/link', {}, 403)
  assert.equal((await stranger('me')).localAvailable, false)
  const sendLocal = async (actor, method, args, value = 0n, patch = {}, expected = 200) => {
    const from = (await actor('me')).wallet
    const body = {
      from,
      to: c.target,
      run: config.run,
      nonce: await rpc.getTransactionCount(from, 'pending'),
      value: String(value),
      data: c.interface.encodeFunctionData(method, args),
      ...patch,
    }
    const out = await actor('local/send', body, expected)
    if (expected === 200) {
      const receipt = await rpc.getTransactionReceipt(out.hash)
      assert.equal(receipt.from.toLowerCase(), body.from.toLowerCase())
      assert.equal(receipt.status, 1)
    }
    return out
  }
  await sendLocal(local, 'withdraw', [], 0n, { from: config.treasury }, 403)
  await sendLocal(other, 'withdraw', [], 0n, { from: config.admin }, 403)
  await sendLocal(other, 'withdraw', [], 0n, { to: config.service }, 403)
  await sendLocal(admin, 'permissions', [linked.wallet, true, 0, 0], 0n, {}, 403)
  await sendLocal(stranger, 'withdraw', [], 0n, {}, 403)
  await sendLocal(other, 'withdraw', [], 0n, { nonce: 99999 }, 400)
  await sendLocal(local, 'finalize', [1], 0n, { run: 'different' }, 403)
  await sendLocal(local, 'commit', [1, ethers.ZeroHash, '0x'], 0n, {}, 403)
  console.log(
    'PASS local wallet creation, funding, sender isolation, role, method, nonce and network checks',
  )
  async function approve(r) {
    const row = (await admin('me')).rows.find((x) => x.id === r.id)
    await sendLocal(user, 'create', row.args, 0n, {}, 403)
    const altered = [...row.args]
    altered[2] = linked.wallet
    await sendLocal(admin, 'create', altered, 0n, {}, 400)
    const tx = await sendLocal(admin, 'create', row.args)
    await admin('review', { id: r.id, hash: tx.hash })
    await admin('review', { id: r.id, hash: tx.hash })
    return Number(await c.count())
  }
  const lot = await approve(request)
  const photo = await fetch(url + 'image/' + request.id)
  assert.equal(photo.headers.get('content-type'), 'image/jpeg')
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()), picture)
  const owner = signer(8).address
  assert.equal((await c.lot(lot)).seller, owner)
  await user('listings', { parent: request.id, reuse: true }, 400)
  console.log('PASS validation, reject/edit, access checks, on-chain receipt, idempotent approval')
  const bidder = c.connect(await rpc.getSigner(9))
  const bid = async (n) => {
    const hash = ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(
        ['uint256', 'address', 'uint256', 'address', 'uint256', 'bytes32'],
        [31337, c.target, n, signer(9).address, ethers.parseEther('2'), ethers.ZeroHash],
      ),
    )
    const info = { tag: n + ':' + c.target, price: '2', salt: ethers.ZeroHash }
    const password = 'buyer-password'
    const cipher = await seal(info, password)
    const { proof } = await other('backup/' + n, { digest: hash, cipher })
    await sendLocal(other, 'commit', [n, hash, proof], ethers.parseEther('0.2'))
    assert.equal((await other('local/offer/' + n)).digest, hash)
    const stored = await other('backup/' + n)
    assert.deepEqual(await unseal(stored.cipher, password, info.tag), info)
    await user('backup/' + n, undefined, 404)
  }
  const next = async (n) => {
    const start = await admin('market?refresh=1')
    const others = (m) =>
      m.lots
        .filter((l) => l.lot !== n)
        .map((l) => [l.lot, l.bidEnd, l.revealEnd, l.payEnd, l.due, l.paused, l.advances])
    const { token, affected } = await admin('advance', { lot: n, preview: true })
    assert.equal(affected[0].lot, n)
    assert.equal(affected.length, 1)
    await admin('advance', { lot: n, token })
    const end = await admin('market?refresh=1')
    assert.deepEqual(others(end), others(start))
    assert(end.clock >= start.clock && end.clock - start.clock < 30)
    assert.equal(
      end.lots.find((l) => l.lot === n).advances.length,
      start.lots.find((l) => l.lot === n).advances.length + 1,
    )
  }
  const stop = (child, signal = 'SIGTERM') =>
    new Promise((resolve) => {
      child.once('exit', resolve)
      child.kill(signal)
    })
  async function restart() {
    const before = await user('market?refresh=1')
    const previousWallet = await stranger('me')
    const nonces = async () =>
      Promise.all([0, 1, 8, 9].map((i) => rpc.getTransactionCount(signer(i).address)))
    const counts = await nonces()
    await stop(api)
    await stop(hh, 'SIGKILL')
    hh = node()
    await start()
    const after = await user('market?refresh=1')
    assert.equal(after.run, config.run)
    assert.equal(after.block, before.block)
    assert.deepEqual(after.events, before.events)
    assert.deepEqual(after.lots, before.lots)
    assert.deepEqual(await nonces(), counts)
    assert(after.clock >= before.clock - 1 && after.clock < before.clock + 60)
    assert.equal(await checkRPC.getBalance(fresh.address), ethers.parseEther('10') - mined.fee - 1n)
    assert.equal((await rpc.getTransactionReceipt(transfer.hash)).blockHash, mined.blockHash)
    assert.equal(await rpc.getTransactionCount(fresh.address), 1)
    assert.deepEqual((await stranger('me')).walletInfo, previousWallet.walletInfo)
    console.log(
      'PASS recovered network, time, event hashes, balances, deadlines and nonces',
      after.block,
    )
  }
  await assert.rejects(
    rpc.send('bidora_advanceLot', [c.target.toLowerCase(), lot, 0, await rpc.getBlockNumber()]),
  )
  const stalePreview = await admin('advance', { lot, preview: true })
  await bid(lot)
  const route = 'backup/' + lot
  const initialBid = await other(route)
  const newOffer = { tag: lot + ':' + c.target, price: '3', salt: ethers.id('new salt') }
  const digest = ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ['uint256', 'address', 'uint256', 'address', 'uint256', 'bytes32'],
      [31337, c.target, lot, signer(9).address, ethers.parseEther(newOffer.price), newOffer.salt],
    ),
  )
  const payload = {
    digest,
    cipher: await seal(newOffer, 'buyer-password'),
    previous: initialBid.digest,
  }
  const revision = await other(route, payload)
  assert.deepEqual(await other(route), initialBid)
  await sendLocal(other, 'updateBid', [lot, initialBid.digest, digest, revision.proof])
  assert.equal((await other(route)).digest, digest)
  assert.equal((await other(route + '?digest=' + initialBid.digest)).cipher, initialBid.cipher)
  await user(route + '?digest=' + initialBid.digest, undefined, 404)
  await other(route, { ...payload, digest: ethers.id('stale') }, 400)
  assert.equal((await c.lot(lot)).bids, 1n)
  console.log('PASS pending and confirmed bid backups, stale updates, signer and history isolation')
  const during = { wallet: signer(11).address, swap: true }
  const activeChallenge = await other('challenge', during)
  await other(
    'link',
    { ...during, signature: await signer(11).signMessage(activeChallenge.nonce) },
    400,
  )
  assert.equal((await other('me')).wallet, signer(9).address.toLowerCase())
  assert.equal(await c.verified(signer(9).address), true)
  await admin('advance', { lot, token: stalePreview.token }, 409)
  await user('advance', { lot }, 403)
  await admin('advance', { lot }, 409)
  await admin('advance', { lot, token: 'stale' }, 409)
  await user('samples', {}, 403)
  const initial = await admin('market?refresh=1')
  await admin('samples', { run: initial.run, block: -1 }, 409)
  assert.deepEqual((await admin('samples', { run: initial.run, block: initial.block })).opened, [])
  await next(lot)
  assert(readFileSync(dir + '/outbox', 'utf8').includes('• Mở giá'))
  assert((await user('market?refresh=1')).clock >= Number((await c.lot(lot)).bidEnd))
  await next(lot)
  await (await bidder.finalize(lot)).wait()
  const r = await user('listings', { parent: request.id, reuse: true, floor: '2' })
  await user('listings', { parent: request.id, reuse: true }, 400)
  const again = await approve(r)
  assert.equal((await c.lot(again)).floor, ethers.parseEther('1'))
  assert.equal(await c.penalties(), ethers.parseEther('0.2'))
  await bid(again)
  await next(again)
  await (await bidder.reveal(again, ethers.parseEther('2'), ethers.ZeroHash)).wait()
  await next(again)
  assert(readFileSync(dir + '/outbox', 'utf8').includes('• Thanh toán giá trúng'))
  await next(again)
  assert.equal((await c.lot(again)).state, 3n)
  assert((await other('me')).buyUntil > 0)
  await other('backup/' + again, { digest: ethers.id('test'), cipher: 'x'.repeat(128) }, 403)
  // Move past the seven-day restriction on this disposable chain.
  await rpc.send('evm_setNextBlockTimestamp', [(await other('me')).buyUntil + 1])
  await rpc.send('evm_mine', [])
  const revised = await user('listings', { ...form, parent: r.id, floor: '1.1' })
  assert.equal((await user('me')).rows.find((x) => x.id === revised.id).status, 'PENDING')
  const final = await approve(revised)
  await bid(final)
  await next(final)
  await restart()
  assert.equal((await admin('market')).lots.find((l) => l.lot === final).advances.length, 1)
  await sendLocal(other, 'reveal', [final, ethers.parseEther('2'), ethers.ZeroHash])
  await next(final)
  const inOrders = async (who) => (await who('inbox')).some((row) => row.lot === final)
  assert.equal(await inOrders(other), false)
  await other(
    'orders/' + final,
    { kind: 'address', note: 'Demo · 0123456789 · 123 demo shipping' },
    403,
  )
  await sendLocal(admin, 'finalize', [final])
  await admin('market?refresh=1')
  for (const who of [admin, user, other]) assert.equal(await inOrders(who), true)
  assert.equal(await inOrders(stranger), false)
  console.log('PASS order visibility for winner, seller and admin only after finalization')
  const { proof } = await other('orders/' + final, {
    kind: 'address',
    note: 'Demo · 0123456789 · 123 demo shipping',
  })
  await sendLocal(other, 'pay', [final, proof], ethers.parseEther('1.8'))
  assert.equal((await user('me')).balance, '0')
  const order = 'orders/' + final
  await stranger(order, undefined, 403)
  await user(order, { kind: 'track', note: 'VN12345' }, 400)
  await user(order, { kind: 'track', note: 'VN12345', returnAddress: '123 Demo Street' })
  await next(final)
  assert.equal((await c.orders(final)).stage, 1n)
  assert((await c.orders(final)).due <= BigInt((await admin('market')).clock))
  assert((await other(order)).records.some((r) => r.note.includes('123 Demo Street')))
  await admin(order, { kind: 'accept', note: 'Đã bàn giao' })
  await admin(order, { kind: 'deliver', note: 'Giao thành công' })
  await other(order, { kind: 'dispute', note: 'Trầy xước', image })
  await admin(order, { kind: 'decide', note: 'Hoàn một phần', amount: '0.5' })
  await other(order, { kind: 'rate', note: 'Đã xử lý', stars: 4 })
  await other(order, { kind: 'rate', note: 'Đã xử lý', stars: 4 }, 400)
  assert.equal((await user('me')).balance, String(ethers.parseEther('1.47')))
  assert.equal(await c.fees(), ethers.parseEther('0.03'))
  assert.equal((await user('me')).reputation, 85)
  assert((await other('me')).buyUntil < (await other('market')).clock)
  console.log(
    'PASS encrypted backup gate, address privacy, shipping, disputes, fee, review and restrictions',
  )
  assert.equal((await user('market')).penalties, String(ethers.parseEther('0.4')))
  await user('listings', { parent: revised.id, reuse: true }, 400)
  console.log('PASS no reveal, relist, changed terms, default, settlement, totals')
  await stop(api)
  await start()
  assert.equal((await user('me')).balance, String(ethers.parseEther('1.47')))
  await restart()
  assert.equal((await user('me')).balance, String(ethers.parseEther('1.47')))
  assert.equal((await user('market')).penalties, String(ethers.parseEther('0.4')))
  await user('password/change', { current: credentials.password })
  const changeCode = otp(credentials.email, 'Đổi mật khẩu')
  await user('password/change', {
    current: credentials.password,
    code: changeCode,
    password: 'password-updated',
  })
  await user('password/reset', { email: credentials.email })
  const code = otp(credentials.email, 'Khôi phục')
  await user('password/reset', { email: credentials.email, code, password: credentials.password })
  await user(
    'password/reset',
    { email: credentials.email, code, password: 'another-password' },
    400,
  )
  await user('login', credentials)
  assert.equal((await user('me')).wallet, owner.toLowerCase())
  console.log('PASS OTP verification, reset, change and replay')
  console.log('PASS independent API restart, settlement and penalties after restart')
  const regen = await admin('market?refresh=1')
  const { opened } = await admin('samples', { run: regen.run, block: regen.block })
  assert.equal(opened.length, 9)
  const afterSamples = await admin('market?refresh=1')
  assert.deepEqual(
    (await admin('samples', { run: regen.run, block: afterSamples.block })).opened,
    [],
  )
  const paid = afterSamples.events.find((e) => e.type === 'Paid' && +e.id === final)
  assert.equal(paid.value, String(ethers.parseEther('1.8')))
  assert.equal(paid.gas, String((await rpc.getTransactionReceipt(paid.hash)).fee))
  assert.equal(afterSamples.lots.find((l) => l.lot === final).resolution, '6')
  assert.equal((await admin('seller/' + final)).completed, 1)
  console.log('PASS time preview, sample regeneration, receipt gas and partial sale')
  const a1 = await approve(await user('listings', form))
  const a2 = await approve(await user('listings', form))
  await bid(a1)
  await bid(a2)
  await admin('orders/' + a1, { kind: 'fake', note: 'Xác minh hàng giả' })
  assert.equal((await c.lot(a1)).state, 4n)
  assert.equal(await c.balance(signer(9).address), ethers.parseEther('0.7'))
  assert((await c.paused(a2)) > 0n)
  await next(a2)
  assert.equal((await c.lot(a2)).state, 4n)
  assert.equal(await c.balance(signer(9).address), ethers.parseEther('0.9'))
  assert.equal((await user('me')).reputation, 25)
  await user('listings', form, 400)
  console.log(
    'PASS counterfeit review, automatic pause, 48h cancellation, refund once and seller lock',
  )
  const change = { wallet: signer(11).address, swap: true }
  const req = await other('challenge', change)
  const signed = { ...change, signature: await signer(11).signMessage(req.nonce) }
  await other('link', signed)
  await other('link', signed, 400)
  assert.equal((await other('me')).wallet, change.wallet.toLowerCase())
  assert.equal((await other('me')).ready, true)
  assert.equal((await other('me')).kyc, 'OK')
  assert((await other('inbox')).some((item) => item.lot === final))
  assert.equal((await other(order)).rating.stars, 4)
  assert.equal((await other('me')).balance, '0')
  assert.equal(await c.balance(signer(9).address), ethers.parseEther('0.9'))
  assert.equal(await c.verified(signer(9).address), false)
  console.log('PASS instant switch without KYC, old balance retained, replay rejected')
  const swap = await stranger('local/link', { swap: true })
  assert(swap.swap)
  assert.equal((await stranger('me')).wallet, swap.wallet)
  assert.equal((await stranger('me')).kyc, 'OK')
  assert((await stranger('me')).demoWallet)
  assert.equal(await rpc.getBalance(swap.wallet), ethers.parseEther('10'))
  const current = await stranger('me')
  assert.equal(current.walletChanges.length, 1)
  assert.equal(current.oldWallets[0].address, fresh.address.toLowerCase())
  assert.equal(current.oldWallets[0].localAvailable, false)
  assert.equal(current.oldWallets[0].wei, String(await rpc.getBalance(fresh.address)))
  assert.equal(current.oldWallets[0].balance, '0')
  assert.equal((await other('me')).oldWallets[0].balance, String(ethers.parseEther('0.9')))
  const former = signer(9).address.toLowerCase()
  const previousEth = await rpc.getBalance(former)
  const withdrawal = await sendLocal(other, 'withdraw', [], 0n, {
    from: former,
    nonce: await rpc.getTransactionCount(former),
  })
  const withdrawalFee = (await rpc.getTransactionReceipt(withdrawal.hash)).fee
  assert.equal(await rpc.getBalance(former), previousEth + ethers.parseEther('0.9') - withdrawalFee)
  assert.equal((await other('me')).oldWallets[0].balance, '0')
  await stranger('local/link', { swap: true, address: former }, 403)
  await other('local/link', { swap: true, address: former })
  assert.equal((await other('me')).wallet, former)
  assert.equal(await c.verified(change.wallet), false)
  console.log('PASS former wallet withdrawal, exact address restoration and ownership checks')
  await user('wallet?address=' + fresh.address, undefined, 403)
  const returnTo = { wallet: fresh.address, swap: true }
  const forbidden = await other('challenge', returnTo)
  await other('link', { ...returnTo, signature: await fresh.signMessage(forbidden.nonce) }, 400)
  const reuse = async () => {
    const { nonce } = await stranger('challenge', returnTo)
    await stranger('link', { ...returnTo, signature: await fresh.signMessage(nonce) })
  }
  await reuse()
  const restored = await stranger('me')
  assert.equal(restored.wallet, fresh.address.toLowerCase())
  assert.equal(restored.oldWallets.length, 1)
  assert.equal(restored.oldWallets[0].address, swap.wallet)
  assert.equal(restored.oldWallets[0].localAvailable, true)
  assert.equal(await c.verified(swap.wallet), false)
  assert.equal(await c.verified(fresh.address), true)
  await stranger('local/link', { swap: true })
  assert.equal((await stranger('me')).ready, true)
  assert.equal((await admin('me')).people.filter((p) => p.kyc === 'PENDING').length, 0)
  assert.equal((await stranger('me')).wallet, swap.wallet)
  assert.equal((await stranger('me')).walletChanges.length, 3)
  console.log(
    'PASS wallet history, balance isolation, direct switches, MetaMask and Hardhat reactivation',
  )
  await sendLocal(user, 'withdraw', [])
  assert.equal((await user('me')).balance, '0')
  await sendLocal(user, 'withdraw', [], 0n, { from: config.treasury }, 403)
  const treasuryNonce = await rpc.getTransactionCount(config.treasury)
  const treasuryTx = await admin('local/send', {
    from: config.treasury,
    to: c.target,
    run: config.run,
    nonce: treasuryNonce,
    value: '0',
    data: c.interface.encodeFunctionData('withdraw', []),
  })
  assert.equal(
    (await rpc.getTransactionReceipt(treasuryTx.hash)).from.toLowerCase(),
    config.treasury,
  )
  assert.equal(await c.balance(config.treasury), 0n)
  console.log('PASS wallet rotation without renewed KYC, seller and treasury withdrawal')
  await restart()
  const bytes = 10 * 1024 * 1024
  const upload = (size) =>
    'data:image/jpeg;base64,' + Buffer.concat([picture], size).toString('base64')
  const tooLarge = await stranger('listings', { ...form, image: upload(bytes + 1) }, 400)
  assert.match(tooLarge.error, /10 MB/)
  await stranger('listings', { ...form, image: upload(bytes + 1024 * 100) }, 413)
  const big = await stranger('listings', { ...form, image: upload(bytes) })
  const path = 'listing-image/' + big.id
  assert.equal((await fetch(url + path)).status, 401)
  await user(path, undefined, 404)
  assert.equal((await admin('me')).rows.find((r) => r.id === big.id).image, '/api/' + path)
  await admin('review', { id: big.id, reason: 'Kiểm tra sửa hồ sơ' })
  const edited = await stranger('listings', { ...form, image: '/api/' + path, parent: big.id })
  await approve(edited)
  const published = await fetch(url + 'image/' + edited.id)
  assert.equal(published.status, 200)
  assert.deepEqual(Buffer.from(await published.arrayBuffer()), Buffer.concat([picture], bytes))
  console.log(
    'PASS product image 10 MiB: upload, private preview, edit, approval, download and oversize rejection',
  )
}
try {
  await main()
} finally {
  if (api) api.kill()
  hh.kill()
}
