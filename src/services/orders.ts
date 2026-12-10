/**
 * Orders, payments, dispatch and beneficiary distributions — all on the one stock ledger.
 * - Draft orders never touch stock.
 * - Confirmed orders reserve stock (FIFO lot allocation) per the settings workflow.
 * - Dispatch deducts reserved stock with a movement per lot.
 * - Cancelling releases reservations.
 * - Distributions reduce stock but never create sales revenue.
 */
import type {
  AcknowledgementMethod,
  CustomerOrder,
  CustomerRef,
  Database,
  ID,
  OrderStatus,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  ProductDistribution,
  TxContext,
} from '@/types'
import { uid } from '@/utils/id'
import { round } from '@/utils/format'
import { nairobiDateKey } from '@/utils/dates'
import { assertValid, BusinessRuleError } from './errors'
import { logActivity, must, nextRef, notify, requirePermission } from './core'
import { addMovement, allocateFifo, assertAvailable, itemStockSummary, lotView } from './stock'
import { markCustomer, markOrganisationCustomer } from './people'

export function customerName(db: Database, ref: CustomerRef): string {
  if (ref.kind === 'person') return db.people.find((p) => p.id === ref.id)?.fullName ?? 'Unknown customer'
  return db.organisations.find((o) => o.id === ref.id)?.name ?? 'Unknown organisation'
}

export function orderTotal(o: CustomerOrder): number {
  return round(o.lines.reduce((s, l) => s + l.quantity * l.unitPriceKes, 0), 2)
}

export function orderDispatchedValue(o: CustomerOrder): number {
  return round(
    o.lines.reduce((s, l) => s + l.allocations.reduce((a, x) => a + x.dispatched, 0) * l.unitPriceKes, 0),
    2,
  )
}

export function orderPaid(db: Database, orderId: ID): number {
  return round(db.payments.filter((p) => p.orderId === orderId && p.status === 'verified').reduce((s, p) => s + p.amountKes, 0), 2)
}

export function orderPending(db: Database, orderId: ID): number {
  return round(db.payments.filter((p) => p.orderId === orderId && p.status === 'pending').reduce((s, p) => s + p.amountKes, 0), 2)
}

export function lineDispatched(line: CustomerOrder['lines'][number]): number {
  return round(line.allocations.reduce((s, a) => s + a.dispatched, 0))
}

export function lineReserved(line: CustomerOrder['lines'][number]): number {
  return round(line.allocations.reduce((s, a) => s + a.quantity, 0))
}

function setStatus(o: CustomerOrder, status: OrderStatus, ctx: TxContext, note?: string) {
  o.status = status
  o.history.push({ status, at: ctx.now, by: ctx.userId, note })
}

function personIdsOf(ref: CustomerRef): ID[] | undefined {
  return ref.kind === 'person' ? [ref.id] : undefined
}

// ─── Create / edit ──────────────────────────────────────────────────────────

export interface OrderLineInput {
  itemId: ID
  quantity: number
  unitPriceKes: number
}

export interface OrderInput {
  customer: CustomerRef | null
  orderDate: string
  lines: OrderLineInput[]
  deliveryNotes: string
}

export function validateOrderInput(db: Database, input: OrderInput, checkStock: boolean) {
  const lines = input.lines.filter((l) => l.itemId)
  const ids = lines.map((l) => l.itemId)
  const stock = checkStock ? itemStockSummary(db) : undefined
  const lineErrors: string[] = []
  for (const l of lines) {
    const item = db.items.find((i) => i.id === l.itemId)
    if (!item || item.category !== 'finished') lineErrors.push('Only finished products can be ordered.')
    else if (!(l.quantity > 0)) lineErrors.push(`Enter a quantity for ${item.name}.`)
    else if (!(l.unitPriceKes >= 0)) lineErrors.push(`Enter a price for ${item.name}.`)
    else if (stock && l.quantity > (stock.get(item.id)?.available ?? 0)) {
      lineErrors.push(`Only ${stock.get(item.id)?.available ?? 0} ${item.unit} of ${item.name} is available.`)
    }
  }
  const customerExists =
    input.customer &&
    (input.customer.kind === 'person'
      ? db.people.some((p) => p.id === input.customer!.id)
      : db.organisations.some((o) => o.id === input.customer!.id))
  assertValid({
    customer: !input.customer ? 'Choose the customer, or register a new one.' : !customerExists ? 'Customer not found.' : undefined,
    orderDate: !/^\d{4}-\d{2}-\d{2}$/.test(input.orderDate) ? 'Choose the order date.' : undefined,
    lines: lines.length === 0 ? 'Add at least one product.' : new Set(ids).size !== ids.length ? 'Each product should appear once.' : lineErrors.length ? lineErrors.join(' ') : undefined,
  })
}

