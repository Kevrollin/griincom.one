/**
 * End-to-end business workflows, exercised through the same service layer the
 * UI uses. Each transaction runs inside Immer's produce(), exactly like the
 * app store, so a thrown error leaves the database untouched.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { produce } from 'immer'
import type { Database, TxContext } from '@/types'
import { createSeedDatabase } from '@/data/seed'
import { createSource, receiveWaste, recordCollection, scheduleCollection, startCollection, assignCollection } from '@/services/waste'
import { completeBatch, createBatch, recordInspection, batchMetrics } from '@/services/production'
import { addBeneficiaryRole, findPossibleDuplicates, registerPerson, emptyFarmer, type PersonInput } from '@/services/people'
import { cancelOrder, createOrder, dispatchOrder, recordDistribution, recordPayment, orderTotal } from '@/services/orders'
import { decideAdjustment, requestWriteOff, transferStock } from '@/services/inventory'
import { allLotViews, itemStockSummary, lotBalances, lotView } from '@/services/stock'
import { flowReport, personHistory, stockReconciliation } from '@/services/analytics'
import { BusinessRuleError, DuplicatePersonError, PermissionError, ValidationError } from '@/services/errors'
import { MemoryAdapter } from '@/store/persistence'
import { addDaysKey, nairobiDateKey } from '@/utils/dates'

const NOW = new Date()
let db: Database
let clock = 0

/** Run a transaction as a given user. Returns the result; throws (and keeps db unchanged) on failure. */
function tx<T>(userId: string, fn: (d: Database, ctx: TxContext) => T): T {
  let out!: T
  const ctx: TxContext = { userId, now: new Date(NOW.getTime() + ++clock * 1000).toISOString() }
  db = produce(db, (d) => {
    out = fn(d as Database, ctx)
  })
  return out
}
const ADMIN = 'usr-admin'
const OPS = 'usr-ops'
const STORES = 'usr-stores'
const PROD = 'usr-prod'
const QC = 'usr-qc'
const FIELD = 'usr-field'

const available = (itemId: string) => itemStockSummary(db).get(itemId)!.available
const today = nairobiDateKey(NOW)

function farmerInput(overrides: Partial<PersonInput> = {}): PersonInput {
  return {
    fullName: 'Peris Chepkoech',
    phone: '0733 445 566',
    gender: 'female',
    county: 'Nakuru',
    subcounty: 'Rongai',
    ward: 'Solai',
    village: 'Kampi ya Moto',
    registrationDate: today,
    registrationSource: 'Field visit',
    notes: '',
    consentGiven: true,
    roles: ['farmer'],
    farmer: { ...emptyFarmer(), farmSizeAcres: 3, crops: ['Maize'] },
    ...overrides,
  }
}

/** Source → collection → reception. Returns the new raw lot id. */
function receiveLoad(accepted = 500, rejected = 20) {
  const src = tx(ADMIN, (d, ctx) =>
    createSource(d, ctx, { name: `Test Market ${clock}`, type: 'market', organisationName: `Test Market ${clock}`, contactName: 'Ann Mwangi', contactPhone: '0722 000 111', location: 'Nakuru Town', county: 'Nakuru', wasteItemId: 'itm-rw-fruitveg', arrangement: 'weekly', notes: '' }),
  )
  const col = tx(OPS, (d, ctx) => scheduleCollection(d, ctx, { sourceId: src.id, plannedDate: today, team: 'Collection Team A', expectedQtyKg: 500, wasteItemId: 'itm-rw-fruitveg', notes: '' }))
  tx(OPS, (d, ctx) => recordCollection(d, ctx, col.id, { actualDate: today, collectedQtyKg: 520, wasteItemId: 'itm-rw-fruitveg', team: 'Collection Team A', notes: '', photos: [] }))
  const rec = tx(STORES, (d, ctx) =>
    receiveWaste(d, ctx, { collectionId: col.id, sourceId: src.id, wasteItemId: 'itm-rw-fruitveg', vehicleReg: 'KDA 123B', grossKg: accepted + rejected + 1000, tareKg: 1000, acceptedKg: accepted, rejectedKg: rejected, contamination: rejected ? 'low' : 'none', rejectionReason: rejected ? 'Plastic bags' : '', receivedAt: ctx.now, locationId: 'loc-receiving', notes: '' }),
  )
  return { src, col, rec, lotId: rec.lotId }
}

