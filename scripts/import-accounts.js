// Run once with the previous data volume mounted read-only at /old.
// No balances, auctions, private signing material or sessions cross networks.
import { DatabaseSync } from 'node:sqlite'
import { createHmac, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import { PrismaClient } from '@prisma/client'
import { demo, testWallet } from '../backend/demo-key.js'
const old = new DatabaseSync('/old/bidora.db', { readOnly: true })
const db = new PrismaClient()
const dir = process.env.DATA_DIR
if (!dir || fs.existsSync(dir + '/network-vnd.json') || (await db.user.count()))
  throw Error('Only import into a fresh VND database')
const key = randomBytes(48).toString('hex')
fs.writeFileSync(dir + '/jwt-key', key, { mode: 0o600 })
fs.copyFileSync('/old/password', dir + '/password')
const users = old
  .prepare(
    'SELECT id,name,email,password,admin,blocked,emailOk,kyc,kycNote,restoredAt,reputation FROM User',
  )
  .all()
await db.$transaction(async (t) => {
  for (const row of users) {
    const w = row.admin
      ? testWallet(0)
      : row.email === 'seller@bidora.local'
        ? testWallet(3)
        : demo(row)
    await t.user.create({
      data: {
        ...row,
        admin: !!row.admin,
        blocked: !!row.blocked,
        emailOk: !!row.emailOk,
        wallet: w.address.toLowerCase(),
      },
    })
  }
  for (const { userId, payload } of old.prepare('SELECT userId,payload FROM Identity').all()) {
    const { number } = JSON.parse(payload)
    if (!/^\d{12}$/.test(number)) throw Error('Recheck identity record before importing')
    const document = createHmac('sha256', key)
      .update('identity:' + number)
      .digest('hex')
    await t.identity.create({ data: { userId, document, payload: JSON.stringify({ number }) } })
  }
  for (const r of old.prepare('SELECT * FROM Incident').all())
    await t.incident.create({ data: { ...r, demoReleased: !!r.demoReleased } })
})
console.log('Imported accounts:', users.length)
old.close()
await db.$disconnect()
