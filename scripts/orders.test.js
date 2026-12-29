import test from 'node:test'
import assert from 'node:assert/strict'
import { totals, outcome, timePreview } from '../shared/orders.js'
import { receipt } from '../shared/receipt.js'
import guard from '../blockchain/call-check.cjs'
test('refunds, sales, escrow and cancellations remain distinct', () => {
  const l = { stage: 7, state: 2, best: '300', refund: '300', fault: 20 }
  assert.equal(outcome(l), 17)
  assert.equal(outcome({ ...l, fault: 0, resolution: '4' }), 18)
  assert.equal(outcome({ ...l, fault: 15 }), 19)
  assert.equal(outcome({ ...l, refund: '10' }), 16)
  assert.equal(outcome({ ...l, refund: '0' }), 15)
  assert.deepEqual(
    totals([
      l,
      { ...l, refund: '10' },
      { ...l, refund: '0' },
      { ...l, stage: 0, legacy: true, refund: '0' },
      { ...l, stage: 2 },
      { ...l, stage: 0, state: 4 },
    ]),
    { sales: 3, full: 1, partial: 1, volume: 890n, refunds: 310n, held: 300n },
  )
})
test('preview includes global deadlines and excludes settled lots', () => {
  const plan = timePreview(
    {
      clock: 10,
      block: 5,
      lots: [
        { lot: 1, state: 0, bidEnd: 30, revealEnd: 40, payEnd: 50 },
        { lot: 2, stage: 1, due: 29 },
        { lot: 3, stage: 7, due: 0 },
        { lot: 4, stage: 3, due: 30 },
      ],
    },
    1,
  )
  assert.deepEqual(
    plan.affected.map((a) => a.lot),
    [1, 2, 4],
  )
})
test('receipt deduplicates logs and distinguishes credit from aggregate withdrawal', () => {
  const l = { lot: 11, winner: 'B', seller: { wallet: 's' } }
  const e = { id: '11', contract: 'c', signer: 'b', gas: '1', value: '20', hash: '1', block: 1 }
  const paid = { ...e, type: 'Paid', price: '300', value: '280', block: 2, hash: '2' }
  const s = {
    ...e,
    type: 'Settled',
    signer: 'service',
    value: '0',
    sellerNet: '0',
    refund: '300',
    fee: '0',
    block: 3,
    hash: '3',
  }
  const w = {
    ...e,
    id: undefined,
    block: 4,
    hash: '4',
    wallet: 'B',
    type: 'Withdrawn',
    amount: '500',
    value: '0',
  }
  const events = [e, paid, { ...paid, type: 'Status' }, s, { ...w, contract: 'other' }]
  assert.equal(receipt(l, events).buyer, undefined)
  const r = receipt(l, [...events, w])
  assert.equal(r.gas, 3n)
  assert.equal(r.balanced, true)
  assert.equal(r.buyer.amount, '500')
  assert.equal(receipt(l, [paid, s]).balanced, false)
})
test('failed init simulation keeps error and is retried on new block', async () => {
  let n = 0
  const g = guard(async () => {
    n++
    throw Error('StackOverflow')
  })
  for (const head of ['a', 'a', 'b'])
    await assert.rejects(g.call([{ data: '0x6000' }], head), /StackOverflow/)
  assert.equal(n, 2)
  assert.equal(g.counts.repeated, 1)
})