beforeEach(() => {
  db = createSeedDatabase(NOW)
  clock = 0
})

describe('Waste management', () => {
  it('1–2. registers a waste source (and its organisation) and schedules a collection without creating stock', () => {
    const before = db.movements.length
    const src = tx(ADMIN, (d, ctx) =>
      createSource(d, ctx, { name: 'Kaptembwo Market', type: 'market', organisationName: 'Kaptembwo Market', contactName: 'Ann Mwangi', contactPhone: '0722 000 111', location: 'Kaptembwo', county: 'Nakuru', wasteItemId: 'itm-rw-fruitveg', arrangement: 'weekly', notes: '' }),
    )
    expect(src.ref).toMatch(/^GRI-SRC-\d{4}$/)
    expect(db.organisations.some((o) => o.id === src.organisationId)).toBe(true)
    const col = tx(OPS, (d, ctx) => scheduleCollection(d, ctx, { sourceId: src.id, plannedDate: addDaysKey(today, 1), team: 'Collection Team A', expectedQtyKg: 300, wasteItemId: 'itm-rw-fruitveg', notes: '' }))
    tx(OPS, (d, ctx) => assignCollection(d, ctx, col.id, { assignedTo: OPS, team: 'Collection Team A', plannedDate: addDaysKey(today, 1) }))
    tx(OPS, (d, ctx) => startCollection(d, ctx, col.id))
    expect(db.collections.find((c) => c.id === col.id)!.status).toBe('in_progress')
    // Rule 1: scheduled collections never create stock.
    expect(db.movements.length).toBe(before)
  })

  it('3. validates gross, tare and net weights and accepted + rejected = net', () => {
    const src = db.wasteSources[0]
    const base = { sourceId: src.id, wasteItemId: 'itm-rw-fruitveg', vehicleReg: 'KDA 1', contamination: 'low' as const, rejectionReason: 'Plastics', receivedAt: NOW.toISOString(), locationId: 'loc-receiving', notes: '' }
    expect(() => tx(STORES, (d, ctx) => receiveWaste(d, ctx, { ...base, grossKg: 900, tareKg: 1000, acceptedKg: 0, rejectedKg: 0 }))).toThrow(ValidationError)
    expect(() => tx(STORES, (d, ctx) => receiveWaste(d, ctx, { ...base, grossKg: 1600, tareKg: 1000, acceptedKg: 500, rejectedKg: 50 }))).toThrow(ValidationError)
    const r = tx(STORES, (d, ctx) => receiveWaste(d, ctx, { ...base, grossKg: 1600, tareKg: 1000, acceptedKg: 560, rejectedKg: 40 }))
    expect(r.netKg).toBe(600)
  })

  it('4. creates a raw material lot for the accepted weight only, with a traceable movement', () => {
    const before = available('itm-rw-fruitveg')
    const { rec, lotId, col } = receiveLoad(480, 40)
    expect(available('itm-rw-fruitveg')).toBeCloseTo(before + 480)
    const v = lotView(db, lotId!)
    expect(v.onHand).toBe(480)
    expect(v.lot.origin).toMatchObject({ kind: 'reception', receptionId: rec.id })
    const mv = db.movements.find((m) => m.lotId === lotId && m.type === 'receiving')!
    expect(mv.ref).toMatch(/^GRI-MOV-/)
    expect(mv.userId).toBe(STORES)
    expect(db.collections.find((c) => c.id === col.id)!.status).toBe('received')
  })

  it('5. a fully rejected load creates no usable stock', () => {
    const before = available('itm-rw-fruitveg')
    const lotsBefore = db.lots.length
    const { rec } = receiveLoad(0, 300)
    expect(rec.lotId).toBeUndefined()
    expect(db.lots.length).toBe(lotsBefore)
    expect(available('itm-rw-fruitveg')).toBeCloseTo(before)
  })
})

