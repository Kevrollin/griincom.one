/**
 * Waste collection & management.
 * Only a confirmed facility reception creates raw material stock — and only for
 * the accepted quantity. Scheduled or collected waste is never stock.
 */
import type {
  CollectionArrangement,
  Collection,
  CollectionStatus,
  ContaminationLevel,
  Database,
  ID,
  OrganisationType,
  TxContext,
  WasteReception,
  WasteSource,
  WasteSourceType,
} from '@/types'
import { uid } from '@/utils/id'
import { round } from '@/utils/format'
import { isValidKenyanPhone, normalisePhone } from '@/utils/text'
import { nairobiDateKey } from '@/utils/dates'
import { assertValid, BusinessRuleError } from './errors'
import { logActivity, must, nextRef, notify, requirePermission } from './core'
import { addMovement, createLot } from './stock'
import { registerOrganisation } from './people'

// ─── Sources ────────────────────────────────────────────────────────────────

export interface SourceInput {
  name: string
  type: WasteSourceType
  organisationName: string
  contactName: string
  contactPhone: string
  location: string
  county: string
  wasteItemId: ID
  arrangement: CollectionArrangement
  notes: string
}

const SOURCE_TO_ORG: Record<WasteSourceType, OrganisationType | null> = {
  market: 'market',
  hotel: 'hotel',
  restaurant: 'restaurant',
  household: null,
  school: 'school',
  institution: 'institution',
  farm: 'farm',
  food_processor: 'food_processor',
  other: 'other',
}

export function validateSourceInput(db: Database, input: SourceInput, excludeId?: ID) {
  const dup = db.wasteSources.find((s) => s.id !== excludeId && s.name.trim().toLowerCase() === input.name.trim().toLowerCase())
  assertValid({
    name: input.name.trim().length < 3 ? 'Enter the source name.' : dup ? `A source called "${dup.name}" already exists (${dup.ref}).` : undefined,
    contactName: input.contactName.trim().length < 2 ? 'Who do we talk to at this source?' : undefined,
    contactPhone: !isValidKenyanPhone(input.contactPhone) ? 'Enter a Kenyan phone number, e.g. 0722 123 456.' : undefined,
    location: input.location.trim().length < 2 ? 'Enter the area or town.' : undefined,
    wasteItemId: !db.items.some((i) => i.id === input.wasteItemId && i.category === 'raw_waste') ? 'Choose the main waste category.' : undefined,
  })
}

export function createSource(db: Database, ctx: TxContext, input: SourceInput): WasteSource {
  requirePermission(db, ctx, 'waste.manage')
  validateSourceInput(db, input)
  let organisationId: ID | undefined
  const orgType = SOURCE_TO_ORG[input.type]
  const orgName = input.organisationName.trim() || (orgType ? input.name.trim() : '')
  if (orgName && orgType) {
    const org = registerOrganisation(db, ctx, {
      name: orgName,
      type: orgType,
      phone: input.contactPhone,
      location: input.location,
      county: input.county,
      notes: '',
      relationships: ['waste_supplier'],
    })
    organisationId = org.id
  }
  const source: WasteSource = {
    id: uid(),
    ref: nextRef(db, 'GRI-SRC', ctx, { yearly: false }),
    name: input.name.trim(),
    type: input.type,
    organisationId,
    contactName: input.contactName.trim(),
    contactPhone: normalisePhone(input.contactPhone),
    location: input.location.trim(),
    county: input.county || 'Nakuru',
    wasteItemId: input.wasteItemId,
    arrangement: input.arrangement,
    notes: input.notes.trim(),
    status: 'active',
    createdAt: ctx.now,
    createdBy: ctx.userId,
  }
  db.wasteSources.push(source)
  logActivity(db, ctx, { action: 'source_registered', entityType: 'source', entityId: source.id, summary: `Registered waste source ${source.name} (${source.ref})` })
  return source
}

export function updateSource(db: Database, ctx: TxContext, id: ID, input: SourceInput) {
  requirePermission(db, ctx, 'waste.manage')
  const source = must(db.wasteSources.find((s) => s.id === id), 'Waste source')
  validateSourceInput(db, input, id)
  Object.assign(source, {
    name: input.name.trim(),
    type: input.type,
    contactName: input.contactName.trim(),
    contactPhone: normalisePhone(input.contactPhone),
    location: input.location.trim(),
    county: input.county,
    wasteItemId: input.wasteItemId,
    arrangement: input.arrangement,
    notes: input.notes.trim(),
  })
  logActivity(db, ctx, { action: 'source_updated', entityType: 'source', entityId: id, summary: `Updated waste source ${source.name}` })
}

