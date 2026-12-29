const { ethers, network } = require('hardhat')
const assert = require('node:assert/strict')
const artifact = require('../../.local/contract.json')
describe('Bidora', () => {
  let auction, admin, reg, fund, seller, a, b, c, x, l
  const hash = ethers.id
  const salt = hash('testing')
  const price = ethers.parseEther
  const dep = price('0.2')
  const args = (key = 'request') => [
    hash('product'),
    hash(key),
    seller.address,
    price('1'),
    dep,
    [600, 600, 600],
    hash('terms'),
  ]
  const digest = (u, v, n = 1) =>
    ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(
        ['uint256', 'address', 'uint256', 'address', 'uint256', 'bytes32'],
        [31337, auction.target, n, u.address, price(v), salt],
      ),
    )
  const proof = async (u, n, d = ethers.ZeroHash) =>
    reg.signMessage(
      ethers.getBytes(
        ethers.keccak256(
          ethers.AbiCoder.defaultAbiCoder().encode(
            ['uint256', 'address', 'uint256', 'address', 'bytes32'],
            [31337, auction.target, n, u.address, d],
          ),
        ),
      ),
    )
  const bid = async (u, v, n = 1) =>
    auction
      .connect(u)
      .commit(n, digest(u, v, n), await proof(u, n, digest(u, v, n)), { value: dep })
  async function pay(who, val) {
    return auction.connect(who).pay(1, await proof(who, 1), { value: price(val) })
  }
  const open = (u, v, n = 1) => auction.connect(u).reveal(n, price(v), salt)
  const at = async (t) => {
    await network.provider.send('evm_setNextBlockTimestamp', [Number(t)])
  }
  const bad = async (f, msg) => assert.rejects(f, new RegExp(msg))
  beforeEach(async () => {
    ;[admin, reg, fund, seller, a, b, c, x] = await ethers.getSigners()
    auction = await new ethers.ContractFactory(artifact.abi, artifact.bytecode, admin).deploy(
      admin.address,
      reg.address,
      fund.address,
    )
    for (const u of [seller, a, b, c]) await auction.connect(reg).register(u.address)
    await auction.create(...args())
    l = await auction.lot(1)
  })
  it('rejects unlinked wallets, unauthorized operators and duplicate lots', async () => {
    await bad(bid(x, '2'), 'ineligible')
    await bad(bid(seller, '2'), 'ineligible')
    await bad(auction.connect(x).register(x.address), 'registrar only')
    await bad(auction.connect(a).create(...args('other')), 'admin only')
    await bad(auction.create(...args('other')), 'not relistable')
    await bad(auction.create(...args()), 'duplicate')
    await auction.connect(reg).register(x.address)
    await bid(x, '2')
    await bad(bid(x, '3'), 'duplicate')
  })
  it('guards deadlines, wrong deposit, edited price, copied commitment and repeated reveal', async () => {
    await bad(auction.connect(a).commit(1, digest(a, '2'), '0x', { value: 1 }), 'time or deposit')
    await bid(a, '2')
    await auction
      .connect(b)
      .commit(1, digest(a, '2'), await proof(b, 1, digest(a, '2')), { value: dep })
    await bad(open(a, '2'), 'reveal time')
    await at(l.bidEnd)
    await bad(bid(c, '2'), 'time or deposit')
    await bad(open(a, '3'), 'mismatch')
    await bad(open(b, '2'), 'mismatch')
    await open(a, '2')
    await bad(open(a, '2'), 'offer')
    await at(l.revealEnd)
    await bad(open(b, '2'), 'reveal time')
  })
  it('settles with exact conservation, prevents double refunds and unauthorized withdrawals', async () => {
    for (const [u, v] of [
      [a, '1.2'],
      [b, '1.5'],
      [c, '1.8'],
    ])
      await bid(u, v)
    await at(l.bidEnd)
    for (const [u, v] of [
      [a, '1.2'],
      [b, '1.5'],
      [c, '1.8'],
    ])
      await open(u, v)
    await at(l.revealEnd)
    await bad(pay(b, '1.6'), 'not payable')
    await bad(pay(c, '1.5'), 'amount')
    await pay(c, '1.6')
    await bad(auction.connect(c).refund(1), 'no refund')
    await bad(auction.withdraw(), 'empty')
    assert.equal(await auction.balance(seller.address), 0n)
    await auction.connect(reg).shipping(1, 1, 0, salt)
    await auction.connect(reg).shipping(1, 2, 0, salt)
    await auction.connect(reg).shipping(1, 3, 0, salt)
    await auction.connect(c).receiveGoods(1)
    assert.equal(await auction.balance(seller.address), price('1.764'))
    await auction.connect(fund).withdraw()
    for (const u of [a, b]) {
      await auction.connect(u).refund(1)
      await bad(auction.connect(u).refund(1), 'no refund')
      assert.equal(await auction.balance(u.address), dep)
      await auction.connect(u).withdraw()
      await bad(auction.connect(u).withdraw(), 'empty')
    }
    await auction.connect(seller).withdraw()
    assert.equal(await ethers.provider.getBalance(auction.target), 0n)
    await bad(auction.create(...args('again')), 'not relistable')
  })
  it('two forfeitures, relist and independent late refund', async () => {
    await bid(a, '3')
    await bid(b, '2')
    await bid(c, '1.5')
    await at(l.bidEnd)
    await open(b, '2')
    await open(c, '1.5')
    await at(l.payEnd)
    await bad(pay(b, '1.8'), 'not payable')
    await auction.connect(x).finalize(1)
    await bad(auction.finalize(1), 'nothing due')
    assert.equal(await auction.balance(fund.address), 2n * dep)
    assert.equal(await auction.balance(seller.address), 0n)
    await bad(auction.connect(a).refund(1), 'no refund')
    await auction.create(...args('second'))
    await auction.connect(c).refund(1)
    assert.equal(await auction.balance(c.address), dep)
    await auction
      .connect(c)
      .commit(2, digest(c, '1.5', 1), await proof(c, 2, digest(c, '1.5', 1)), { value: dep })
    await at((await auction.lot(2)).bidEnd)
    await bad(open(c, '1.5', 2), 'mismatch')
  })
  it('resolves ties by earliest commit, penalizes the winner only once', async () => {
    await bid(a, '2')
    await bid(b, '2')
    await at(l.bidEnd)
    await open(b, '2')
    await open(a, '2')
    await at(l.revealEnd)
    await auction.finalize(1)
    assert.equal((await auction.lot(1)).winner, a.address)
    await at(l.payEnd)
    await auction.finalize(1)
    assert.equal(await auction.penalties(), dep)
  })
  it('no valid reveals or no bids', async () => {
    await bid(a, '0.5')
    await at(l.bidEnd)
    await bad(open(a, '0.5'), 'offer')
    await at(l.revealEnd)
    await auction.finalize(1)
    assert.equal(await auction.penalties(), dep)
    await auction.create(...args('next'))
    await at((await auction.lot(2)).revealEnd)
    await auction.finalize(2)
    assert.equal((await auction.lot(2)).state, 3n)
  })
})