describe('Production and quality', () => {
  function newBatch(lots: { lotId: string; quantity: number }[], start = true) {
    return tx(PROD, (d, ctx) =>
      createBatch(d, ctx, { processId: 'prc-compost', primaryItemId: 'itm-fg-granulated', supervisorId: PROD, startDate: today, plannedOutputQty: 300, plannedInputs: lots, otherMaterials: '', notes: '' }, { start }),
    )
  }

  it('6–7. starts a batch consuming multiple raw material lots, each with a referenced movement', () => {
    const a = receiveLoad(400, 0).lotId!
    const b = receiveLoad(200, 0).lotId!
    const batch = newBatch([{ lotId: a, quantity: 400 }, { lotId: b, quantity: 150 }])
    expect(batch.ref).toMatch(/^GRI-PRD-\d{4}-\d{5}$/)
    const saved = db.batches.find((x) => x.id === batch.id)!
    expect(saved.status).toBe('in_progress')
    expect(saved.inputs).toHaveLength(2)
    expect(lotView(db, a).onHand).toBe(0)
    expect(lotView(db, b).onHand).toBe(50)
    // Rule 4: every consumption references a lot.
    for (const i of saved.inputs) expect(db.movements.find((m) => m.id === i.movementId)).toMatchObject({ type: 'production_consumption', lotId: i.lotId, relatedId: batch.id })
  })

  it('8. prevents over-consumption and leaves stock untouched when it fails', () => {
    const a = receiveLoad(100, 0).lotId!
    const snapshot = JSON.stringify(lotBalances(db).get(a))
    const batchesBefore = db.batches.length
    expect(() => newBatch([{ lotId: a, quantity: 101 }])).toThrow()
    expect(JSON.stringify(lotBalances(db).get(a))).toBe(snapshot)
    expect(db.batches.length).toBe(batchesBefore)
  })

  it('9–12. records several measured outputs, keeps them quarantined, then approval releases finished stock', () => {
    const a = receiveLoad(600, 0).lotId!
    const batch = newBatch([{ lotId: a, quantity: 600 }])
    const before = available('itm-fg-granulated')
    tx(PROD, (d, ctx) => completeBatch(d, ctx, batch.id, { outputs: [{ itemId: 'itm-fg-granulated', quantity: 210, packaging: '50 kg bags', notes: '' }, { itemId: 'itm-fg-frass', quantity: 40, packaging: 'bulk', notes: '' }], lossesKg: 300, lossNotes: 'Moisture' }))
    const b = db.batches.find((x) => x.id === batch.id)!
    expect(b.status).toBe('awaiting_qc')
    expect(b.outputs).toHaveLength(2)
    // Rule 6: not sellable while pending.
    expect(available('itm-fg-granulated')).toBeCloseTo(before)
    for (const o of b.outputs) expect(db.lots.find((l) => l.id === o.lotId)!.status).toBe('quarantined')
    // Yield is derived only from recorded figures.
    expect(batchMetrics(db, b).massYieldPct).toBeCloseTo((250 / 600) * 100, 1)

    const insp = db.inspections.filter((i) => i.batchId === batch.id)
    expect(() => tx(PROD, (d, ctx) => recordInspection(d, ctx, insp[0].id, { sampleRef: 'S1', inspectionDate: today, results: [], notes: '', attachments: [], decision: 'approved', reason: '' }))).toThrow(PermissionError)
    for (const i of insp) tx(QC, (d, ctx) => recordInspection(d, ctx, i.id, { sampleRef: 'S1', inspectionDate: today, results: [], notes: '', attachments: [], decision: 'approved', reason: '' }))
    expect(db.batches.find((x) => x.id === batch.id)!.status).toBe('approved')
    expect(available('itm-fg-granulated')).toBeCloseTo(before + 210)
  })

  it('rejected QC output never becomes available stock', () => {
    const a = receiveLoad(300, 0).lotId!
    const batch = newBatch([{ lotId: a, quantity: 300 }])
    tx(PROD, (d, ctx) => completeBatch(d, ctx, batch.id, { outputs: [{ itemId: 'itm-fg-granulated', quantity: 120, packaging: '', notes: '' }], lossesKg: 0, lossNotes: '' }))
    const before = available('itm-fg-granulated')
    const insp = db.inspections.find((i) => i.batchId === batch.id)!
    tx(QC, (d, ctx) => recordInspection(d, ctx, insp.id, { sampleRef: 'S2', inspectionDate: today, results: [], notes: '', attachments: [], decision: 'rejected', reason: 'Odour — incomplete curing' }))
    expect(available('itm-fg-granulated')).toBeCloseTo(before)
    expect(db.lots.find((l) => l.id === insp.lotId)!.status).toBe('rejected')
  })
})

