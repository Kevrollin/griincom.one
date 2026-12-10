/**
 * The single stock ledger.
 *
 * Lot balances are never stored: they are always derived from validated stock
 * movements. Reservations are derived from active order allocations. Every
 * change to stock therefore leaves a movement with a reference, a user and a
 * related transaction.
 */
import type {
  Database,
  ID,
  Item,
  LotOrigin,
  LotStatus,
  MovementType,
  RelatedType,
  StockLot,
  StockMovement,
  TxContext,
} from '@/types'
import { uid } from '@/utils/id'
import { round } from '@/utils/format'
import { BusinessRuleError } from './errors'
import { must, nextRef } from './core'

// ─── Derived balances ───────────────────────────────────────────────────────

export function lotBalances(db: Pick<Database, 'movements'>): Map<ID, number> {
  const m = new Map<ID, number>()
  for (const mv of db.movements) m.set(mv.lotId, round((m.get(mv.lotId) ?? 0) + mv.quantity))
  return m
}

/** Quantity reserved per lot by open customer orders (allocated but not yet dispatched). */
export function lotReservations(db: Pick<Database, 'orders'>): Map<ID, number> {
  const m = new Map<ID, number>()
  for (const o of db.orders) {
    if (o.status === 'cancelled' || o.status === 'draft') continue
    for (const line of o.lines) {
      for (const a of line.allocations) {
        const open = round(a.quantity - a.dispatched)
        if (open > 0) m.set(a.lotId, round((m.get(a.lotId) ?? 0) + open))
      }
    }
  }
  return m
}

export interface LotView {
  lot: StockLot
  item: Item
  onHand: number
  reserved: number
  /** Quantity free to use: on hand minus reservations, and only for released (available) lots. */
  available: number
}

export function lotView(db: Database, lotId: ID, balances = lotBalances(db), reservations = lotReservations(db)): LotView {
  const lot = must(db.lots.find((l) => l.id === lotId), 'Stock lot')
  const item = must(db.items.find((i) => i.id === lot.itemId), 'Item')
  const onHand = balances.get(lot.id) ?? 0
  const reserved = reservations.get(lot.id) ?? 0
  const available = lot.status === 'available' ? Math.max(0, round(onHand - reserved)) : 0
  return { lot, item, onHand, reserved, available }
}

export function allLotViews(db: Database): LotView[] {
  const balances = lotBalances(db)
  const reservations = lotReservations(db)
  return db.lots.map((l) => lotView(db, l.id, balances, reservations))
}

export interface ItemStock {
  item: Item
  onHand: number
  available: number
  reserved: number
  quarantined: number
  rejected: number
  lots: LotView[]
  belowMin: boolean
}

export function itemStockSummary(db: Database, views: LotView[] = allLotViews(db)): Map<ID, ItemStock> {
  const map = new Map<ID, ItemStock>()
  for (const item of db.items) {
    map.set(item.id, { item, onHand: 0, available: 0, reserved: 0, quarantined: 0, rejected: 0, lots: [], belowMin: false })
  }
  for (const v of views) {
    const s = map.get(v.item.id)
    if (!s) continue
    s.onHand = round(s.onHand + v.onHand)
    s.reserved = round(s.reserved + v.reserved)
    s.available = round(s.available + v.available)
    if (v.lot.status === 'quarantined') s.quarantined = round(s.quarantined + v.onHand)
    if (v.lot.status === 'rejected') s.rejected = round(s.rejected + v.onHand)
    if (v.onHand > 0 || v.reserved > 0) s.lots.push(v)
  }
  for (const s of map.values()) {
    s.lots.sort((a, b) => a.lot.receivedAt.localeCompare(b.lot.receivedAt))
    s.belowMin = s.item.minStock > 0 && s.available < s.item.minStock
  }
  return map
}

/** Follow transfer links back to the original lot (reception, production or purchase). */
export function rootLot(db: Database, lotId: ID): StockLot {
  let lot = must(db.lots.find((l) => l.id === lotId), 'Stock lot')
  let guard = 0
  while (lot.origin.kind === 'transfer' && guard++ < 20) {
    const parentId: ID = lot.origin.parentLotId
    const parent = db.lots.find((l) => l.id === parentId)
    if (!parent) break
    lot = parent
  }
  return lot
}

export function rootOrigin(db: Database, lotId: ID): LotOrigin {
  return rootLot(db, lotId).origin
}

// ─── Writes (only call inside a transaction) ────────────────────────────────

const LOT_PREFIX: Record<Item['category'], string> = {
  raw_waste: 'LOT-RW',
  raw_material: 'LOT-RM',
  wip: 'LOT-WP',
  finished: 'LOT-FG',
  packaging: 'LOT-PK',
  supply: 'LOT-SP',
}

