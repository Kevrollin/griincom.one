/**
 * Derived figures for dashboards and reports. Nothing here is stored or
 * hard-coded: every number is calculated from the records in the database.
 */
import type { Database, ID, Item, Person } from '@/types'
import { round } from '@/utils/format'
import { inRange, monthKey, nairobiDateKey, weekKey, addDaysKey } from '@/utils/dates'
import { itemStockSummary, rootOrigin } from './stock'
import { batchMetrics } from './production'
import { orderPaid, orderTotal } from './orders'

export interface DateRange {
  from?: string
  to?: string
}

const dk = (iso: string) => nairobiDateKey(iso)

// ─── Waste ──────────────────────────────────────────────────────────────────

export function wasteSummary(db: Database, range: DateRange = {}) {
  const receptions = db.receptions.filter((r) => inRange(dk(r.receivedAt), range.from, range.to))
  const netKg = round(receptions.reduce((s, r) => s + r.netKg, 0))
  const acceptedKg = round(receptions.reduce((s, r) => s + r.acceptedKg, 0))
  const rejectedKg = round(receptions.reduce((s, r) => s + r.rejectedKg, 0))
  const rawItemIds = new Set(db.items.filter((i) => i.category === 'raw_waste').map((i) => i.id))
  const consumedKg = round(
    -db.movements
      .filter((m) => rawItemIds.has(m.itemId) && (m.type === 'production_consumption' || m.type === 'return') && inRange(dk(m.at), range.from, range.to))
      .reduce((s, m) => s + m.quantity, 0),
  )
  const stock = itemStockSummary(db)
  const rawAvailableKg = round([...stock.values()].filter((s) => s.item.category === 'raw_waste').reduce((s, x) => s + x.available, 0))
  const collections = db.collections.filter((c) => inRange(c.actualDate ?? c.plannedDate, range.from, range.to))
  const pending = db.collections.filter((c) => ['scheduled', 'assigned', 'in_progress', 'collected'].includes(c.status))
  const awaitingReception = db.collections.filter((c) => c.status === 'collected')
  const received = collections.filter((c) => c.status === 'received')
  const onTime = received.filter((c) => (c.actualDate ?? c.plannedDate) <= c.plannedDate).length
  const today = nairobiDateKey(new Date())
  const overdue = db.collections.filter((c) => ['scheduled', 'assigned'].includes(c.status) && c.plannedDate < today)
  const closed = collections.filter((c) => c.status === 'received' || c.status === 'cancelled')
  return {
    receptions: receptions.length,
    netKg,
    acceptedKg,
    rejectedKg,
    contaminationPct: netKg > 0 ? round((rejectedKg / netKg) * 100, 1) : 0,
    consumedKg,
    rawAvailableKg,
    collections: collections.length,
    pending: pending.length,
    awaitingReception: awaitingReception.length,
    awaitingReceptionKg: round(awaitingReception.reduce((s, c) => s + (c.collectedQtyKg ?? c.expectedQtyKg), 0)),
    onTimePct: received.length ? round((onTime / received.length) * 100, 0) : null,
    completionPct: closed.length ? round((received.length / closed.length) * 100, 0) : null,
    overdue: overdue.length,
  }
}

export type Granularity = 'day' | 'week' | 'month'

export function bucketKey(dateKey: string, g: Granularity) {
  return g === 'day' ? dateKey : g === 'week' ? weekKey(dateKey) : monthKey(dateKey)
}

/** Continuous list of bucket keys covering the range so charts have no gaps. */
export function bucketRange(from: string, to: string, g: Granularity): string[] {
  const keys: string[] = []
  let cur = bucketKey(from, g)
  const end = bucketKey(to, g)
  let guard = 0
  while (cur <= end && guard++ < 400) {
    keys.push(cur)
    cur = g === 'day' ? addDaysKey(cur, 1) : g === 'week' ? addDaysKey(cur, 7) : monthKey(addDaysKey(cur, 32))
  }
  return keys
}

export function wasteTrend(db: Database, range: Required<DateRange>, g: Granularity) {
  const buckets = new Map(bucketRange(range.from, range.to, g).map((k) => [k, { period: k, accepted: 0, rejected: 0, receptions: 0 }]))
  for (const r of db.receptions) {
    const d = dk(r.receivedAt)
    if (!inRange(d, range.from, range.to)) continue
    const b = buckets.get(bucketKey(d, g))
    if (!b) continue
    b.accepted = round(b.accepted + r.acceptedKg)
    b.rejected = round(b.rejected + r.rejectedKg)
    b.receptions++
  }
  return [...buckets.values()]
}

