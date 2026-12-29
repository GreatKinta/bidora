import { test } from 'node:test'
import assert from 'node:assert/strict'
import { backupKey, seal, unseal } from '../frontend/backup.js'

test('private recovery is bound to the original commitment context', async () => {
  const data = {
    tag: 'network:contract:10:buyer',
    price: '1.81',
    salt: 'unique-long-secret-for-demo',
  }
  const pass = 'demo-backup-password'
  await assert.rejects(seal(data, 'short'))
  const key = await backupKey(pass)
  assert.equal(key.extractable, false)
  const cipher = await seal(data, key)
  assert.deepEqual(await unseal(await seal(data, pass), key, data.tag), data)
  assert.notEqual(cipher, await seal(data, pass))
  assert(!atob(cipher).includes(data.salt))
  assert.deepEqual(await unseal(cipher, pass, data.tag), data)
  await assert.rejects(unseal(cipher, pass, data.tag + '-other'))
  await assert.rejects(unseal(cipher, pass + '-wrong', data.tag))
  const modified = Buffer.from(cipher, 'base64')
  modified[42] ^= 1
  await assert.rejects(unseal(modified.toString('base64'), pass, data.tag))
})