export function setSourceStatus(db: Database, ctx: TxContext, id: ID, status: WasteSource['status']) {
  requirePermission(db, ctx, 'waste.manage')
  const source = must(db.wasteSources.find((s) => s.id === id), 'Waste source')
  source.status = status
  logActivity(db, ctx, {
    action: status === 'active' ? 'source_activated' : 'source_deactivated',
    entityType: 'source',
    entityId: id,
    summary: `${status === 'active' ? 'Activated' : 'Deactivated'} waste source ${source.name}`,
  })
}

// ─── Collections ────────────────────────────────────────────────────────────

export interface CollectionInput {
  sourceId: ID
  plannedDate: string
  assignedTo?: ID
  team: string
  vehicleId?: ID
  expectedQtyKg: number
  wasteItemId: ID
  notes: string
}

export function validateCollectionInput(db: Database, input: CollectionInput) {
  const source = db.wasteSources.find((s) => s.id === input.sourceId)
  assertValid({
    sourceId: !source ? 'Choose the waste source.' : source.status !== 'active' ? `${source.name} is inactive. Activate it before scheduling.` : undefined,
    plannedDate: !/^\d{4}-\d{2}-\d{2}$/.test(input.plannedDate) ? 'Choose a collection date.' : undefined,
    expectedQtyKg: !(input.expectedQtyKg > 0) ? 'Enter the expected quantity in kg (an estimate is fine).' : input.expectedQtyKg > 50000 ? 'That is more than one truck can carry — check the figure.' : undefined,
    wasteItemId: !db.items.some((i) => i.id === input.wasteItemId) ? 'Choose the waste type.' : undefined,
  })
}

function setCollectionStatus(c: Collection, status: CollectionStatus, ctx: TxContext, note?: string) {
  c.status = status
  c.history.push({ status, at: ctx.now, by: ctx.userId, note })
}

export function scheduleCollection(db: Database, ctx: TxContext, input: CollectionInput): Collection {
  requirePermission(db, ctx, 'waste.manage')
  validateCollectionInput(db, input)
  const source = must(db.wasteSources.find((s) => s.id === input.sourceId), 'Waste source')
  const status: CollectionStatus = input.assignedTo ? 'assigned' : 'scheduled'
  const c: Collection = {
    id: uid(),
    ref: nextRef(db, 'GRI-COL', ctx),
    sourceId: source.id,
    plannedDate: input.plannedDate,
    assignedTo: input.assignedTo || undefined,
    team: input.team,
    vehicleId: input.vehicleId || undefined,
    expectedQtyKg: round(input.expectedQtyKg, 1),
    wasteItemId: input.wasteItemId,
    notes: input.notes.trim(),
    status,
    photos: [],
    history: [],
    createdAt: ctx.now,
    createdBy: ctx.userId,
  }
  setCollectionStatus(c, 'scheduled', ctx)
  if (status === 'assigned') setCollectionStatus(c, 'assigned', ctx)
  db.collections.push(c)
  logActivity(db, ctx, {
    action: 'collection_scheduled',
    entityType: 'collection',
    entityId: c.id,
    summary: `Scheduled collection ${c.ref} from ${source.name} for ${input.plannedDate}`,
  })
  return c
}

export function assignCollection(db: Database, ctx: TxContext, id: ID, input: { assignedTo: ID; team: string; vehicleId?: ID; plannedDate: string }) {
  requirePermission(db, ctx, 'waste.manage')
  const c = must(db.collections.find((x) => x.id === id), 'Collection')
  if (!['scheduled', 'assigned'].includes(c.status)) throw new BusinessRuleError(`Collection ${c.ref} is ${c.status.replace('_', ' ')} and can no longer be reassigned.`)
  assertValid({ assignedTo: !input.assignedTo ? 'Choose who will collect.' : undefined })
  c.assignedTo = input.assignedTo
  c.team = input.team
  c.vehicleId = input.vehicleId || undefined
  c.plannedDate = input.plannedDate || c.plannedDate
  setCollectionStatus(c, 'assigned', ctx)
  logActivity(db, ctx, { action: 'collection_assigned', entityType: 'collection', entityId: id, summary: `Assigned collection ${c.ref}` })
}