export function wasteBySource(db: Database, range: DateRange = {}) {
  return db.wasteSources
    .map((s) => {
      const rs = db.receptions.filter((r) => r.sourceId === s.id && inRange(dk(r.receivedAt), range.from, range.to))
      const net = round(rs.reduce((a, r) => a + r.netKg, 0))
      const rejected = round(rs.reduce((a, r) => a + r.rejectedKg, 0))
      const cols = db.collections.filter((c) => c.sourceId === s.id && inRange(c.actualDate ?? c.plannedDate, range.from, range.to))
      return {
        source: s,
        receptions: rs.length,
        collections: cols.length,
        netKg: net,
        acceptedKg: round(net - rejected),
        rejectedKg: rejected,
        contaminationPct: net > 0 ? round((rejected / net) * 100, 1) : 0,
        lastReceived: rs.map((r) => r.receivedAt).sort().at(-1),
      }
    })
    .sort((a, b) => b.netKg - a.netKg)
}

export function wasteByLocation(db: Database, range: DateRange = {}) {
  const map = new Map<string, { location: string; netKg: number; acceptedKg: number; rejectedKg: number; sources: Set<ID> }>()
  for (const row of wasteBySource(db, range)) {
    const key = row.source.location.split(',').pop()?.trim() || row.source.location
    const e = map.get(key) ?? { location: key, netKg: 0, acceptedKg: 0, rejectedKg: 0, sources: new Set<ID>() }
    e.netKg = round(e.netKg + row.netKg)
    e.acceptedKg = round(e.acceptedKg + row.acceptedKg)
    e.rejectedKg = round(e.rejectedKg + row.rejectedKg)
    if (row.netKg > 0) e.sources.add(row.source.id)
    map.set(key, e)
  }
  return [...map.values()].map((e) => ({ ...e, sources: e.sources.size })).sort((a, b) => b.netKg - a.netKg)
}

/** Raw material consumed in production, traced back to the waste source of each lot. */
export function consumptionBySource(db: Database, range: DateRange = {}) {
  const map = new Map<string, { key: string; label: string; kind: 'source' | 'purchase'; consumedKg: number; batches: Set<ID> }>()
  for (const m of db.movements) {
    if (m.type !== 'production_consumption' && !(m.type === 'return' && m.relatedType === 'batch')) continue
    if (!inRange(dk(m.at), range.from, range.to)) continue
    const item = db.items.find((i) => i.id === m.itemId)
    if (!item || item.unit !== 'kg') continue
    const origin = rootOrigin(db, m.lotId)
    let key = 'other'
    let label = 'Other'
    let kind: 'source' | 'purchase' = 'purchase'
    if (origin.kind === 'reception') {
      const s = db.wasteSources.find((x) => x.id === origin.sourceId)
      key = origin.sourceId
      label = s?.name ?? 'Unknown source'
      kind = 'source'
    } else if (origin.kind === 'purchase') {
      key = `purchase:${item.id}`
      label = `${item.name} (purchased)`
    }
    const e = map.get(key) ?? { key, label, kind, consumedKg: 0, batches: new Set<ID>() }
    e.consumedKg = round(e.consumedKg - m.quantity)
    e.batches.add(m.relatedId)
    map.set(key, e)
  }
  return [...map.values()].map((e) => ({ ...e, batches: e.batches.size })).filter((e) => e.consumedKg > 0).sort((a, b) => b.consumedKg - a.consumedKg)
}

// ─── Production ─────────────────────────────────────────────────────────────

export function productionSummary(db: Database, range: DateRange = {}) {
  const inR = (iso?: string) => !!iso && inRange(dk(iso), range.from, range.to)
  const outputsByProduct = new Map<ID, { item: Item; recorded: number; approved: number; pending: number; rejected: number }>()
  for (const item of db.items.filter((i) => i.category === 'finished')) outputsByProduct.set(item.id, { item, recorded: 0, approved: 0, pending: 0, rejected: 0 })
  let rawConsumedKg = 0
  for (const b of db.batches) {
    for (const i of b.inputs) if (!i.returned && inR(i.at) && db.items.find((x) => x.id === i.itemId)?.unit === 'kg') rawConsumedKg += i.quantity
    if (!inR(b.completedAt)) continue
    for (const o of b.outputs) {
      const e = outputsByProduct.get(o.itemId)
      if (!e) continue
      e.recorded = round(e.recorded + o.quantity)
      if (o.qcStatus === 'approved') e.approved = round(e.approved + o.quantity)
      else if (o.qcStatus === 'rejected') e.rejected = round(e.rejected + o.quantity)
      else e.pending = round(e.pending + o.quantity)
    }
  }
  return {
    active: db.batches.filter((b) => b.status === 'in_progress').length,
    drafts: db.batches.filter((b) => b.status === 'draft').length,
    awaitingQc: db.batches.filter((b) => b.status === 'awaiting_qc').length,
    completed: db.batches.filter((b) => (b.status === 'approved' || b.status === 'rejected') && inR(b.closedAt)).length,
    rawConsumedKg: round(rawConsumedKg),
    outputs: [...outputsByProduct.values()],
  }
}

