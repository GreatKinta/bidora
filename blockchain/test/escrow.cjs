const { ethers, network } = require('hardhat')
const assert = require('node:assert/strict')
const artifact = require('../../.local/contract.json')
describe('Bidora V2 – custody, moderation and delivery', () => {
  const eth = ethers.parseEther,
    note = ethers.id('record'),
    value = eth('0.2')
  let c, admin, reg, seller, buyer, loser, fund, l, hash
  const signature = async (w, d = ethers.ZeroHash) =>
    reg.signMessage(
      ethers.getBytes(
        ethers.keccak256(
          ethers.AbiCoder.defaultAbiCoder().encode(
            ['uint256', 'address', 'uint256', 'address', 'bytes32'],
            [31337, c.target, 1, w.address, d],
          ),
        ),
      ),
    )
  const at = (t) => network.provider.send('evm_setNextBlockTimestamp', [Number(t)])
  const ship = (a, x = 0) => c.connect(reg).shipping(1, a, x, note)
  const mod = (a) => c.connect(reg).moderate(1, a, note)
  const commit = async (w, d) => c.connect(w).commit(1, d, await signature(w, d), { value })
  it('replaces a sealed bid without another deposit and ranks by final commitment', async () => {
    const seal = (w, price) =>
      ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ['uint256', 'address', 'uint256', 'address', 'uint256', 'bytes32'],
          [31337, c.target, 1, w.address, eth(price), note],
        ),
      )
    const high = seal(buyer, '4'),
      last = seal(buyer, '3')
    const update = async (prev, d) =>
      c.connect(buyer).updateBid(1, prev, d, await signature(buyer, d))
    await assert.rejects(update(ethers.ZeroHash, high))
    await commit(buyer, hash)
    await assert.rejects(update(hash, hash))
    await assert.rejects(update(hash, ethers.ZeroHash))
    await assert.rejects(c.connect(buyer).updateBid(1, hash, high, '0x'))
    await assert.rejects(
      c.connect(buyer).updateBid(1, hash, high, await signature(buyer, high), { value }),
    )
    await update(hash, high)
    await commit(loser, seal(loser, '3'))
    await assert.rejects(update(hash, last))
    await update(high, last)
    assert.equal((await c.lot(1)).bids, 2n)
    assert.equal(await ethers.provider.getBalance(c.target), 2n * value)
    assert.equal((await c.offers(1, loser.address)).order, 3n)
    assert.equal((await c.offers(1, buyer.address)).order, 4n)
    await at(l.bidEnd)
    await assert.rejects(update(last, high))
    await assert.rejects(c.connect(buyer).reveal(1, eth('4'), note))
    await c.connect(buyer).reveal(1, eth('3'), note)
    await c.connect(loser).reveal(1, eth('3'), note)
    assert.equal((await c.lot(1)).winner, loser.address)
    await at(l.revealEnd)
    await c.finalize(1)
    await c.connect(buyer).refund(1)
    assert.equal(await c.balance(buyer.address), value)
    assert.equal(await c.penalties(), 0n)
  })
  async function open(other = false) {
    await commit(buyer, hash)
    if (other) await commit(loser, note)
    await at(l.bidEnd)
    await c.connect(buyer).reveal(1, eth('2'), note)
    await at(l.revealEnd)
    await c.finalize(1)
  }
  async function paid(other = false) {
    await open(other)
    await c.connect(buyer).pay(1, await signature(buyer), { value: eth('1.8') })
  }
  async function delivered(other = false) {
    await paid(other)
    await ship(1)
    await ship(2)
    await ship(3)
  }
  const dispute = () => c.connect(buyer).dispute(1, note)
  async function allocation(back, net, fee) {
    assert.equal(await c.balance(buyer.address), eth(back))
    assert.equal(await c.balance(seller.address), eth(net))
    assert.equal(await c.fees(), eth(fee))
    assert.equal(eth(net) + eth(back) + eth(fee), eth('2'))
    assert.equal((await c.orders(1)).stage, 7n)
    await assert.rejects(c.expire(1))
    await assert.rejects(c.connect(buyer).receiveGoods(1))
  }
  beforeEach(async () => {
    ;[admin, reg, fund, seller, buyer, loser] = await ethers.getSigners()
    c = await new ethers.ContractFactory(artifact.abi, artifact.bytecode, admin).deploy(
      admin.address,
      reg.address,
      fund.address,
    )
    for (const w of [seller, buyer, loser]) await c.connect(reg).register(w.address)
    await c.create(note, note, seller.address, eth('1'), value, [600, 600, 600], note)
    l = await c.lot(1)
    hash = ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(
        ['uint256', 'address', 'uint256', 'address', 'uint256', 'bytes32'],
        [31337, c.target, 1, buyer.address, eth('2'), note],
      ),
    )
  })
  it('binds backup and shipping tickets to participant, purpose and lot', async () => {
    await assert.rejects(c.connect(buyer).commit(1, hash, '0x', { value }), /missing proof/)
    await assert.rejects(
      c.connect(buyer).commit(1, hash, await signature(loser, hash), { value }),
      /missing proof/,
    )
    await open()
    await assert.rejects(
      c.connect(buyer).pay(1, await signature(buyer, hash), { value: eth('1.8') }),
      /missing proof/,
    )
  })
  it('limits new participation without stopping prior obligations', async () => {
    await commit(buyer, hash)
    for (const w of [buyer, loser]) await c.connect(reg).permissions(w.address, true, l.payEnd, 0)
    await assert.rejects(commit(loser, hash), /ineligible/)
    await at(l.bidEnd)
    await c.connect(buyer).reveal(1, eth('2'), note)
  })
  it('returns all deposits once on cancellation, even if already finalized', async () => {
    await open(true)
    assert.equal(await c.penalties(), 0n)
    await mod(11)
    for (const w of [buyer, loser]) {
      await c.claim(1, w.address)
      assert.equal(await c.balance(w.address), value)
      await assert.rejects(c.claim(1, w.address))
    }
    await assert.rejects(c.connect(buyer).pay(1, await signature(buyer), { value: eth('1.8') }))
  })
  it('preserves deadlines on pause, expires at exactly 48h', async () => {
    await commit(buyer, hash)
    await mod(12)
    const first = await c.paused(1)
    await assert.rejects(commit(loser, hash), /inactive/)
    await assert.rejects(
      c.connect(buyer).updateBid(1, hash, note, await signature(buyer, note)),
      /inactive/,
    )
    await at(first + 3600n)
    await mod(13)
    assert.equal((await c.lot(1)).bidEnd, l.bidEnd + 3600n)
    await mod(12)
    const end = (await c.paused(1)) + 172800n
    await at(end)
    await assert.rejects(mod(13), /expired/)
    await c.expire(1)
    await c.claim(1, buyer.address)
    assert.equal(await c.balance(buyer.address), value)
  })
  it('locks settlement until delivered + 48h, isolates seller funds and fees', async () => {
    await delivered(true)
    await assert.rejects(mod(11), /paid/)
    await assert.rejects(c.connect(seller).receiveGoods(1), /buyer/)
    await assert.rejects(c.connect(seller).shipping(1, 4, 0, note), /registrar/)
    const end = (await c.orders(1)).due
    await at(end - 1n)
    await assert.rejects(c.expire(1), /early/)
    await at(end)
    await c.expire(1)
    await allocation('0', '1.96', '0.04')
    assert.equal(await c.penalties(), value)
  })
  it('freezes on a late complaint and credits the exact partial refund', async () => {
    await delivered()
    const end = (await c.orders(1)).due
    await at(end - 1n)
    await dispute()
    await at(end + 1n)
    await assert.rejects(c.expire(1))
    await assert.rejects(ship(6, eth('3')))
    await ship(6, eth('0.5'))
    await allocation('0.5', '1.47', '0.03')
    await assert.rejects(ship(6, eth('0.5')))
  })
  for (const action of [9, 10, 4])
    it('waits for return confirmation or verified exception ' + action, async () => {
      await delivered()
      await dispute()
      await ship(6, eth('2'))
      assert.equal(await c.balance(buyer.address), 0n)
      await ship(1)
      await assert.rejects(ship(action))
      await ship(2)
      await ship(action)
      await allocation('2', '0', '0')
    })
  it('permits a single extension, then requires adjudication', async () => {
    await delivered()
    await dispute()
    await ship(6, eth('2'))
    await at((await c.orders(1)).due)
    await ship(7)
    await at((await c.orders(1)).due)
    await assert.rejects(ship(7))
    await assert.rejects(c.expire(1))
    await ship(8)
    await allocation('0', '1.96', '0.04')
  })
  it('returns full price for non-shipment after 72h', async () => {
    await paid()
    await at((await c.orders(1)).due)
    await c.expire(1)
    await allocation('2', '0', '0')
    assert.equal((await c.orders(1)).fault, 20n)
  })
  it('does not release during tracing and returns full price for confirmed loss', async () => {
    await paid()
    await ship(1)
    await ship(2)
    await at((await c.orders(1)).due)
    await assert.rejects(c.expire(1))
    await ship(4)
    await allocation('2', '0', '0')
  })
  it('does not request a buyer return for a parcel intercepted before delivery', async () => {
    await paid()
    await ship(1)
    await ship(2)
    await c.connect(reg).dispute(1, note)
    await assert.rejects(ship(6, eth('1')), /not received/)
    await ship(6, eth('2'))
    await allocation('2', '0', '0')
  })
  it('restores the unused shipping window when cleared and checks late receipts', async () => {
    await paid()
    const original = (await c.orders(1)).due
    await c.connect(reg).dispute(1, note)
    const frozen = (await c.orders(1)).updated
    await at(frozen + 3600n)
    await ship(6)
    assert.equal((await c.orders(1)).due, original + 3600n)
    await ship(1)
    await assert.rejects(ship(1))
    await ship(2)
    await ship(3)
    await dispute()
    await ship(6, eth('2'))
    await assert.rejects(ship(15))
    await at((await c.orders(1)).due)
    await ship(15)
    await ship(9)
    await allocation('2', '0', '0')
  })
  it('separates counterfeit refund from forfeited deposits', async () => {
    await delivered(true)
    await dispute()
    await mod(14)
    await ship(6, eth('2'))
    await ship(1)
    await ship(2)
    await ship(9)
    await c.claim(1, loser.address)
    assert.equal(await c.balance(loser.address), value)
    assert.equal(await c.penalties(), 0n)
    await allocation('2', '0', '0')
  })
  it('does not reverse a completed settlement on a later counterfeit report', async () => {
    await delivered(true)
    await c.connect(buyer).receiveGoods(1)
    await mod(14)
    await assert.rejects(c.claim(1, loser.address))
    assert.equal(await c.penalties(), value)
    await allocation('0', '1.96', '0.04')
  })
})