export function startCollection(db: Database, ctx: TxContext, id: ID) {
  requirePermission(db, ctx, 'waste.manage')
  const c = must(db.collections.find((x) => x.id === id), 'Collection')
  if (!['scheduled', 'assigned'].includes(c.status)) throw new BusinessRuleError(`Collection ${c.ref} has already started.`)
  if (!c.assignedTo) c.assignedTo = ctx.userId
  setCollectionStatus(c, 'in_progress', ctx)
  logActivity(db, ctx, { action: 'collection_started', entityType: 'collection', entityId: id, summary: `Collection ${c.ref} is on the way` })
}

export interface CollectionRecordInput {
  actualDate: string
  collectedQtyKg?: number
  wasteItemId: ID
  team: string
  vehicleId?: ID
  notes: string
  photos: string[]
}

export function recordCollection(db: Database, ctx: TxContext, id: ID, input: CollectionRecordInput) {
  requirePermission(db, ctx, 'waste.manage')
  const c = must(db.collections.find((x) => x.id === id), 'Collection')
  if (!['scheduled', 'assigned', 'in_progress'].includes(c.status)) {
    throw new BusinessRuleError(`Collection ${c.ref} is already ${c.status}.`)
  }
  assertValid({
    actualDate: !/^\d{4}-\d{2}-\d{2}$/.test(input.actualDate) ? 'Enter the date the waste was collected.' : input.actualDate > nairobiDateKey(ctx.now) ? 'The collection date cannot be in the future.' : undefined,
    collectedQtyKg: input.collectedQtyKg !== undefined && input.collectedQtyKg < 0 ? 'Quantity cannot be negative.' : undefined,
  })
  c.actualDate = input.actualDate
  c.collectedQtyKg = input.collectedQtyKg !== undefined && input.collectedQtyKg > 0 ? round(input.collectedQtyKg, 1) : undefined
  c.wasteItemId = input.wasteItemId
  c.team = input.team
  c.vehicleId = input.vehicleId || c.vehicleId
  c.collectionNotes = input.notes.trim()
  c.photos = input.photos.slice(0, 3)
  if (!c.assignedTo) c.assignedTo = ctx.userId
  setCollectionStatus(c, 'collected', ctx)
  const source = db.wasteSources.find((s) => s.id === c.sourceId)
  logActivity(db, ctx, {
    action: 'collection_completed',
    entityType: 'collection',
    entityId: id,
    summary: `Collected waste from ${source?.name ?? 'source'} (${c.ref})${c.collectedQtyKg ? ` — about ${c.collectedQtyKg} kg` : ''}`,
  })
  notify(db, ctx, {
    title: 'Waste on its way to the facility',
    body: `${c.ref} from ${source?.name ?? 'a source'} is ready to be weighed and received.`,
    link: `/waste/receive?collection=${c.id}`,
    kind: 'action',
  })
}

export function cancelCollection(db: Database, ctx: TxContext, id: ID, reason: string) {
  requirePermission(db, ctx, 'waste.manage')
  const c = must(db.collections.find((x) => x.id === id), 'Collection')
  if (['received', 'cancelled', 'collected'].includes(c.status)) throw new BusinessRuleError(`Collection ${c.ref} is ${c.status} and cannot be cancelled.`)
  assertValid({ reason: reason.trim().length < 3 ? 'Give a short reason for cancelling.' : undefined })
  c.cancelReason = reason.trim()
  setCollectionStatus(c, 'cancelled', ctx, reason.trim())
  logActivity(db, ctx, { action: 'collection_cancelled', entityType: 'collection', entityId: id, summary: `Cancelled collection ${c.ref}: ${reason.trim()}` })
}

// ─── Facility reception ─────────────────────────────────────────────────────

export interface ReceptionInput {
  collectionId?: ID
  sourceId: ID
  wasteItemId: ID
  vehicleReg: string
  grossKg: number
  tareKg: number
  acceptedKg: number
  rejectedKg: number
  contamination: ContaminationLevel
  rejectionReason: string
  receivedAt: string // ISO
  locationId: ID
  notes: string
}

export function computeNet(gross: number, tare: number): number {
  return round((Number(gross) || 0) - (Number(tare) || 0), 1)
}