export function batchReportRows(db: Database, range: DateRange = {}, itemId?: ID) {
  return db.batches
    .filter((b) => (b.startedAt ? inRange(dk(b.startedAt), range.from, range.to) : inRange(b.startDate, range.from, range.to)))
    .filter((b) => !itemId || b.primaryItemId === itemId || b.outputs.some((o) => o.itemId === itemId))
    .map((b) => ({ batch: b, metrics: batchMetrics(db, b) }))
    .sort((a, b) => b.batch.ref.localeCompare(a.batch.ref))
}

export function productionTrend(db: Database, range: Required<DateRange>, g: Granularity) {
  const products = db.items.filter((i) => i.category === 'finished')
  const buckets = new Map(
    bucketRange(range.from, range.to, g).map((k) => [k, { period: k, ...Object.fromEntries(products.map((p) => [p.id, 0])) } as Record<string, number | string>]),
  )
  for (const m of db.movements) {
    if (m.type !== 'production_output') continue
    const d = dk(m.at)
    if (!inRange(d, range.from, range.to)) continue
    const b = buckets.get(bucketKey(d, g))
    if (b) b[m.itemId] = round(Number(b[m.itemId] ?? 0) + m.quantity)
  }
  return [...buckets.values()]
}

// ─── Flow & reconciliation ──────────────────────────────────────────────────

export interface ReconRow {
  item: Item
  opening: number
  receivedOrProduced: number
  consumed: number
  sold: number
  distributed: number
  adjustments: number
  writeOffs: number
  returns: number
  closing: number
  check: number // should be 0: opening + ins − outs − closing
}

export function stockReconciliation(db: Database, range: Required<DateRange>, filter?: (i: Item) => boolean): ReconRow[] {
  const rows = new Map<ID, ReconRow>()
  for (const item of db.items.filter((i) => (filter ? filter(i) : true))) {
    rows.set(item.id, { item, opening: 0, receivedOrProduced: 0, consumed: 0, sold: 0, distributed: 0, adjustments: 0, writeOffs: 0, returns: 0, closing: 0, check: 0 })
  }
  for (const m of db.movements) {
    const r = rows.get(m.itemId)
    if (!r) continue
    const d = dk(m.at)
    if (d < range.from) {
      r.opening = round(r.opening + m.quantity)
      continue
    }
    if (d > range.to) continue
    switch (m.type) {
      case 'receiving':
      case 'production_output':
        r.receivedOrProduced = round(r.receivedOrProduced + m.quantity)
        break
      case 'production_consumption':
        r.consumed = round(r.consumed - m.quantity)
        break
      case 'customer_dispatch':
        r.sold = round(r.sold - m.quantity)
        break
      case 'beneficiary_distribution':
        r.distributed = round(r.distributed - m.quantity)
        break
      case 'adjustment':
        r.adjustments = round(r.adjustments + m.quantity)
        break
      case 'damage':
      case 'expiry':
        r.writeOffs = round(r.writeOffs - m.quantity)
        break
      case 'return':
        r.returns = round(r.returns + m.quantity)
        break
      default:
        break // transfers net to zero within an item
    }
  }
  for (const r of rows.values()) {
    const closing = round(db.movements.filter((m) => m.itemId === r.item.id && dk(m.at) <= range.to).reduce((s, m) => s + m.quantity, 0))
    r.closing = closing
    r.check = round(r.opening + r.receivedOrProduced + r.adjustments + r.returns - r.consumed - r.sold - r.distributed - r.writeOffs - closing)
  }
  return [...rows.values()]
}