describe('Farmers, beneficiaries and customers', () => {
  it('13. registers a farmer with references', () => {
    const p = tx(FIELD, (d, ctx) => registerPerson(d, ctx, farmerInput()))
    expect(p.ref).toMatch(/^GRI-PPL-\d{5}$/)
    expect(db.farmerProfiles.find((f) => f.personId === p.id)!.ref).toMatch(/^GRI-FRM-\d{5}$/)
  })

  it('14. detects a possible duplicate by phone and by similar name', () => {
    const jane = db.people.find((p) => p.fullName === 'Jane Wanjiku')!
    expect(() => tx(FIELD, (d, ctx) => registerPerson(d, ctx, farmerInput({ fullName: 'J. Wanjiku', phone: jane.phone })))).toThrow(DuplicatePersonError)
    const byName = findPossibleDuplicates(db, { fullName: 'Jane Wanjiku', phone: '0700 000 999' })
    expect(byName.some((m) => m.personId === jane.id && m.reason === 'name')).toBe(true)
    // A shared phone (common in households) can only be overridden by a role allowed to resolve duplicates, and the override is logged.
    expect(() => tx(STORES, (d, ctx) => registerPerson(d, ctx, farmerInput({ fullName: 'Someone Else', phone: jane.phone, confirmedNotDuplicate: true })))).toThrow(PermissionError)
    const other = tx(FIELD, (d, ctx) => registerPerson(d, ctx, farmerInput({ fullName: 'Someone Else', phone: jane.phone, confirmedNotDuplicate: true })))
    expect(db.activity.some((a) => a.entityId === other.id && /different person/.test(a.summary))).toBe(true)
  })

  it('15. adds the beneficiary role to an existing farmer without a second record', () => {
    const p = tx(FIELD, (d, ctx) => registerPerson(d, ctx, farmerInput()))
    const count = db.people.length
    tx(FIELD, (d, ctx) => addBeneficiaryRole(d, ctx, p.id, { category: 'individual', groupName: '', programmeIds: ['prg-soil'], eligibility: 'eligible' }))
    expect(db.people.length).toBe(count)
    const person = db.people.find((x) => x.id === p.id)!
    expect(person.roles).toEqual(expect.arrayContaining(['farmer', 'beneficiary']))
    expect(db.beneficiaryProfiles.filter((b) => b.personId === p.id)).toHaveLength(1)
  })
})

