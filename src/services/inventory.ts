/**
 * Stock control: receiving purchased materials, transfers between locations,
 * stocktakes and write-offs. Adjustments need approval and always create a
 * ledger movement — stock is never edited directly.
 */
import type { Database, ID, Item, StockAdjustment, TxContext } from '@/types'
import { uid } from '@/utils/id'
import { round } from '@/utils/format'
import { assertValid, BusinessRuleError } from './errors'
import { logActivity, must, nextRef, notify, requirePermission } from './core'
import { addMovement, assertAvailable, createLot, lotView } from './stock'

export interface PurchaseReceiptInput {
  itemId: ID
  quantity: number
  locationId: ID
  supplier: string
  reference: string
  expiryDate?: string
  notes: string
}

export function receivePurchase(db: Database, ctx: TxContext, input: PurchaseReceiptInput) {
  requirePermission(db, ctx, 'stock.receive')
  const item = db.items.find((i) => i.id === input.itemId)
  assertValid({
    itemId: !item ? 'Choose the material.' : item.category === 'finished' ? 'Finished products enter stock through production and quality approval.' : item.category === 'raw_waste' ? 'Organic waste is received through Waste › Receive Waste so it is weighed and traced to its source.' : undefined,
    quantity: !(input.quantity > 0) ? 'Enter the quantity received.' : undefined,
    locationId: !db.locations.some((l) => l.id === input.locationId) ? 'Choose where it is stored.' : undefined,
    supplier: input.supplier.trim().length < 2 ? 'Who supplied it?' : undefined,
  })
  const grn = nextRef(db, 'GRI-GRN', ctx)
  const lot = createLot(db, ctx, {
    itemId: item!.id,
    locationId: input.locationId,
    status: 'available',
    origin: { kind: 'purchase', supplier: input.supplier.trim(), reference: input.reference.trim() || grn },
    expiryDate: input.expiryDate || undefined,
  })
  addMovement(db, ctx, {
    type: 'receiving',
    lotId: lot.id,
    quantity: round(input.quantity),
    relatedType: 'purchase',
    relatedId: lot.id,
    toLocationId: input.locationId,
    counterparty: input.supplier.trim(),
    notes: `${grn}${input.reference ? ` · supplier ref ${input.reference}` : ''}${input.notes ? ` · ${input.notes}` : ''}`,
  })
  logActivity(db, ctx, { action: 'purchase_received', entityType: 'lot', entityId: lot.id, summary: `Received ${input.quantity} ${item!.unit} ${item!.name} from ${input.supplier} into lot ${lot.code} (${grn})` })
  return lot
}

export interface TransferInput {
  lotId: ID
  quantity: number
  toLocationId: ID
  notes: string
}

/** Moves part (or all) of a lot to another location as a traceable child lot. */
export function transferStock(db: Database, ctx: TxContext, input: TransferInput) {
  requirePermission(db, ctx, 'stock.transfer')
  const v = lotView(db, input.lotId)
  assertValid({
    toLocationId: !db.locations.some((l) => l.id === input.toLocationId) ? 'Choose the destination.' : input.toLocationId === v.lot.locationId ? 'Choose a different location.' : undefined,
    quantity: !(input.quantity > 0) ? 'Enter the quantity to move.' : undefined,
  })
  assertAvailable(db, input.lotId, input.quantity, 'transfer')
  const ref = nextRef(db, 'GRI-TRF', ctx)
  const child = createLot(db, ctx, {
    itemId: v.item.id,
    locationId: input.toLocationId,
    status: v.lot.status,
    origin: { kind: 'transfer', parentLotId: v.lot.id },
    expiryDate: v.lot.expiryDate,
    receivedAt: v.lot.receivedAt,
    code: `${v.lot.code}-${String.fromCharCode(65 + db.lots.filter((l) => l.origin.kind === 'transfer' && l.origin.parentLotId === v.lot.id).length)}`,
  })
  const from = db.locations.find((l) => l.id === v.lot.locationId)
  const to = db.locations.find((l) => l.id === input.toLocationId)
  addMovement(db, ctx, {
    type: 'transfer_out', lotId: v.lot.id, quantity: -input.quantity, relatedType: 'transfer', relatedId: child.id,
    fromLocationId: v.lot.locationId, toLocationId: input.toLocationId, counterparty: to?.name, notes: `${ref}${input.notes ? ` · ${input.notes}` : ''}`,
  })
  addMovement(db, ctx, {
    type: 'transfer_in', lotId: child.id, quantity: input.quantity, relatedType: 'transfer', relatedId: child.id,
    fromLocationId: v.lot.locationId, toLocationId: input.toLocationId, counterparty: from?.name, notes: `${ref}${input.notes ? ` · ${input.notes}` : ''}`,
  })
  logActivity(db, ctx, { action: 'stock_transferred', entityType: 'lot', entityId: child.id, summary: `Moved ${input.quantity} ${v.item.unit} ${v.item.name} from ${from?.name} to ${to?.name} (${ref})` })
  return child
}