export function flowReport(db: Database, range: Required<DateRange>, itemId?: ID) {
  const waste = wasteSummary(db, range)
  const finished = stockReconciliation(db, range, (i) => i.category === 'finished' && (!itemId || i.id === itemId))
  const outputs = productionSummary(db, range).outputs.filter((o) => !itemId || o.item.id === itemId)
  const stock = itemStockSummary(db)
  const salesValue = round(
    db.movements
      .filter((m) => m.type === 'customer_dispatch' && inRange(dk(m.at), range.from, range.to) && (!itemId || m.itemId === itemId))
      .reduce((s, m) => {
        const order = db.orders.find((o) => o.id === m.relatedId)
        const line = order?.lines.find((l) => l.itemId === m.itemId)
        return s + -m.quantity * (line?.unitPriceKes ?? 0)
      }, 0),
  )
  const paymentsVerified = round(
    db.payments.filter((p) => p.status === 'verified' && inRange(dk(p.at), range.from, range.to)).reduce((s, p) => s + p.amountKes, 0),
  )
  const sumUnit = (rows: { item: Item }[], unit: 'kg' | 'L', f: (r: ReconRow) => number) =>
    round((rows as ReconRow[]).filter((r) => r.item.unit === unit).reduce((s, r) => s + f(r), 0))
  return {
    waste,
    finished,
    outputs,
    totals: {
      producedKg: sumUnit(finished, 'kg', (r) => r.receivedOrProduced),
      producedL: sumUnit(finished, 'L', (r) => r.receivedOrProduced),
      approvedKg: round(outputs.filter((o) => o.item.unit === 'kg').reduce((s, o) => s + o.approved, 0)),
      approvedL: round(outputs.filter((o) => o.item.unit === 'L').reduce((s, o) => s + o.approved, 0)),
      soldKg: sumUnit(finished, 'kg', (r) => r.sold),
      soldL: sumUnit(finished, 'L', (r) => r.sold),
      distributedKg: sumUnit(finished, 'kg', (r) => r.distributed),
      distributedL: sumUnit(finished, 'L', (r) => r.distributed),
      closingKg: sumUnit(finished, 'kg', (r) => r.closing),
      closingL: sumUnit(finished, 'L', (r) => r.closing),
      availableNowKg: round([...stock.values()].filter((s) => s.item.category === 'finished' && s.item.unit === 'kg' && (!itemId || s.item.id === itemId)).reduce((a, s) => a + s.available, 0)),
      availableNowL: round([...stock.values()].filter((s) => s.item.category === 'finished' && s.item.unit === 'L' && (!itemId || s.item.id === itemId)).reduce((a, s) => a + s.available, 0)),
      salesValue,
      paymentsVerified,
    },
  }
}

export function salesVsProduction(db: Database, range: Required<DateRange>) {
  const recon = stockReconciliation(db, range, (i) => i.category === 'finished')
  return recon.map((r) => {
    const value = db.movements
      .filter((m) => m.type === 'customer_dispatch' && m.itemId === r.item.id && inRange(dk(m.at), range.from, range.to))
      .reduce((s, m) => {
        const line = db.orders.find((o) => o.id === m.relatedId)?.lines.find((l) => l.itemId === m.itemId)
        return s + -m.quantity * (line?.unitPriceKes ?? 0)
      }, 0)
    return { item: r.item, produced: r.receivedOrProduced, sold: r.sold, distributed: r.distributed, salesValue: round(value), closing: r.closing }
  })
}

export function customerPurchases(db: Database, range: DateRange = {}) {
  const map = new Map<string, { key: string; name: string; kind: 'person' | 'organisation'; id: ID; isFarmer: boolean; orders: number; value: number; paid: number; lastOrder: string }>()
  for (const o of db.orders) {
    if (o.status === 'draft' || o.status === 'cancelled') continue
    if (!inRange(o.orderDate, range.from, range.to)) continue
    const key = `${o.customer.kind}:${o.customer.id}`
    const name = o.customer.kind === 'person' ? db.people.find((p) => p.id === o.customer.id)?.fullName : db.organisations.find((x) => x.id === o.customer.id)?.name
    const e = map.get(key) ?? {
      key, name: name ?? 'Unknown', kind: o.customer.kind, id: o.customer.id,
      isFarmer: o.customer.kind === 'person' && db.farmerProfiles.some((f) => f.personId === o.customer.id), orders: 0, value: 0, paid: 0, lastOrder: o.orderDate,
    }
    e.orders++
    e.value = round(e.value + orderTotal(o))
    e.paid = round(e.paid + orderPaid(db, o.id))
    if (o.orderDate > e.lastOrder) e.lastOrder = o.orderDate
    map.set(key, e)
  }
  return [...map.values()].sort((a, b) => b.value - a.value)
}