describe('Orders, dispatch and distribution', () => {
  it('16–18. an order for an existing farmer keeps the same person ID, reserves on confirm and dispatches from reserved lots', () => {
    const jane = db.people.find((p) => p.fullName === 'Jane Wanjiku')!
    const peopleBefore = db.people.length
    const qty = 2
    const availBefore = available('itm-fg-bsfl')
    expect(availBefore).toBeGreaterThanOrEqual(qty)
    const o = tx(FIELD, (d, ctx) => createOrder(d, ctx, { customer: { kind: 'person', id: jane.id }, orderDate: today, lines: [{ itemId: 'itm-fg-bsfl', quantity: qty, unitPriceKes: 300 }], deliveryNotes: '' }, { confirm: true }))
    expect(db.people.length).toBe(peopleBefore)
    const saved = db.orders.find((x) => x.id === o.id)!
    expect(saved.customer).toEqual({ kind: 'person', id: jane.id })
    expect(saved.status).toBe('reserved')
    expect(available('itm-fg-bsfl')).toBeCloseTo(availBefore - qty)
    expect(personHistory(db, db.people.find((p) => p.id === jane.id)!).orders.some((x) => x.id === o.id)).toBe(true)

    // Rule 8: cannot dispatch more than reserved.
    const line = saved.lines[0]
    expect(() => tx(STORES, (d, ctx) => dispatchOrder(d, ctx, o.id, { lines: [{ lineId: line.id, quantity: qty + 1 }], vehicleOrMethod: 'Pickup', notes: '' }))).toThrow(ValidationError)
    const movementsBefore = db.movements.length
    tx(STORES, (d, ctx) => dispatchOrder(d, ctx, o.id, { lines: [{ lineId: line.id, quantity: qty }], vehicleOrMethod: 'KDE 220M', notes: '' }))
    const dispatched = db.orders.find((x) => x.id === o.id)!
    expect(dispatched.status).toBe('dispatched')
    // Rule 10: dispatch creates movements.
    expect(db.movements.length).toBeGreaterThan(movementsBefore)
    expect(db.movements.filter((m) => m.relatedId === o.id && m.type === 'customer_dispatch').reduce((s, m) => s + m.quantity, 0)).toBeCloseTo(-qty)
    tx(STORES, (d, ctx) => recordPayment(d, ctx, o.id, { amountKes: orderTotal(dispatched), method: 'mpesa', transactionRef: 'TQX1234567', status: 'verified', notes: '' }))
    expect(db.orders.find((x) => x.id === o.id)!.status).toBe('completed')
  })

  it('cannot confirm an order for more than is available', () => {
    const avail = available('itm-fg-biocure')
    expect(() => tx(FIELD, (d, ctx) => createOrder(d, ctx, { customer: { kind: 'person', id: db.people[0].id }, orderDate: today, lines: [{ itemId: 'itm-fg-biocure', quantity: avail + 1, unitPriceKes: 600 }], deliveryNotes: '' }, { confirm: true }))).toThrow()
  })

  it('19. cancelling a reserved order releases its stock', () => {
    const before = available('itm-fg-granulated')
    const o = tx(FIELD, (d, ctx) => createOrder(d, ctx, { customer: { kind: 'person', id: db.people[0].id }, orderDate: today, lines: [{ itemId: 'itm-fg-granulated', quantity: 50, unitPriceKes: 50 }], deliveryNotes: '' }, { confirm: true }))
    expect(available('itm-fg-granulated')).toBeCloseTo(before - 50)
    tx(FIELD, (d, ctx) => cancelOrder(d, ctx, o.id, 'Customer postponed'))
    expect(db.orders.find((x) => x.id === o.id)!.status).toBe('cancelled')
    expect(available('itm-fg-granulated')).toBeCloseTo(before)
  })

  it('20–21. a beneficiary distribution reduces stock but creates no sale or revenue', () => {
    const jane = db.people.find((p) => p.fullName === 'Jane Wanjiku')!
    const lot = allLotViews(db).find((v) => v.item.id === 'itm-fg-foliar' && v.available >= 2)!
    const range = { from: addDaysKey(today, -1), to: today }
    const salesBefore = flowReport(db, range).totals.salesValue
    const ordersBefore = db.orders.length
    const paymentsBefore = db.payments.length
    const availBefore = available('itm-fg-foliar')
    const dst = tx(FIELD, (d, ctx) => recordDistribution(d, ctx, { personId: jane.id, programmeId: 'prg-soil', date: today, lines: [{ itemId: 'itm-fg-foliar', lotId: lot.lot.id, quantity: 2 }], ackMethod: 'signature', receivedBy: 'Jane Wanjiku', acknowledged: true, notes: '' }))
    expect(dst.ref).toMatch(/^GRI-DST-/)
    expect(available('itm-fg-foliar')).toBeCloseTo(availBefore - 2)
    expect(db.orders.length).toBe(ordersBefore)
    expect(db.payments.length).toBe(paymentsBefore)
    const after = flowReport(db, range)
    expect(after.totals.salesValue).toBe(salesBefore)
    expect(after.totals.distributedL).toBeGreaterThanOrEqual(2)
  })

  it('requires acknowledgement and an eligible beneficiary', () => {
    const farmerOnly = db.people.find((p) => p.roles.includes('farmer') && !p.roles.includes('beneficiary'))!
    const lot = allLotViews(db).find((v) => v.item.category === 'finished' && v.available > 1)!
    expect(() => tx(FIELD, (d, ctx) => recordDistribution(d, ctx, { personId: farmerOnly.id, programmeId: 'prg-soil', date: today, lines: [{ itemId: lot.item.id, lotId: lot.lot.id, quantity: 1 }], ackMethod: 'signature', receivedBy: 'X Y', acknowledged: true, notes: '' }))).toThrow(ValidationError)
  })
})