// ─── Stocktake & adjustments ────────────────────────────────────────────────

export interface CountInput {
  lotId: ID
  physicalQty: number
  reason: string
  movementType?: StockAdjustment['movementType']
}

export function recordStockCount(db: Database, ctx: TxContext, counts: CountInput[]): StockAdjustment[] {
  requirePermission(db, ctx, 'stock.count')
  const created: StockAdjustment[] = []
  const errors: string[] = []
  for (const c of counts) {
    const v = lotView(db, c.lotId)
    if (!(c.physicalQty >= 0)) errors.push(`${v.lot.code}: physical count cannot be negative.`)
    const diff = round(c.physicalQty - v.onHand)
    if (diff !== 0 && c.reason.trim().length < 3) errors.push(`${v.lot.code}: explain the difference of ${diff} ${v.item.unit}.`)
    if (db.adjustments.some((a) => a.lotId === c.lotId && a.status === 'pending')) errors.push(`${v.lot.code} already has an adjustment waiting for approval.`)
  }
  assertValid({ counts: counts.length === 0 ? 'Enter at least one count.' : errors.length ? errors.join(' ') : undefined })
  for (const c of counts) {
    const v = lotView(db, c.lotId)
    const diff = round(c.physicalQty - v.onHand)
    if (diff === 0) continue
    const adj: StockAdjustment = {
      id: uid(),
      ref: nextRef(db, 'GRI-ADJ', ctx),
      lotId: v.lot.id,
      itemId: v.item.id,
      recordedQty: v.onHand,
      physicalQty: round(c.physicalQty),
      difference: diff,
      reason: c.reason.trim(),
      movementType: c.movementType ?? 'adjustment',
      countedBy: ctx.userId,
      countedAt: ctx.now,
      status: 'pending',
    }
    db.adjustments.push(adj)
    created.push(adj)
    logActivity(db, ctx, { action: 'stock_counted', entityType: 'adjustment', entityId: adj.id, summary: `${adj.ref}: ${v.lot.code} counted ${adj.physicalQty} vs ${adj.recordedQty} ${v.item.unit} on record — awaiting approval` })
  }
  if (created.length) {
    notify(db, ctx, { title: 'Stock adjustments need approval', body: `${created.length} count difference${created.length === 1 ? '' : 's'} recorded.`, link: '/inventory/stocktake', kind: 'action' })
  }
  return created
}

export function requestWriteOff(db: Database, ctx: TxContext, input: { lotId: ID; quantity: number; type: 'damage' | 'expiry'; reason: string }) {
  requirePermission(db, ctx, 'stock.count')
  const v = lotView(db, input.lotId)
  const free = v.lot.status === 'available' ? v.available : v.onHand
  assertValid({
    quantity: !(input.quantity > 0) ? 'Enter the quantity to write off.' : input.quantity > free ? `Only ${free} ${v.item.unit} can be written off from this lot${v.reserved ? ' (the rest is reserved)' : ''}.` : undefined,
    reason: input.reason.trim().length < 3 ? 'Describe what happened.' : undefined,
  })
  return recordStockCount(db, ctx, [{ lotId: input.lotId, physicalQty: round(v.onHand - input.quantity), reason: input.reason, movementType: input.type }])[0]
}