export function createOrder(db: Database, ctx: TxContext, input: OrderInput, opts: { confirm?: boolean } = {}): CustomerOrder {
  requirePermission(db, ctx, 'orders.manage')
  validateOrderInput(db, input, false)
  const o: CustomerOrder = {
    id: uid(),
    ref: nextRef(db, 'GRI-ORD', ctx),
    customer: input.customer!,
    orderDate: input.orderDate,
    status: 'draft',
    lines: input.lines
      .filter((l) => l.itemId)
      .map((l) => ({ id: uid(), itemId: l.itemId, quantity: round(l.quantity), unitPriceKes: round(l.unitPriceKes, 2), allocations: [] })),
    dispatches: [],
    deliveryNotes: input.deliveryNotes.trim(),
    history: [],
    createdAt: ctx.now,
    createdBy: ctx.userId,
  }
  setStatus(o, 'draft', ctx)
  db.orders.push(o)
  logActivity(db, ctx, {
    action: 'order_created',
    entityType: 'order',
    entityId: o.id,
    summary: `Draft order ${o.ref} for ${customerName(db, o.customer)}`,
    personIds: personIdsOf(o.customer),
  })
  if (opts.confirm) confirmOrder(db, ctx, o.id)
  return o
}

export function updateDraftOrder(db: Database, ctx: TxContext, id: ID, input: OrderInput) {
  requirePermission(db, ctx, 'orders.manage')
  const o = must(db.orders.find((x) => x.id === id), 'Order')
  if (o.status !== 'draft') throw new BusinessRuleError('Only draft orders can be edited.')
  validateOrderInput(db, input, false)
  o.customer = input.customer!
  o.orderDate = input.orderDate
  o.deliveryNotes = input.deliveryNotes.trim()
  o.lines = input.lines
    .filter((l) => l.itemId)
    .map((l) => ({ id: uid(), itemId: l.itemId, quantity: round(l.quantity), unitPriceKes: round(l.unitPriceKes, 2), allocations: [] }))
  logActivity(db, ctx, { action: 'order_updated', entityType: 'order', entityId: id, summary: `Updated draft order ${o.ref}`, personIds: personIdsOf(o.customer) })
}

// ─── Confirm / reserve ──────────────────────────────────────────────────────

function reserve(db: Database, o: CustomerOrder) {
  for (const line of o.lines) {
    const needed = round(line.quantity - lineReserved(line))
    if (needed <= 0) continue
    const alloc = allocateFifo(db, line.itemId, needed)
    for (const a of alloc) {
      const existing = line.allocations.find((x) => x.lotId === a.lotId)
      if (existing) existing.quantity = round(existing.quantity + a.quantity)
      else line.allocations.push({ lotId: a.lotId, quantity: a.quantity, dispatched: 0 })
    }
  }
}

export function confirmOrder(db: Database, ctx: TxContext, id: ID) {
  requirePermission(db, ctx, 'orders.manage')
  const o = must(db.orders.find((x) => x.id === id), 'Order')
  if (o.status !== 'draft') throw new BusinessRuleError(`Order ${o.ref} is already ${o.status.replace('_', ' ')}.`)
  validateOrderInput(db, { customer: o.customer, orderDate: o.orderDate, lines: o.lines, deliveryNotes: o.deliveryNotes }, true)
  setStatus(o, 'confirmed', ctx)
  if (db.settings.reserveOnConfirm) {
    reserve(db, o)
    setStatus(o, 'reserved', ctx, 'Stock reserved automatically on confirmation')
  }
  logActivity(db, ctx, {
    action: 'order_confirmed',
    entityType: 'order',
    entityId: o.id,
    summary: `Confirmed order ${o.ref} for ${customerName(db, o.customer)}${db.settings.reserveOnConfirm ? ' and reserved stock' : ''}`,
    personIds: personIdsOf(o.customer),
  })
  notify(db, ctx, { title: 'Order ready for dispatch', body: `${o.ref} for ${customerName(db, o.customer)} is confirmed.`, link: `/inventory/orders/${o.id}`, kind: 'action' })
}

export function reserveOrder(db: Database, ctx: TxContext, id: ID) {
  requirePermission(db, ctx, 'orders.manage')
  const o = must(db.orders.find((x) => x.id === id), 'Order')
  if (o.status !== 'confirmed') throw new BusinessRuleError('Only confirmed orders can have stock reserved.')
  reserve(db, o)
  setStatus(o, 'reserved', ctx)
  logActivity(db, ctx, { action: 'order_reserved', entityType: 'order', entityId: o.id, summary: `Reserved stock for ${o.ref}`, personIds: personIdsOf(o.customer) })
}

