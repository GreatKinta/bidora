import test from 'node:test'
import assert from 'node:assert/strict'
import { webhookClock, timely } from '../backend/webhook-clock.js'

test('UTC verification ignores seven-hour host skew and rejects replay in either direction', async () => {
  let elapsed = 0,
    calls = 0
  const utc = Date.now() + 7 * 3600000
  const now = webhookClock(
    async () => {
      calls++
      return utc + elapsed
    },
    () => elapsed,
  )
  await Promise.all([now(), now()])
  assert.equal(calls, 2)
  elapsed = 2000
  assert.equal(await now(), utc + elapsed)
  const stamp = Math.floor(utc / 1000)
  assert.ok(timely(stamp, await now()))
  assert.ok(!timely(stamp - 301, await now()))
  assert.ok(!timely(stamp + 304, await now()))
  assert.ok(!timely(stamp, Date.now()))
  elapsed = 61000
  await now()
  assert.equal(calls, 4)
})
test('clock fails closed on disagreement or outage and retries', async () => {
  let count = 0
  const now = webhookClock(async () => {
    count++
    if (count === 1) throw Error('offline')
    return count === 3 ? 7000 : 1000
  })
  await assert.rejects(now(), /offline/)
  await assert.rejects(now(), /disagreement/)
  assert.ok((await now()) >= 1000)
})