export function validateReception(db: Database, input: ReceptionInput, nowIso: string) {
  const gross = Number(input.grossKg)
  const tare = Number(input.tareKg)
  const net = computeNet(gross, tare)
  const accepted = Number(input.acceptedKg)
  const rejected = Number(input.rejectedKg)
  const c = input.collectionId ? db.collections.find((x) => x.id === input.collectionId) : undefined
  const source = db.wasteSources.find((s) => s.id === input.sourceId)
  assertValid({
    collectionId:
      input.collectionId && !c
        ? 'Collection not found.'
        : c && !['collected', 'in_progress'].includes(c.status)
          ? `Collection ${c.ref} is ${c.status} — only collected loads can be received.`
          : undefined,
    sourceId: !source ? 'Choose where the waste came from.' : undefined,
    vehicleReg: input.vehicleReg.trim().length < 2 ? 'Enter the vehicle registration (or "Walk-in").' : undefined,
    grossKg: !(gross > 0) ? 'Enter the gross weight from the weighbridge.' : undefined,
    tareKg: !(tare >= 0) ? 'Enter the empty vehicle (tare) weight — 0 if weighed without a vehicle.' : tare >= gross ? 'Tare weight must be less than gross weight.' : undefined,
    acceptedKg: !(accepted >= 0) ? 'Accepted quantity cannot be negative.' : undefined,
    rejectedKg: !(rejected >= 0) ? 'Rejected quantity cannot be negative.' : undefined,
    balance:
      gross > tare && accepted >= 0 && rejected >= 0 && Math.abs(round(accepted + rejected, 1) - net) > 0.05
        ? `Accepted + rejected must equal the net weight of ${net} kg (currently ${round(accepted + rejected, 1)} kg).`
        : undefined,
    rejectionReason: rejected > 0 && input.rejectionReason.trim().length < 3 ? 'Explain why some waste was rejected.' : undefined,
    contamination: rejected > 0 && input.contamination === 'none' ? 'Rejected waste means some contamination — choose a level.' : undefined,
    receivedAt: input.receivedAt > nowIso ? 'The receiving time cannot be in the future.' : undefined,
  })
  return { net }
}

export function receiveWaste(db: Database, ctx: TxContext, input: ReceptionInput): WasteReception {
  requirePermission(db, ctx, 'waste.receive')
  const { net } = validateReception(db, input, new Date(new Date(ctx.now).getTime() + 60_000).toISOString())
  const source = must(db.wasteSources.find((s) => s.id === input.sourceId), 'Waste source')
  const collection = input.collectionId ? must(db.collections.find((x) => x.id === input.collectionId), 'Collection') : undefined
  if (collection && collection.sourceId !== source.id) throw new BusinessRuleError('The source does not match the collection.')

  const reception: WasteReception = {
    id: uid(),
    ref: nextRef(db, 'GRI-RCV', ctx),
    collectionId: collection?.id,
    sourceId: source.id,
    wasteItemId: input.wasteItemId,
    vehicleReg: input.vehicleReg.trim().toUpperCase(),
    grossKg: round(input.grossKg, 1),
    tareKg: round(input.tareKg, 1),
    netKg: net,
    acceptedKg: round(input.acceptedKg, 1),
    rejectedKg: round(input.rejectedKg, 1),
    contamination: input.contamination,
    rejectionReason: input.rejectionReason.trim(),
    receivedBy: ctx.userId,
    receivedAt: input.receivedAt || ctx.now,
    locationId: input.locationId,
    notes: input.notes.trim(),
  }
  db.receptions.push(reception)

  // Accepted waste — and only accepted waste — becomes raw material stock.
  if (reception.acceptedKg > 0) {
    const lot = createLot(db, ctx, {
      itemId: reception.wasteItemId,
      locationId: reception.locationId,
      status: 'available',
      origin: { kind: 'reception', receptionId: reception.id, sourceId: source.id },
      receivedAt: reception.receivedAt,
    })
    addMovement(db, ctx, {
      type: 'receiving',
      lotId: lot.id,
      quantity: reception.acceptedKg,
      relatedType: 'reception',
      relatedId: reception.id,
      toLocationId: reception.locationId,
      counterparty: source.name,
      notes: `Accepted waste from ${reception.ref}`,
    })
    reception.lotId = lot.id
  }

  if (collection) {
    if (collection.status === 'in_progress') {
      collection.actualDate = collection.actualDate ?? nairobiDateKey(reception.receivedAt)
      collection.history.push({ status: 'collected', at: ctx.now, by: ctx.userId, note: 'Marked collected on arrival' })
    }
    collection.status = 'received'
    collection.receptionId = reception.id
    collection.history.push({ status: 'received', at: ctx.now, by: ctx.userId })
  }

  const lot = reception.lotId ? db.lots.find((l) => l.id === reception.lotId) : undefined
  logActivity(db, ctx, {
    action: 'waste_received',
    entityType: 'reception',
    entityId: reception.id,
    summary: `Received ${reception.netKg} kg from ${source.name} (${reception.ref}): ${reception.acceptedKg} kg accepted${lot ? ` into lot ${lot.code}` : ''}, ${reception.rejectedKg} kg rejected`,
  })
  return reception
}