export function cancelOrder(db: Database, ctx: TxContext, id: ID, reason: string) {
  requirePermission(db, ctx, 'orders.manage')
  const o = must(db.orders.find((x) => x.id === id), 'Order')
  if (!['draft', 'confirmed', 'reserved'].includes(o.status)) {
    throw new BusinessRuleError('Orders can only be cancelled before anything is dispatched.')
  }
  assertValid({ reason: reason.trim().length < 3 ? 'Give a short reason for cancelling.' : undefined })
  const released = round(o.lines.reduce((s, l) => s + l.allocations.reduce((a, x) => a + (x.quantity - x.dispatched), 0), 0))
  // Release reservations: keep the allocation history but zero the open quantity.
  for (const l of o.lines) for (const a of l.allocations) a.quantity = a.dispatched
  o.cancelReason = reason.trim()
  setStatus(o, 'cancelled', ctx, reason.trim())
  for (const p of db.payments) if (p.orderId === o.id && p.status === 'pending') p.status = 'failed'
  logActivity(db, ctx, {
    action: 'order_cancelled',
    entityType: 'order',
    entityId: o.id,
    summary: `Cancelled ${o.ref}${released > 0 ? ` and released ${released} units of reserved stock` : ''}: ${reason.trim()}`,
    personIds: personIdsOf(o.customer),
  })
}

// ─── Payments (simulated) ───────────────────────────────────────────────────

export function mockMpesaRef(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789'
  let s = 'T'
  for (let i = 0; i < 9; i++) s += chars[Math.floor(Math.random() * chars.length)]
  return s
}

export interface PaymentInput {
  amountKes: number
  method: PaymentMethod
  transactionRef: string
  status: PaymentStatus
  notes: string
}

function maybeComplete(db: Database, ctx: TxContext, o: CustomerOrder) {
  if (o.status === 'dispatched' && orderPaid(db, o.id) >= orderTotal(o) - 0.5) {
    setStatus(o, 'completed', ctx, 'Fully dispatched and paid')
    logActivity(db, ctx, { action: 'order_completed', entityType: 'order', entityId: o.id, summary: `Order ${o.ref} completed`, personIds: personIdsOf(o.customer) })
  }
}

export function recordPayment(db: Database, ctx: TxContext, orderId: ID, input: PaymentInput): PaymentRecord {
  requirePermission(db, ctx, 'orders.payments')
  const o = must(db.orders.find((x) => x.id === orderId), 'Order')
  if (o.status === 'draft' || o.status === 'cancelled') throw new BusinessRuleError('Confirm the order before recording a payment.')
  const outstanding = round(orderTotal(o) - orderPaid(db, o.id) - orderPending(db, o.id), 2)
  assertValid({
    amountKes: !(input.amountKes > 0) ? 'Enter the amount received.' : input.amountKes > outstanding + 0.5 ? `Only KSh ${outstanding.toLocaleString('en-KE')} is outstanding on this order.` : undefined,
    transactionRef: input.method !== 'cash' && input.transactionRef.trim().length < 4 ? 'Enter the (mock) transaction reference.' : undefined,
  })
  const p: PaymentRecord = {
    id: uid(),
    ref: nextRef(db, 'GRI-PAY', ctx),
    orderId: o.id,
    customer: o.customer,
    amountKes: round(input.amountKes, 2),
    method: input.method,
    transactionRef: input.transactionRef.trim().toUpperCase() || `CASH-${Date.now().toString().slice(-6)}`,
    status: input.status,
    at: ctx.now,
    recordedBy: ctx.userId,
    notes: input.notes.trim(),
  }
  db.payments.push(p)
  if (p.status === 'verified') {
    if (o.customer.kind === 'person') markCustomer(db, ctx, o.customer.id)
    else markOrganisationCustomer(db, o.customer.id)
  }
  logActivity(db, ctx, {
    action: 'payment_recorded',
    entityType: 'payment',
    entityId: p.id,
    summary: `Recorded ${p.status} payment of KSh ${p.amountKes.toLocaleString('en-KE')} for ${o.ref} (simulated ${p.method === 'mpesa' ? 'M-Pesa' : p.method.replace('_', ' ')})`,
    personIds: personIdsOf(o.customer),
  })
  maybeComplete(db, ctx, o)
  return p
}