export function decideAdjustment(db: Database, ctx: TxContext, id: ID, approve: boolean, note: string) {
  requirePermission(db, ctx, 'stock.approveAdjustments')
  const adj = must(db.adjustments.find((a) => a.id === id), 'Adjustment')
  if (adj.status !== 'pending') throw new BusinessRuleError(`${adj.ref} has already been ${adj.status}.`)
  adj.status = approve ? 'approved' : 'rejected'
  adj.decidedBy = ctx.userId
  adj.decidedAt = ctx.now
  adj.decisionNote = note.trim()
  const v = lotView(db, adj.lotId)
  if (approve) {
    if (adj.difference < 0 && round(v.onHand + adj.difference) < 0) {
      throw new BusinessRuleError(`Lot ${v.lot.code} now holds ${v.onHand} ${v.item.unit}; this adjustment would make it negative. Recount the lot.`)
    }
    const mv = addMovement(db, ctx, {
      type: adj.movementType,
      lotId: adj.lotId,
      quantity: adj.difference,
      relatedType: adj.movementType === 'adjustment' ? 'adjustment' : 'writeoff',
      relatedId: adj.id,
      fromLocationId: adj.difference < 0 ? v.lot.locationId : undefined,
      toLocationId: adj.difference > 0 ? v.lot.locationId : undefined,
      counterparty: 'Stocktake',
      notes: `${adj.ref}: ${adj.reason}`,
    })
    adj.movementId = mv.id
  }
  logActivity(db, ctx, {
    action: approve ? 'adjustment_approved' : 'adjustment_rejected',
    entityType: 'adjustment',
    entityId: adj.id,
    summary: `${adj.ref} ${approve ? 'approved' : 'rejected'}: ${adj.difference > 0 ? '+' : ''}${adj.difference} ${v.item.unit} on ${v.lot.code}`,
  })
}

// ─── Item settings ──────────────────────────────────────────────────────────

export function setMinStock(db: Database, ctx: TxContext, itemId: ID, minStock: number) {
  requirePermission(db, ctx, 'stock.count')
  const item = must(db.items.find((i) => i.id === itemId), 'Item')
  assertValid({ minStock: !(minStock >= 0) ? 'Minimum stock cannot be negative.' : undefined })
  const before = item.minStock
  item.minStock = round(minStock)
  logActivity(db, ctx, { action: 'min_stock_set', entityType: 'item', entityId: itemId, summary: `Minimum stock for ${item.name} changed from ${before} to ${item.minStock} ${item.unit}` })
}

export interface ItemInput {
  name: string
  sku: string
  category: Item['category']
  unit: Item['unit']
  minStock: number
  defaultLocationId: ID
  notes: string
  product?: Item['product']
}

export function upsertItem(db: Database, ctx: TxContext, id: ID | null, input: ItemInput): Item {
  requirePermission(db, ctx, 'settings.manage')
  const dupSku = db.items.find((i) => i.sku.toLowerCase() === input.sku.trim().toLowerCase() && i.id !== id)
  assertValid({
    name: input.name.trim().length < 2 ? 'Enter a name.' : undefined,
    sku: input.sku.trim().length < 2 ? 'Enter a SKU / code.' : dupSku ? `SKU already used by ${dupSku.name}.` : undefined,
    minStock: !(input.minStock >= 0) ? 'Minimum stock cannot be negative.' : undefined,
    demoPriceKes: input.product && !(input.product.demoPriceKes >= 0) ? 'Price cannot be negative.' : undefined,
  })
  if (id) {
    const item = must(db.items.find((i) => i.id === id), 'Item')
    const hasStock = db.movements.some((m) => m.itemId === id)
    if (hasStock && item.unit !== input.unit) throw new BusinessRuleError('The unit cannot change once stock has been recorded for this item.')
    Object.assign(item, { ...input, name: input.name.trim(), sku: input.sku.trim().toUpperCase() })
    logActivity(db, ctx, { action: 'item_updated', entityType: 'item', entityId: id, summary: `Updated ${item.name}` })
    return item
  }
  const item: Item = { id: uid(), ...input, name: input.name.trim(), sku: input.sku.trim().toUpperCase() }
  db.items.push(item)
  logActivity(db, ctx, { action: 'item_created', entityType: 'item', entityId: item.id, summary: `Added ${item.name} to the catalogue` })
  return item
}
