const day = 86400
const permanent = 2147483647
export function penalty(events) {
  let lock = 0
  const times = []
  for (const event of events) {
    while (times.length && times[0] <= event.stamp - 90 * day) times.shift()
    times.push(event.stamp)
    if (times.length >= 4) return permanent
    if (times.length > 1) lock = Math.max(lock, event.stamp + (times.length === 2 ? 7 : 30) * day)
  }
  return lock
}

export function reminderSlot(now, start, end) {
  if (now < start || now >= end) return null
  const delta = end - now
  if (delta <= 900 && end - start > 900) return '15'
  if (delta <= 3600 && end - start > 3600) return '60'
  return 'start'
}

// Waive only the current temporary shipping suspension. Keep every strike for
// scoring and future escalation. No effect on counterfeit or buyer sanctions.
export function shipmentPenalty(user, history) {
  const events = history.filter((e) => e.kind === 'NO_SHIP')
  const until = penalty(events)
  return user.email === 'seller@bidora.local' && events.at(-1)?.demoReleased && until !== permanent
    ? 0
    : until
}
