import { test } from 'node:test'
import assert from 'node:assert/strict'
import { penalty, reminderSlot } from '../backend/policy.js'

test('reminders use distinct slots and skip expired or overlapping notices', () => {
  const slot = (t) => reminderSlot(t, 0, 7200)
  assert.equal(slot(-1), null)
  assert.equal(slot(0), 'start')
  assert.equal(slot(3599), 'start')
  assert.equal(slot(3600), '60')
  assert.equal(slot(6300), '15')
  assert.equal(slot(7200), null)
  assert.equal(reminderSlot(0, 0, 3600), 'start')
  assert.equal(reminderSlot(850, 0, 900), 'start')
})
test('recurrence uses a rolling 90-day window and a permanent fourth strike', () => {
  const d = 86400
  const strikes = (...days) => penalty(days.map((n) => ({ stamp: n * d })))
  assert.equal(strikes(0), 0)
  assert.equal(strikes(0, 1), 8 * d)
  assert.equal(strikes(0, 1, 2), 32 * d)
  assert.equal(strikes(0, 89, 90), 97 * d)
  assert.equal(strikes(0, 90), 0)
  assert.equal(strikes(0, 1, 2, 3, 180), 2147483647)
})
