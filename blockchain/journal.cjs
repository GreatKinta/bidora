// Hardhat 2 is in-memory. Journal the local demo's ordered changes before
// returning them to clients, then replay and verify them before opening RPC.
const { mkdirSync } = require('node:fs')
const { join } = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const { randomBytes } = require('node:crypto')
const { extendProvider } = require('hardhat/config')
const { ProviderWrapper } = require('hardhat/plugins')

module.exports = function persistentChain(dir) {
  mkdirSync(dir, { recursive: true })
  const db = new DatabaseSync(join(dir, 'chain.db'))
  db.exec(`
    PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS network(id INTEGER PRIMARY KEY, run TEXT, genesis TEXT);
    CREATE TABLE IF NOT EXISTS journal(id INTEGER PRIMARY KEY, entry TEXT NOT NULL);
  `)
  db.prepare('INSERT OR IGNORE INTO network VALUES (1, ?, ?)').run(
    '0x' + randomBytes(32).toString('hex'), new Date().toISOString(),
  )
  const { run, genesis } = db.prepare('SELECT * FROM network WHERE id=1').get()
  const save = db.prepare('INSERT INTO journal(entry) VALUES (?)')
  extendProvider(async (provider) => {
    const rpc = (method, params = []) => provider.request({ method, params })
    const checks=require('./call-check.cjs')(rpc)
    const head = () => rpc('eth_getBlockByNumber', ['latest', false])
    let tip = await head()
    const prepareClock=require('./lot-clock.cjs')
    const clocks=[]
    async function shift(clock){
      for(const change of clock.changes)await rpc('hardhat_setStorageAt',change)
      clocks.push({address:clock.address,lot:clock.lot,next:clock.next,stamp:clock.now,block:Number(tip.number)+1})
    }
    let offset = 0
    for (const { id, entry } of db.prepare('SELECT * FROM journal ORDER BY id').iterate()) {
      const e = JSON.parse(entry)
      if (e.method === 'hardhat_setBalance') {
        await rpc(e.method, e.params)
        continue
      }
      if(e.upgrade){
        await rpc('hardhat_setCode',e.upgrade)
        checks.pending.delete(e.upgrade[0])
      }
      if(e.clock)await shift(e.clock)
      await rpc('evm_setNextBlockTimestamp', [Number(e.timestamp)])
      try {
        await rpc(e.method, e.params)
      } catch (err) {
        // A reverted transaction can still have a receipt and consume a nonce.
        if (!e.reverted) throw err
      }
      tip = await head()
      if (tip.number !== e.number || tip.hash !== e.blockHash || tip.timestamp !== e.timestamp ||
          tip.stateRoot !== e.stateRoot || tip.receiptsRoot !== e.receiptsRoot ||
          tip.transactions[0] !== e.hash)
        throw Error('Bidora: replay mismatch at journal row ' + id + '. Preserve the volume.')
      await checks.observe(e.hash)
      offset = e.offset
    }
    // Restore virtual time, including elapsed real time while Docker was stopped.
    const delta = offset - Number(await rpc('evm_increaseTime', [0]))
    // Hardhat rejects negative time increments. Restore the journal's offset
    // against wall time, including when the host clock has moved backwards.
    if (delta > 0) await rpc('evm_increaseTime', [delta])
    console.log('Bidora restored block', Number(tip.number))
    let queue = Promise.resolve()
    let broken = false
    async function execute({ method, params = [] }, upgrade) {
      if (broken) throw Error('Bidora: journal unavailable. Restart the chain.')
      if (method === 'bidora_status') return { run, block: Number(tip.number) }
      if(method==='eth_call')return checks.call(params,tip.hash)
      if(method==='bidora_diagnostics')return {...checks.counts}
      if(method==='bidora_clocks')return clocks
      let clock
      if(method==='bidora_advanceLot'){
        clock=await prepareClock(rpc,checks,tip,params)
        method='evm_mine'
        params=[]
      }
      const mine = method === 'evm_mine'
      const balance = method === 'hardhat_setBalance'
      if (!mine && !balance && !['eth_sendTransaction', 'eth_sendRawTransaction'].includes(method)) {
        if ((/^(evm_|hardhat_|anvil_|miner_)/.test(method) &&
             !['hardhat_metadata', 'hardhat_getAutomine', 'hardhat_setLoggingEnabled',
               'evm_setNextBlockTimestamp', 'evm_increaseTime'].includes(method)) ||
            (method === 'evm_increaseTime' && params[0] !== 0))
          throw Object.assign(Error('Unsupported mutation on persistent demo network'), { code: -32601 })
        return rpc(method, params)
      }
      checks.clear()
      let result, failure
      try {
        if(upgrade)await rpc('hardhat_setCode',upgrade)
        if(clock)await shift(clock)
        result = await rpc(method, params)
      } catch (err) {
        failure = err
      }
      try {
        if((clock||upgrade)&&failure)throw failure
        if (balance) {
          if (!failure) save.run(JSON.stringify({ method, params }))
        } else {
          const block = await head()
          if (block.number !== tip.number) {
            if (Number(block.number) !== Number(tip.number) + 1 ||
                block.transactions.length !== (mine ? 0 : 1))
              throw Error('Unexpected block sequence')
            const { number, timestamp, stateRoot, receiptsRoot } = block
            save.run(JSON.stringify({
              clock, upgrade, method, params: mine ? [] : params, number, timestamp, stateRoot, receiptsRoot,
              blockHash: block.hash, hash: block.transactions[0], reverted: !!failure,
              offset: Number(await rpc('evm_increaseTime', [0])),
            }))
            tip = block
            await checks.observe(block.transactions[0])
          } else if (!failure) throw Error('Transaction did not mine')
        }
      } catch (err) {
        broken = true
        console.error('Bidora journal failed:', err.message)
        process.exitCode = 1
        setTimeout(() => process.exit(1), 100)
        throw err
      }
      if (failure) throw failure
      return result
    }
    // Startup only, never expose arbitrary code changes over JSON-RPC.
    // Persist the exact runtime alongside its mined block for deterministic replay.
    for(const [address,data] of checks.pending){
      const runtime=await rpc('eth_call',[{data},'latest'])
      if(runtime.length<1000)throw Error('Missing Bidora runtime')
      await execute({method:'evm_mine'},[address,runtime])
      checks.pending.delete(address)
    }
    class JournalProvider extends ProviderWrapper {
      request(args) {
        const done = queue.then(() => execute(args))
        queue = done.catch(() => {})
        return done
      }
    }
    return new JournalProvider(provider)
  })
  return { initialDate: genesis }
}
