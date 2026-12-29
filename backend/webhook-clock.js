// Use HTTPS Date from two independent origins. No order or banking data leaves
// Bidora. Cache a UTC instant against monotonic time, never the host timezone.
async function sample(url) {
  const response = await fetch(url, {
    method: 'HEAD',
    redirect: 'manual',
    cache: 'no-store',
    signal: AbortSignal.timeout(4000),
  })
  const time = Date.parse(response.headers.get('date'))
  if (response.status >= 400 || !Number.isFinite(time) || Number(response.headers.get('age')) > 5)
    throw Error('No fresh UTC sample')
  return time
}

export function webhookClock(read = sample, tick = () => performance.now()) {
  let anchor, refreshing
  async function sync() {
    const start = tick()
    const [a, b] = await Promise.all([
      read('https://my.sepay.vn/'),
      read('https://www.google.com/generate_204'),
    ])
    if (!Number.isFinite(a + b) || Math.abs(a - b) > 5000 || tick() - start > 5000)
      throw Error('Clock disagreement')
    anchor = { utc: (a + b) / 2, at: tick() }
  }
  return async function now() {
    if (!anchor || tick() - anchor.at >= 60000) {
      refreshing ??= sync().finally(() => {
        refreshing = undefined
      })
      await refreshing
    }
    return anchor.utc + tick() - anchor.at
  }
}
export const webhookNow = webhookClock()
export const timely = (timestamp, now) => Math.abs(now / 1000 - Number(timestamp)) <= 300