describe('Stock control and reporting', () => {
  it('transfers keep traceability and write-offs only apply after approval', () => {
    const v = allLotViews(db).find((x) => x.item.id === 'itm-fg-granulated' && x.available > 10)!
    const dest = db.locations.find((l) => l.id !== v.lot.locationId)!.id
    tx(STORES, (d, ctx) => transferStock(d, ctx, { lotId: v.lot.id, quantity: 10, toLocationId: dest, notes: '' }))
    const child = db.lots.find((l) => l.origin.kind === 'transfer' && l.origin.parentLotId === v.lot.id && l.locationId === dest)!
    expect(lotView(db, child.id).onHand).toBe(10)

    const before = lotView(db, child.id).onHand
    const adj = tx(STORES, (d, ctx) => requestWriteOff(d, ctx, { lotId: child.id, quantity: 4, type: 'damage', reason: 'Torn bags' }))
    expect(lotView(db, child.id).onHand).toBe(before)
    expect(() => tx(STORES, (d, ctx) => decideAdjustment(d, ctx, adj.id, true, ''))).toThrow(PermissionError)
    tx('usr-mgmt', (d, ctx) => decideAdjustment(d, ctx, adj.id, true, 'Checked'))
    expect(lotView(db, child.id).onHand).toBe(before - 4)
    expect(db.movements.some((m) => m.relatedId === adj.id && m.type === 'damage')).toBe(true)
  })

  it('22. cross-module report connects waste → production → sales → distribution and every item reconciles', () => {
    const range = { from: addDaysKey(today, -365), to: today }
    const f = flowReport(db, range)
    expect(f.waste.acceptedKg).toBeGreaterThan(0)
    expect(f.waste.consumedKg).toBeGreaterThan(0)
    expect(f.totals.producedKg + f.totals.producedL).toBeGreaterThan(0)
    expect(f.totals.soldKg + f.totals.soldL).toBeGreaterThan(0)
    expect(f.totals.distributedKg + f.totals.distributedL).toBeGreaterThan(0)
    expect(f.totals.salesValue).toBeGreaterThan(0)
    for (const r of stockReconciliation(db, range)) expect(r.check).toBe(0)
    for (const b of lotBalances(db).values()) expect(b).toBeGreaterThanOrEqual(0)
  })

  it('permissions are enforced in the service layer, not just the UI', () => {
    expect(() => tx(QC, (d, ctx) => createSource(d, ctx, { name: 'Nope', type: 'market', organisationName: '', contactName: 'A B', contactPhone: '0722 000 111', location: 'X', county: 'Nakuru', wasteItemId: 'itm-rw-fruitveg', arrangement: 'weekly', notes: '' }))).toThrow(PermissionError)
  })

  it('business rule failures change nothing (atomic transactions)', () => {
    const snapshot = db
    expect(() => tx(STORES, (d, ctx) => { receiveLoadInside(d, ctx); throw new BusinessRuleError('boom') })).toThrow(BusinessRuleError)
    expect(db).toBe(snapshot)
  })
})

function receiveLoadInside(d: Database, ctx: TxContext) {
  receiveWaste(d, ctx, { sourceId: d.wasteSources[0].id, wasteItemId: 'itm-rw-fruitveg', vehicleReg: 'KDA 123B', grossKg: 1500, tareKg: 1000, acceptedKg: 500, rejectedKg: 0, contamination: 'none', rejectionReason: '', receivedAt: ctx.now, locationId: 'loc-receiving', notes: '' })
}

describe('Persistence and reset', () => {
  it('23. data survives a save/load round trip through the persistence adapter', () => {
    const adapter = new MemoryAdapter()
    receiveLoad(321, 0)
    adapter.save(db)
    const loaded = adapter.load()!
    expect(loaded.receptions.length).toBe(db.receptions.length)
    expect(JSON.stringify(loaded)).toBe(JSON.stringify(db))
  })

  it('24. reset restores the original demonstration scenario', () => {
    const original = createSeedDatabase(NOW)
    receiveLoad(250, 0)
    expect(db.receptions.length).toBe(original.receptions.length + 1)
    const reset = createSeedDatabase(NOW)
    expect(reset.receptions.length).toBe(original.receptions.length)
    expect(reset.people.map((p) => p.fullName)).toEqual(original.people.map((p) => p.fullName))
    expect(reset.collections.filter((c) => c.status === 'collected').length).toBeGreaterThan(0)
  })
})
