// The host only needs Node and Docker. All RPC reads stay on the Compose network.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

if (existsSync('/.dockerenv') && process.env.RPC) {
  await import('./explorer.js')
} else {
  const args = ['compose', 'exec']
  if (!process.stdin.isTTY || !process.stdout.isTTY) args.push('-T')
  const child = spawnSync('docker', [...args, 'app', 'node', 'scripts/explorer.js', ...process.argv.slice(2)], {
    stdio: 'inherit',
  })
  if (child.error) console.error(child.error.message)
  process.exitCode = child.status ?? 1
}
