import { describe, expect, it } from 'vitest'
import { createSeedDatabase } from '@/data/seed'
import { itemStockSummary, lotBalances } from '@/services/stock'

describe('seed', () => {
  it('replays without errors and balances', () => {
    const db = createSeedDatabase(new Date())
    const bal = lotBalances(db)
    for (const v of bal.values()) expect(v).toBeGreaterThanOrEqual(0)
    const s = itemStockSummary(db)
    const show = [...s.values()].map((x) => `${x.item.name}: onHand=${x.onHand} avail=${x.available} res=${x.reserved} q=${x.quarantined} rej=${x.rejected}${x.belowMin ? ' LOW' : ''}`)
    console.log(show.join('\n'))
    console.log({ people: db.people.length, sources: db.wasteSources.length, collections: db.collections.length, receptions: db.receptions.length, lots: db.lots.length, movements: db.movements.length, batches: db.batches.map((b) => `${b.ref}:${b.status}`), orders: db.orders.map((o) => `${o.ref}:${o.status}`), distributions: db.distributions.length, size: JSON.stringify(db).length })
  })
})