export function createLot(
  db: Database,
  ctx: TxContext,
  input: { itemId: ID; locationId: ID; status: LotStatus; origin: LotOrigin; expiryDate?: string; receivedAt?: string; code?: string },
): StockLot {
  const item = must(db.items.find((i) => i.id === input.itemId), 'Item')
  must(db.locations.find((l) => l.id === input.locationId), 'Stock location')
  const lot: StockLot = {
    id: uid(),
    code: input.code ?? nextRef(db, LOT_PREFIX[item.category], ctx),
    itemId: item.id,
    locationId: input.locationId,
    status: input.status,
    origin: input.origin,
    receivedAt: input.receivedAt ?? ctx.now,
    expiryDate: input.expiryDate,
    createdAt: ctx.now,
  }
  db.lots.push(lot)
  return lot
}

export function addMovement(
  db: Database,
  ctx: TxContext,
  input: {
    type: MovementType
    lotId: ID
    quantity: number
    relatedType: RelatedType
    relatedId: ID
    fromLocationId?: ID
    toLocationId?: ID
    counterparty?: string
    notes?: string
    reversalOf?: ID
  },
): StockMovement {
  const lot = must(db.lots.find((l) => l.id === input.lotId), 'Stock lot')
  const qty = round(input.quantity)
  if (!Number.isFinite(qty) || qty === 0) throw new BusinessRuleError('A stock movement must have a non-zero quantity.')
  if (qty < 0) {
    const balance = lotBalances(db).get(lot.id) ?? 0
    if (round(balance + qty) < 0) {
      const item = db.items.find((i) => i.id === lot.itemId)
      throw new BusinessRuleError(
        `Lot ${lot.code} only has ${balance} ${item?.unit ?? ''} on hand; cannot remove ${Math.abs(qty)}.`,
      )
    }
  }
  const mv: StockMovement = {
    id: uid(),
    ref: nextRef(db, 'GRI-MOV', ctx, { pad: 5 }),
    at: ctx.now,
    type: input.type,
    itemId: lot.itemId,
    lotId: lot.id,
    quantity: qty,
    fromLocationId: input.fromLocationId,
    toLocationId: input.toLocationId,
    userId: ctx.userId,
    relatedType: input.relatedType,
    relatedId: input.relatedId,
    counterparty: input.counterparty,
    notes: input.notes ?? '',
    reversalOf: input.reversalOf,
  }
  db.movements.push(mv)
  return mv
}

/** Validate that `quantity` can be taken from a lot's free (unreserved, released) stock. */
export function assertAvailable(db: Database, lotId: ID, quantity: number, purpose: string) {
  const v = lotView(db, lotId)
  if (v.lot.status !== 'available') {
    throw new BusinessRuleError(
      `Lot ${v.lot.code} is ${v.lot.status === 'quarantined' ? 'awaiting quality approval' : 'rejected'} and cannot be used for ${purpose}.`,
    )
  }
  if (quantity <= 0) throw new BusinessRuleError('Quantity must be greater than zero.')
  if (round(quantity) > v.available) {
    throw new BusinessRuleError(
      `Only ${v.available} ${v.item.unit} of ${v.item.name} is available in lot ${v.lot.code}${v.reserved > 0 ? ` (${v.reserved} ${v.item.unit} is reserved for orders)` : ''}.`,
    )
  }
}

/** Allocate a quantity across available lots of an item, oldest first (FIFO). */
export function allocateFifo(db: Database, itemId: ID, quantity: number, preferredLotId?: ID): { lotId: ID; quantity: number }[] {
  const views = allLotViews(db)
    .filter((v) => v.item.id === itemId && v.available > 0)
    .sort((a, b) => {
      if (preferredLotId) {
        if (a.lot.id === preferredLotId) return -1
        if (b.lot.id === preferredLotId) return 1
      }
      return a.lot.receivedAt.localeCompare(b.lot.receivedAt)
    })
  const total = round(views.reduce((s, v) => s + v.available, 0))
  if (round(quantity) > total) {
    const item = db.items.find((i) => i.id === itemId)
    throw new BusinessRuleError(`Only ${total} ${item?.unit ?? ''} of ${item?.name ?? 'this item'} is available.`)
  }
  let remaining = round(quantity)
  const out: { lotId: ID; quantity: number }[] = []
  for (const v of views) {
    if (remaining <= 0) break
    const take = Math.min(v.available, remaining)
    out.push({ lotId: v.lot.id, quantity: round(take) })
    remaining = round(remaining - take)
  }
  return out
}