export function setPaymentStatus(db: Database, ctx: TxContext, paymentId: ID, status: PaymentStatus) {
  requirePermission(db, ctx, 'orders.payments')
  const p = must(db.payments.find((x) => x.id === paymentId), 'Payment')
  if (p.status !== 'pending') throw new BusinessRuleError('Only pending payments can be updated.')
  p.status = status
  const o = must(db.orders.find((x) => x.id === p.orderId), 'Order')
  if (status === 'verified') {
    if (o.customer.kind === 'person') markCustomer(db, ctx, o.customer.id)
    else markOrganisationCustomer(db, o.customer.id)
  }
  logActivity(db, ctx, { action: `payment_${status}`, entityType: 'payment', entityId: p.id, summary: `Payment ${p.ref} marked ${status}`, personIds: personIdsOf(o.customer) })
  maybeComplete(db, ctx, o)
}

// ─── Dispatch ───────────────────────────────────────────────────────────────

export interface DispatchInput {
  lines: { lineId: ID; quantity: number }[]
  vehicleOrMethod: string
  notes: string
}

export function dispatchOrder(db: Database, ctx: TxContext, orderId: ID, input: DispatchInput) {
  requirePermission(db, ctx, 'stock.dispatch')
  const o = must(db.orders.find((x) => x.id === orderId), 'Order')
  if (!['reserved', 'partially_dispatched'].includes(o.status)) {
    throw new BusinessRuleError(o.status === 'confirmed' ? 'Reserve stock for this order before dispatching.' : `Order ${o.ref} cannot be dispatched (${o.status}).`)
  }
  const requested = input.lines.filter((l) => Number(l.quantity) > 0)
  const errors: string[] = []
  for (const r of requested) {
    const line = o.lines.find((l) => l.id === r.lineId)
    if (!line) errors.push('Order line not found.')
    else {
      const open = round(lineReserved(line) - lineDispatched(line))
      if (round(r.quantity) > open) {
        const item = db.items.find((i) => i.id === line.itemId)
        errors.push(`Only ${open} ${item?.unit} of ${item?.name} is reserved and waiting to be dispatched.`)
      }
    }
  }
  assertValid({
    lines: requested.length === 0 ? 'Enter at least one quantity to dispatch.' : errors.length ? errors.join(' ') : undefined,
    vehicleOrMethod: input.vehicleOrMethod.trim().length < 2 ? 'How is it leaving the store? (vehicle, pickup, courier)' : undefined,
  })

  const dispatch = {
    id: uid(),
    ref: nextRef(db, 'GRI-DSP', ctx),
    at: ctx.now,
    by: ctx.userId,
    lines: [] as CustomerOrder['dispatches'][number]['lines'],
    vehicleOrMethod: input.vehicleOrMethod.trim(),
    notes: input.notes.trim(),
  }
  const name = customerName(db, o.customer)
  for (const r of requested) {
    const line = o.lines.find((l) => l.id === r.lineId)!
    let remaining = round(r.quantity)
    for (const a of line.allocations) {
      if (remaining <= 0) break
      const open = round(a.quantity - a.dispatched)
      if (open <= 0) continue
      const take = Math.min(open, remaining)
      const lot = lotView(db, a.lotId)
      const mv = addMovement(db, ctx, {
        type: 'customer_dispatch',
        lotId: a.lotId,
        quantity: -take,
        relatedType: 'order',
        relatedId: o.id,
        fromLocationId: lot.lot.locationId,
        counterparty: name,
        notes: `${dispatch.ref} for ${o.ref}`,
      })
      a.dispatched = round(a.dispatched + take)
      dispatch.lines.push({ lineId: line.id, lotId: a.lotId, quantity: round(take), movementId: mv.id })
      remaining = round(remaining - take)
    }
  }
  o.dispatches.push(dispatch)
  const complete = o.lines.every((l) => lineDispatched(l) >= l.quantity - 0.0005)
  setStatus(o, complete ? 'dispatched' : 'partially_dispatched', ctx)
  if (o.customer.kind === 'person') markCustomer(db, ctx, o.customer.id)
  else markOrganisationCustomer(db, o.customer.id)
  logActivity(db, ctx, {
    action: 'order_dispatched',
    entityType: 'order',
    entityId: o.id,
    summary: `${complete ? 'Dispatched' : 'Partly dispatched'} ${o.ref} to ${name} (${dispatch.ref})`,
    personIds: personIdsOf(o.customer),
  })
  maybeComplete(db, ctx, o)
  return dispatch
}