export function beneficiarySupport(db: Database, range: DateRange = {}) {
  return db.programmes.map((p) => {
    const ds = db.distributions.filter((d) => d.programmeId === p.id && inRange(d.date, range.from, range.to))
    const byItem = new Map<ID, number>()
    for (const d of ds) for (const l of d.lines) byItem.set(l.itemId, round((byItem.get(l.itemId) ?? 0) + l.quantity))
    return {
      programme: p,
      distributions: ds.length,
      beneficiaries: new Set(ds.map((d) => d.personId)).size,
      enrolled: db.beneficiaryProfiles.filter((b) => b.programmeIds.includes(p.id)).length,
      items: [...byItem.entries()].map(([itemId, qty]) => ({ item: db.items.find((i) => i.id === itemId)!, qty })),
    }
  })
}

// ─── People ─────────────────────────────────────────────────────────────────

export function peopleSummary(db: Database, now = new Date()) {
  const farmers = new Set(db.farmerProfiles.map((f) => f.personId))
  const beneficiaries = new Set(db.beneficiaryProfiles.map((b) => b.personId))
  const customers = new Set(db.people.filter((p) => p.roles.includes('customer')).map((p) => p.id))
  const active = db.people.filter((p) => p.status === 'active' && farmers.has(p.id)).length
  const since = addDaysKey(nairobiDateKey(now), -30)
  const bySubcounty = new Map<string, number>()
  const byCounty = new Map<string, number>()
  for (const p of db.people) {
    if (!farmers.has(p.id)) continue
    bySubcounty.set(p.subcounty || 'Not recorded', (bySubcounty.get(p.subcounty || 'Not recorded') ?? 0) + 1)
    byCounty.set(p.county || 'Not recorded', (byCounty.get(p.county || 'Not recorded') ?? 0) + 1)
  }
  return {
    people: db.people.length,
    farmers: farmers.size,
    activeFarmers: active,
    beneficiaries: beneficiaries.size,
    customers: customers.size,
    farmerCustomers: [...farmers].filter((id) => customers.has(id)).length,
    farmerBeneficiaries: [...farmers].filter((id) => beneficiaries.has(id)).length,
    newLast30: db.people.filter((p) => p.registrationDate >= since).length,
    bySubcounty: [...bySubcounty.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    byCounty: [...byCounty.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
  }
}

export function personHistory(db: Database, person: Person) {
  const orders = db.orders.filter((o) => o.customer.kind === 'person' && o.customer.id === person.id).sort((a, b) => b.orderDate.localeCompare(a.orderDate))
  const payments = db.payments.filter((p) => p.customer.kind === 'person' && p.customer.id === person.id).sort((a, b) => b.at.localeCompare(a.at))
  const distributions = db.distributions.filter((d) => d.personId === person.id).sort((a, b) => b.date.localeCompare(a.date))
  const purchased = orders.filter((o) => ['dispatched', 'completed', 'partially_dispatched'].includes(o.status))
  return {
    orders,
    payments,
    distributions,
    purchaseValue: round(purchased.reduce((s, o) => s + orderTotal(o), 0)),
    paidValue: round(payments.filter((p) => p.status === 'verified').reduce((s, p) => s + p.amountKes, 0)),
    activity: db.activity.filter((a) => a.personIds?.includes(person.id)),
    notes: db.fieldNotes.filter((n) => n.personId === person.id),
  }
}

/** Full chain for a finished-product lot: product lot → batch → input lots → receptions → sources. */
export function traceLot(db: Database, lotId: ID) {
  const lot = db.lots.find((l) => l.id === lotId)
  if (!lot) return null
  const origin = rootOrigin(db, lotId)
  if (origin.kind !== 'production') return { lot, origin, batch: undefined, inputs: [] }
  const batch = db.batches.find((b) => b.id === origin.batchId)
  const inputs = (batch?.inputs ?? []).filter((i) => !i.returned).map((i) => {
    const inLot = db.lots.find((l) => l.id === i.lotId)
    const o = inLot ? rootOrigin(db, inLot.id) : undefined
    const reception = o?.kind === 'reception' ? db.receptions.find((r) => r.id === o.receptionId) : undefined
    const source = o?.kind === 'reception' ? db.wasteSources.find((s) => s.id === o.sourceId) : undefined
    return { input: i, lot: inLot, item: db.items.find((x) => x.id === i.itemId), reception, source, purchase: o?.kind === 'purchase' ? o : undefined }
  })
  return { lot, origin, batch, inputs }
}
