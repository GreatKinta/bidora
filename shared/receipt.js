const same = (a, b) => a && b && a.toLowerCase() === b.toLowerCase()
export function receipt(l, events) {
  const rows = events.filter((e) => Number(e.id) === l.lot)
  const paid = rows.find((e) => e.type === 'Paid')
  const settled = rows.find((e) => e.type === 'Settled')
  // withdraw() clears the entire address balance in this contract, possibly across lots.
  const withdrawal = (wallet, amount) =>
    settled &&
    BigInt(amount) > 0n &&
    events.find(
      (e) =>
        e.type === 'Withdrawn' &&
        same(e.wallet, wallet) &&
        same(e.contract, settled.contract) &&
        e.block > settled.block,
    )
  const buyer = withdrawal(l.winner, settled?.refund)
  const seller = withdrawal(l.seller.wallet, settled?.sellerNet)
  const byHash = new Map()
  for (const e of [...rows, buyer, seller].filter(Boolean)) {
    if (!byHash.has(e.hash) || e.type === 'Moderated') byHash.set(e.hash, e)
  }
  const txs = [...byHash.values()].sort((a, b) => a.block - b.block)
  const mine = txs.filter((t) => same(t.signer, l.winner))
  const sum = (field) => mine.reduce((n, e) => n + BigInt(e[field]), 0n)
  const incoming = sum('value')
  const allocated =
    settled && BigInt(settled.refund) + BigInt(settled.sellerNet) + BigInt(settled.fee)
  return {
    txs,
    paid,
    settled,
    buyer,
    seller,
    incoming,
    gas: sum('gas'),
    allocated,
    balanced: !!paid && incoming === allocated && incoming === BigInt(paid.price),
  }
}