export function completeOrder(db: Database, ctx: TxContext, orderId: ID) {
  requirePermission(db, ctx, 'orders.manage')
  const o = must(db.orders.find((x) => x.id === orderId), 'Order')
  if (o.status !== 'dispatched') throw new BusinessRuleError('Only fully dispatched orders can be completed.')
  const due = round(orderTotal(o) - orderPaid(db, o.id), 2)
  if (due > 0.5) throw new BusinessRuleError(`KSh ${due.toLocaleString('en-KE')} is still unpaid. Record and verify payment first.`)
  maybeComplete(db, ctx, o)
}

// ─── Beneficiary distribution ───────────────────────────────────────────────

export interface DistributionInput {
  personId: ID
  programmeId: ID
  date: string
  lines: { itemId: ID; lotId: ID; quantity: number }[]
  ackMethod: AcknowledgementMethod
  receivedBy: string
  acknowledged: boolean
  notes: string
}

export function validateDistribution(db: Database, input: DistributionInput, nowIso: string) {
  const bp = db.beneficiaryProfiles.find((b) => b.personId === input.personId)
  const lines = input.lines.filter((l) => l.itemId)
  const errors: string[] = []
  const perLot = new Map<ID, number>()
  for (const l of lines) {
    if (!(l.quantity > 0)) errors.push('Enter a quantity for each product.')
    else if (!l.lotId) errors.push('Choose the stock lot (batch) to issue from.')
    else perLot.set(l.lotId, round((perLot.get(l.lotId) ?? 0) + l.quantity))
  }
  for (const [lotId, q] of perLot) {
    try {
      assertAvailable(db, lotId, q, 'distribution')
    } catch (e) {
      errors.push((e as Error).message)
    }
  }
  assertValid({
    personId: !input.personId ? 'Choose the beneficiary.' : !bp ? 'This person is not registered as a beneficiary yet.' : bp.eligibility === 'not_eligible' ? 'This beneficiary is marked not eligible.' : undefined,
    programmeId: !db.programmes.some((p) => p.id === input.programmeId) ? 'Choose the programme.' : undefined,
    date: !/^\d{4}-\d{2}-\d{2}$/.test(input.date) ? 'Choose the distribution date.' : input.date > nairobiDateKey(nowIso) ? 'Date cannot be in the future.' : undefined,
    lines: lines.length === 0 ? 'Add at least one product.' : errors.length ? [...new Set(errors)].join(' ') : undefined,
    receivedBy: input.receivedBy.trim().length < 3 ? 'Who physically received the products?' : undefined,
    acknowledged: !input.acknowledged ? 'Confirm that receipt was acknowledged.' : undefined,
  })
}

export function recordDistribution(db: Database, ctx: TxContext, input: DistributionInput): ProductDistribution {
  requirePermission(db, ctx, 'distribution.record')
  validateDistribution(db, input, ctx.now)
  const person = must(db.people.find((p) => p.id === input.personId), 'Beneficiary')
  const programme = must(db.programmes.find((p) => p.id === input.programmeId), 'Programme')
  const d: ProductDistribution = {
    id: uid(),
    ref: nextRef(db, 'GRI-DST', ctx),
    personId: person.id,
    programmeId: programme.id,
    date: input.date,
    issuedBy: ctx.userId,
    acknowledgement: { method: input.ackMethod, receivedBy: input.receivedBy.trim(), confirmed: input.acknowledged },
    lines: [],
    notes: input.notes.trim(),
    createdAt: ctx.now,
  }
  for (const l of input.lines.filter((x) => x.itemId && x.quantity > 0)) {
    const v = lotView(db, l.lotId)
    const mv = addMovement(db, ctx, {
      type: 'beneficiary_distribution',
      lotId: l.lotId,
      quantity: -l.quantity,
      relatedType: 'distribution',
      relatedId: d.id,
      fromLocationId: v.lot.locationId,
      counterparty: `${person.fullName} · ${programme.name}`,
      notes: `${d.ref} — programme support (not a sale)`,
    })
    d.lines.push({ id: uid(), itemId: v.item.id, lotId: l.lotId, quantity: round(l.quantity), movementId: mv.id })
  }
  db.distributions.push(d)
  const bp = db.beneficiaryProfiles.find((b) => b.personId === person.id)
  if (bp && !bp.programmeIds.includes(programme.id)) bp.programmeIds.push(programme.id)
  const summary = d.lines.map((l) => `${l.quantity} ${db.items.find((i) => i.id === l.itemId)?.unit} ${db.items.find((i) => i.id === l.itemId)?.name}`).join(', ')
  logActivity(db, ctx, {
    action: 'distribution_recorded',
    entityType: 'distribution',
    entityId: d.id,
    summary: `Distributed ${summary} to ${person.fullName} under ${programme.name} (${d.ref})`,
    personIds: [person.id],
  })
  return d
}
