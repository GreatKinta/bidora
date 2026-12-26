// Disposable service: independent SQLite, network and ports inside compose run.
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { ethers } from 'ethers'
const dir = mkdtempSync(join(tmpdir(), 'bidora-check-'))
const env = {
  ...process.env,
  DATA_DIR: dir,
  DATABASE_URL: 'file:' + dir + '/test.db',
  RPC: 'http://127.0.0.1:8545',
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
  spawn('node_modules/.bin/hardhat', ['node', '--hostname', '0.0.0.0'], { env, stdio: 'ignore' })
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
  await waitFor(async () => !!(await fetch(env.RPC)))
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
    return JSON.parse(text)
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
  await user('logout', {})
  await user('login', { ...credentials, password: 'invalid-password' }, 400)
  await user('login', credentials)
  await link(user, 8)
  await other('register', { ...credentials, email: 'other@example.org' })
  await link(other, 8, 400)
  await link(other, 9)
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
  const guest = (await stranger('me')).id
  await admin('block', { id: guest, blocked: true })
  await stranger('me', undefined, 401)
  await admin('block', { id: guest, blocked: false })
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
  const c = new ethers.Contract(config.address, config.abi, await rpc.getSigner(0))
  async function approve(r) {
    const row = (await admin('me')).rows.find((x) => x.id === r.id)
    const tx = await c.create(...row.args)
    await tx.wait()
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
    await (await bidder.commit(n, hash, { value: ethers.parseEther('0.2') })).wait()
  }
  const next = async (n) => admin('advance', { lot: n })
  await bid(lot)
  await user('advance', { lot }, 403)
  await next(lot)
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
  await next(again)
  await (await bidder.finalize(again)).wait()
  const revised = await user('listings', { ...form, parent: r.id, floor: '1.1' })
  assert.equal((await user('me')).rows.find((x) => x.id === revised.id).status, 'PENDING')
  const final = await approve(revised)
  await bid(final)
  await next(final)
  await (await bidder.reveal(final, ethers.parseEther('2'), ethers.ZeroHash)).wait()
  await next(final)
  await (await bidder.pay(final, { value: ethers.parseEther('1.8') })).wait()
  assert.equal((await user('me')).balance, String(ethers.parseEther('2')))
  assert.equal((await user('market')).penalties, String(ethers.parseEther('0.4')))
  await user('listings', { parent: revised.id, reuse: true }, 400)
  console.log('PASS no reveal, relist, changed terms, default, settlement, totals')
  const stop = (child) =>
    new Promise((resolve) => {
      child.once('exit', resolve)
      child.kill()
    })
  await stop(api)
  await start()
  assert.equal((await user('me')).balance, String(ethers.parseEther('2')))
  await stop(api)
  await stop(hh)
  hh = node()
  await start()
  assert.notEqual((await admin('config')).run, config.run)
  const after = await user('me')
  assert.equal(after.ready, true)
  assert(after.rows.some((r) => r.status === 'ARCHIVED'))
  assert.equal(after.balance, '0')
  console.log('PASS app restart, separate blockchain reset, archive and wallet synchronization')
}
try {
  await main()
} finally {
  if (api) api.kill()
  hh.kill()
}
