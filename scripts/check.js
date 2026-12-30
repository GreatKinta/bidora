// Disposable service: independent SQLite, network and ports inside compose run.
import { createHmac, randomBytes } from 'node:crypto'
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
    'scripts/webhook-clock.test.js',
    'scripts/policy.test.js',
    'scripts/backup.test.js',
    'scripts/orders.test.js',
  ],
  {
    stdio: 'inherit',
  },
)
const dir = mkdtempSync(join(tmpdir(), 'bidora-check-'))
const env = {
  ...process.env,
  SEPAY_ENABLED: 'false',
  SEPAY_SECRET: '',
  SEPAY_ACCOUNT: '',
  SEPAY_HOLDER: '',
  SEPAY_BANK: '',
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
  const httpsLogin = await fetch(url + 'login', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-proto': 'https',
      origin: 'https://127.0.0.1:3080',
    },
    body: JSON.stringify(root),
  })
  assert.equal(httpsLogin.status, 200)
  assert.match(httpsLogin.headers.get('set-cookie') || '', /;\s*Secure\b/i)
  const wrongScheme = await fetch(url + 'login', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-proto': 'https',
      origin: 'http://127.0.0.1:3080',
    },
    body: JSON.stringify(root),
  })
  assert.equal(wrongScheme.status, 403)
  const crossOrigin = await fetch(url + 'login', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-proto': 'https',
      origin: 'https://evil.example',
    },
    body: JSON.stringify(root),
  })
  assert.equal(crossOrigin.status, 403)
  const httpsLogout = await fetch(url + 'logout', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-proto': 'https',
      origin: 'https://127.0.0.1:3080',
    },
    body: '{}',
  })
  assert.equal(httpsLogout.status, 200)
  assert.match(httpsLogout.headers.get('set-cookie') || '', /;\s*Secure\b/i)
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
  await other('register', { ...credentials, email: 'other@example.org' })
  await user('listings', {}, 400)
  await kyc(user, '000000000008')
  await kyc(other, '000000000009')
  await other('identity/' + (await user('me')).id, undefined, 403)
  const stranger = session()
  await stranger('register', { ...credentials, email: 'guest@example.org' })
  const fresh = signer(20 + (await stranger('me')).id)
  const buyer = signer(20 + (await other('me')).id)
  await stranger('challenge', {}, 404)
  await stranger('local/link', {}, 404)
  const checkRPC = new ethers.JsonRpcProvider(env.RPC, 31337, { cacheTimeout: -1 })
  assert.equal(await checkRPC.getBalance(fresh.address), ethers.parseEther('10'))
  const info = await stranger('wallet?address=' + fresh.address)
  assert.equal(info.vnd, '0')
  assert.equal(info.nonce, 0)
  assert.equal(info.latest, 0)
  assert.equal(info.hash, (await checkRPC.getBlock(info.block)).hash)
  assert.equal((await stranger('me')).walletInfo.vnd, info.vnd)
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
  console.log('PASS automatic accounts, registration, sessions and roles')
  const form = {
    title: 'Máy ảnh kiểm thử',
    category: 'Máy ảnh',
    image: '/lots/1.jpg',
    description: 'Ảnh chụp minh họa',
    floor: '10000000',
    deposit: '2000000',
    minutes: [10, 10, 10],
  }
  await user('listings', { ...form, deposit: '20000000' }, 400)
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
  const transfer = await fresh.connect(rpc).sendTransaction({ to: buyer.address, value: 1n })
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
  await local('email', { code: otp(demoEmail) })
  const linked = await local('me')
  assert.equal((await local('me')).wallet, linked.wallet)
  assert.equal(await rpc.getBalance(linked.wallet), ethers.parseEther('10'))
  const pin = '234567'
  for (const actor of [admin, other, user]) {
    await actor('pin', { pin, password: actor === admin ? root.password : credentials.password })
    assert.equal((await actor('me')).bank.hasPin, true)
    assert.equal((await actor('me')).pinHash, undefined)
  }
  await other('pin', { pin, password: credentials.password }, 409)
  const base = { pin, run: config.run }
  if (process.argv.includes('--sepay')) {
    api.kill()
    await new Promise((resolve) => api.once('exit', resolve))
    Object.assign(env, {
      SEPAY_ENABLED: 'true',
      SEPAY_SECRET: randomBytes(32).toString('hex'),
      SEPAY_ACCOUNT: '0000123456',
      SEPAY_BANK: 'MBBank',
      SEPAY_HOLDER: 'TEST ONLY',
    })
    await start()
    const url = 'http://127.0.0.1:3081'
    assert.equal((await fetch(url + '/api/me')).status, 404)
    const mode = { ...base, mode: 'sepay', amount: '10000', cashOut: false, nonce: 0 }
    await other('bank', { ...mode, mode: undefined }, 400)
    await other('bank', { ...mode, cashOut: true }, 400)
    await other('bank', { ...mode, amount: '1000000' }, 400)
    await other('bank', mode)
    const sepayState = await other('sepay')
    assert(typeof sepayState.serverNow === 'number')
    const [o] = sepayState.orders
    assert.equal(o.waiting, true)
    assert(o.remainingMs > 60000)
    assert.equal(o.credit, 10000000)
    assert.equal((await user('sepay')).orders.length, 0)
    assert.equal((await other('me')).walletInfo.vnd, '0')
    await user('sepay/cancel', { code: o.code }, 400)
    await admin('bank/review', { ...base, number: o.number, approved: true }, 403)
    async function hook(id, patch = {}, age = 0, key = env.SEPAY_SECRET) {
      const { webhookNow } = await import('../backend/webhook-clock.js')
      const stamp = String(Math.floor((await webhookNow()) / 1000) - age)
      const body = JSON.stringify(
        {
          id,
          gateway: 'MBBank',
          accountNumber: env.SEPAY_ACCOUNT,
          content: 'Nap ' + o.code + ' thanh toan',
          code: null,
          transferType: 'in',
          transferAmount: 10000,
          ...patch,
        },
        null,
        2,
      )
      const signature =
        'sha256=' +
        createHmac('sha256', key)
          .update(stamp + '.' + body)
          .digest('hex')
      const r = await fetch(url + '/webhooks/sepay', {
        method: 'POST',
        body,
        headers: {
          'Content-Type': 'application/json',
          'X-SePay-Timestamp': stamp,
          'X-SePay-Signature': signature,
        },
      })
      if (r.ok) assert.deepEqual(await r.json(), { success: true })
      return r.status
    }
    assert.equal(await hook(1, {}, 0, 'invalid'), 401)
    assert.equal(await hook(2, {}, 600), 401)
    await hook(3, { transferType: 'out' })
    await hook(4, { accountNumber: '00000000' })
    await hook(5, { transferAmount: 9999 })
    await hook(6, { content: 'wrong' })
    assert.equal((await other('sepay')).orders[0].state, 'WAITING')
    assert.equal((await admin('sepay')).issues.length, 2)
    assert.equal(await hook(7), 200)
    await waitFor(async () => (await other('sepay')).orders[0].state === 'CREDITED')
    await hook(7)
    await hook(8)
    assert.equal((await other('me')).walletInfo.vnd, '10000000')
    assert.equal((await admin('sepay')).issues.length, 3)
    await other('bank', { ...mode, nonce: 1 })
    const [nextOrder] = (await other('sepay')).orders
    const { DatabaseSync } = await import('node:sqlite')
    const sql = new DatabaseSync(dir + '/test.db')
    sql.prepare('UPDATE SepayOrder SET expires = 0 WHERE code = ?').run(nextOrder.code)
    sql.close()
    await hook(9, { content: nextOrder.code })
    await waitFor(async () => (await other('sepay')).orders[0].state === 'EXPIRED')
    assert.equal((await other('me')).bank.available, '90000000')
    assert.equal((await other('me')).walletInfo.vnd, '10000000')
    await other('bank', { ...mode, nonce: 2 })
    const [cancelOrder] = (await other('sepay')).orders
    assert.equal(cancelOrder.waiting, true)
    assert.equal((await other('me')).bank.pending, cancelOrder.number)
    await other('sepay/cancel', { code: cancelOrder.code })
    assert.equal((await other('sepay')).orders[0].state, 'EXPIRED')
    assert.equal((await other('me')).bank.pending, 0)
    assert.equal((await other('me')).bank.available, '90000000')
    const payoutBase = {
      ...mode,
      cashOut: true,
      bank: 'Vietcombank',
      account: '0123456789',
      holder: 'nguyen van b',
    }
    await other('bank', { ...payoutBase, amount: '999', nonce: 3 }, 400)
    await other('bank', { ...payoutBase, amount: '15000', nonce: 3 }, 400)
    await other('bank', { ...payoutBase, amount: '1000', nonce: 3 })
    const afterReq1 = await other('sepay')
    assert.equal(afterReq1.reserve, 9000)
    const [out1] = afterReq1.orders
    assert.equal(out1.cashOut, true)
    assert.match(out1.code, /^OUT[A-F0-9]{16}$/)
    assert.equal(out1.holder, 'NGUYEN VAN B')
    assert.equal((await other('me')).walletInfo.vnd, '9000000')
    await hook(10, { transferType: 'out', transferAmount: 50000, content: 'mua ca phe' })
    assert.equal((await admin('sepay')).issues.length, 4)
    assert.equal(
      await hook(11, { transferType: 'out', transferAmount: 1000, content: 'Chi tra ' + out1.code }),
      200,
    )
    await waitFor(async () => (await other('sepay')).orders[0].state === 'CREDITED')
    assert.equal((await other('me')).bank.pending, 0)
    assert.equal((await other('me')).bank.available, '91000000')
    await other('bank', { ...payoutBase, amount: '9000', nonce: 4 })
    const [out2] = (await other('sepay')).orders
    assert.equal((await other('me')).walletInfo.vnd, '0')
    assert.equal((await other('sepay')).reserve, 0)
    await other('sepay/payout', { ...base, code: out2.code, approved: true }, 403)
    await admin('sepay/payout', { ...base, code: out2.code, approved: false })
    assert.equal((await other('sepay')).orders[0].state, 'EXPIRED')
    assert.equal((await other('me')).walletInfo.vnd, '9000000')
    assert.equal((await other('sepay')).reserve, 9000)
    await other('bank', { ...payoutBase, amount: '9000', nonce: 5 })
    const [out3] = (await other('sepay')).orders
    await admin('sepay/payout', { ...base, code: out3.code, approved: true })
    assert.equal((await other('sepay')).orders[0].state, 'CREDITED')
    await hook(12, { transferType: 'out', transferAmount: 9000, content: out3.code })
    assert.equal((await other('sepay')).orders[0].payment, '12')
    assert.equal((await admin('sepay')).issues.length, 4)
    console.log(
      'PASS SePay HMAC, deposit, payout VietQR, reserve cap, out-webhook, admin review and 1000x conversion',
    )
    return
  }
  const deposit = { ...base, amount: '50000000', cashOut: false, nonce: 0 }
  await other('bank', { ...deposit, pin: '111111' }, 403)
  await other('bank', { ...deposit, amount: '1.2' }, 400)
  await other('bank', { ...deposit, amount: '100000001' }, 400)
  await other('bank', deposit)
  await other('bank', deposit, 400)
  const review = { ...base, number: 1, approved: true }
  await other('bank/review', review, 403)
  assert.equal((await other('me')).walletInfo.vnd, '0')
  assert.equal((await user('bank')).length, 0)
  await admin('bank/review', review)
  await admin('bank/review', review, 400)
  assert.equal((await other('me')).walletInfo.vnd, '50000000')
  for (const approved of [false, true]) {
    const { walletInfo } = await other('me')
    await other('bank', { ...deposit, amount: '1000000', cashOut: true, nonce: walletInfo.nonce })
    assert.equal((await other('me')).walletInfo.vnd, '49000000')
    await admin('bank/review', { ...review, number: (await other('me')).bank.pending, approved })
  }
  assert.equal((await other('me')).bank.available, '51000000')
  console.log('PASS VND PIN, reservation, approval, duplicate protection, rejection and cash out')
  const retry = { ...deposit, nonce: (await other('me')).walletInfo.nonce, amount: '12345' }
  await other('bank', retry)
  await admin('bank/review', {
    ...review,
    number: (await other('me')).bank.pending,
    approved: false,
  })
  assert.equal((await other('me')).bank.available, '51000000')
  await stranger('pin', { pin, password: credentials.password })
  for (let attempt = 0; attempt < 5; attempt++)
    await stranger('bank', { ...deposit, pin: '999999' }, 403)
  await stranger('bank', deposit, 429)
  const ledger = new ethers.Contract(
    config.bank,
    JSON.parse(readFileSync('.local/bank.json')).abi,
    await rpc.getSigner(0),
  )
  await assert.rejects(ledger.credit(buyer.address, 1))
  await assert.rejects(ledger.collect(buyer.address, 1))
  await assert.rejects(ledger.connect(buyer.connect(rpc)).review(1, true))
  const sendLocal = async (actor, method, args, value = 0n, patch = {}, expected = 200) => {
    const from = (await actor('me')).wallet
    const body = {
      pin,
      from,
      to: c.target,
      run: config.run,
      nonce: await rpc.getTransactionCount(from, 'pending'),
      vnd: String(value),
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
  await sendLocal(stranger, 'withdraw', [], 0n, {}, 429)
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
  const owner = ethers.getAddress((await user('me')).wallet)
  assert.equal((await c.lot(lot)).seller, owner)
  await user('listings', { parent: request.id, reuse: true }, 400)
  console.log('PASS validation, reject/edit, access checks, on-chain receipt, idempotent approval')
  const bidder = c.connect(buyer.connect(rpc))
  const bid = async (n) => {
    const hash = ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(
        ['uint256', 'address', 'uint256', 'address', 'uint256', 'bytes32'],
        [31337, c.target, n, buyer.address, 20000000n, ethers.ZeroHash],
      ),
    )
    const info = { tag: n + ':' + c.target, price: '20000000', salt: ethers.ZeroHash }
    const password = 'buyer-password'
    const cipher = await seal(info, password)
    const { proof } = await other('backup/' + n, { digest: hash, cipher })
    if (n === lot) {
      await sendLocal(other, 'commit', [n, hash, proof], 1n, {}, 400)
      await assert.rejects(bidder.commit(n, hash, proof, { value: 2000000n }))
      assert.equal(await ledger.available(buyer.address), 49000000n)
    }
    await sendLocal(other, 'commit', [n, hash, proof], 2000000n)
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
  const newOffer = { tag: lot + ':' + c.target, price: '30000000', salt: ethers.id('new salt') }
  const digest = ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ['uint256', 'address', 'uint256', 'address', 'uint256', 'bytes32'],
      [31337, c.target, lot, buyer.address, BigInt(newOffer.price), newOffer.salt],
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
  assert.equal((await other('me')).walletInfo.vnd, '47000000')
  assert.equal((await other('me')).wallet, buyer.address.toLowerCase())
  assert.equal(await c.verified(buyer.address), true)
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
  const r = await user('listings', { parent: request.id, reuse: true, floor: '20000000' })
  await user('listings', { parent: request.id, reuse: true }, 400)
  const again = await approve(r)
  assert.equal((await c.lot(again)).floor, 10000000n)
  assert.equal(await c.penalties(), 2000000n)
  await bid(again)
  await next(again)
  await (await bidder.reveal(again, 20000000n, ethers.ZeroHash)).wait()
  await next(again)
  assert(readFileSync(dir + '/outbox', 'utf8').includes('• Thanh toán giá trúng'))
  await next(again)
  assert.equal((await c.lot(again)).state, 3n)
  assert((await other('me')).buyUntil > 0)
  await other('backup/' + again, { digest: ethers.id('test'), cipher: 'x'.repeat(128) }, 403)
  // Move past the seven-day restriction on this disposable chain.
  await rpc.send('evm_setNextBlockTimestamp', [(await other('me')).buyUntil + 1])
  await rpc.send('evm_mine', [])
  const revised = await user('listings', { ...form, parent: r.id, floor: '11000000' })
  assert.equal((await user('me')).rows.find((x) => x.id === revised.id).status, 'PENDING')
  const final = await approve(revised)
  await bid(final)
  await next(final)
  await restart()
  assert.equal((await admin('market')).lots.find((l) => l.lot === final).advances.length, 1)
  await sendLocal(other, 'reveal', [final, 10000000n, ethers.ZeroHash], 0n, {}, 400)
  await sendLocal(other, 'reveal', [final, 20000000n, ethers.ZeroHash])
  await next(final)
  const inOrders = async (who) => (await who('inbox')).some((row) => row.lot === final)
  assert.equal(await inOrders(other), false)
  await other(
    'orders/' + final,
    { kind: 'address', note: 'Demo · 0123456789 · 123 demo shipping' },
    403,
  )
  await sendLocal(other, 'finalize', [final], 0n, {}, 403)
  await sendLocal(user, 'finalize', [final], 0n, {}, 403)
  await sendLocal(admin, 'finalize', [final])
  await admin('market?refresh=1')
  for (const who of [admin, user, other]) assert.equal(await inOrders(who), true)
  assert.equal(await inOrders(stranger), false)
  console.log('PASS order visibility for winner, seller and admin only after finalization')
  const { proof } = await other('orders/' + final, {
    kind: 'address',
    note: 'Demo · 0123456789 · 123 demo shipping',
  })
  await sendLocal(other, 'pay', [final, proof], 18000000n)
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
  await admin(order, { kind: 'decide', note: 'Hoàn một phần', amount: '5000000' })
  await other(order, { kind: 'rate', note: 'Đã xử lý', stars: 4 })
  await other(order, { kind: 'rate', note: 'Đã xử lý', stars: 4 }, 400)
  assert.equal((await user('me')).balance, String(14700000n))
  assert.equal(await c.fees(), 300000n)
  assert.equal((await user('me')).reputation, 85)
  assert((await other('me')).buyUntil < (await other('market')).clock)
  console.log(
    'PASS encrypted backup gate, address privacy, shipping, disputes, fee, review and restrictions',
  )
  assert.equal((await user('market')).penalties, String(4000000n))
  await user('listings', { parent: revised.id, reuse: true }, 400)
  console.log('PASS no reveal, relist, changed terms, default, settlement, totals')
  await stop(api)
  await start()
  assert.equal((await user('me')).balance, String(14700000n))
  await restart()
  assert.equal((await user('me')).balance, String(14700000n))
  assert.equal((await user('market')).penalties, String(4000000n))
  await user('password/change', { current: credentials.password })
  const changeCode = otp(credentials.email, 'Đổi mật khẩu')
  await session()('mailbox', undefined, 401)
  const userBox = await user('mailbox')
  assert.equal(userBox.email, credentials.email)
  assert(userBox.messages.some((m) => m.text.includes(changeCode)))
  const otherBox = await other('mailbox')
  assert.equal(otherBox.email, 'other@example.org')
  assert(!otherBox.messages.some((m) => m.text.includes(changeCode)))
  await user('password/change', {
    current: credentials.password,
    code: changeCode,
    password: 'password-updated',
  })
  await user('password/reset', { email: credentials.email })
  const code = otp(credentials.email, 'Khôi phục')
  const resetBox = await session()('mailbox/reset', { email: credentials.email })
  assert(resetBox.messages.length > 0)
  assert(resetBox.messages.every((m) => m.subject.startsWith('Khôi phục mật khẩu')))
  assert(resetBox.messages[0].text.includes(code))
  await session()('password/reset', { email: root.email })
  const adminResetBox = await session()('mailbox/reset', { email: root.email })
  assert.equal(adminResetBox.messages.length, 0)
  assert.equal(adminResetBox.restricted, true)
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
  assert.equal((await rpc.getTransaction(paid.hash)).value, 0n)
  assert.equal(paid.value, String(18000000n))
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
  assert.equal(await c.balance(buyer.address), 7000000n)
  assert((await c.paused(a2)) > 0n)
  await next(a2)
  assert.equal((await c.lot(a2)).state, 4n)
  assert.equal(await c.balance(buyer.address), 9000000n)
  assert.equal((await user('me')).reputation, 25)
  await user('listings', form, 400)
  console.log(
    'PASS counterfeit review, automatic pause, 48h cancellation, refund once and seller lock',
  )
  await sendLocal(other, 'withdraw', [])
  assert.equal((await other('me')).balance, '0')
  await sendLocal(user, 'withdraw', [])
  assert.equal((await user('me')).balance, '0')
  assert.equal(await ledger.available(owner), 14700000n)
  await sendLocal(user, 'withdraw', [], 0n, { from: config.treasury }, 403)
  const treasuryNonce = await rpc.getTransactionCount(config.treasury)
  const treasuryTx = await admin('local/send', {
    pin,
    from: config.treasury,
    to: c.target,
    run: config.run,
    nonce: treasuryNonce,
    vnd: '0',
    data: c.interface.encodeFunctionData('withdraw', []),
  })
  assert.equal(
    (await rpc.getTransactionReceipt(treasuryTx.hash)).from.toLowerCase(),
    config.treasury,
  )
  assert.equal(await c.balance(config.treasury), 0n)
  console.log('PASS seller and treasury withdrawal')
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
