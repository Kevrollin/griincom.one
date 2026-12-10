/**
 * Fertilizer & production management.
 *
 * - Starting a batch deducts the actual raw material inputs from their lots.
 * - Recording output creates finished-product lots in QUARANTINE.
 * - Only a quality approval releases a lot to available stock.
 * - No conversion ratio is ever assumed: outputs are always measured & entered.
 */
import type {
  BatchStatus,
  Database,
  ID,
  PlannedInput,
  ProductionBatch,
  ProductionBatchOutput,
  QcDecision,
  QcResult,
  QualityInspection,
  TxContext,
} from '@/types'
import { uid } from '@/utils/id'
import { round } from '@/utils/format'
import { nairobiDateKey } from '@/utils/dates'
import { assertValid, BusinessRuleError } from './errors'
import { logActivity, must, nextRef, notify, requirePermission } from './core'
import { addMovement, assertAvailable, createLot, lotView } from './stock'

const CONSUMABLE = new Set(['raw_waste', 'raw_material', 'packaging', 'wip'])

function setStatus(b: ProductionBatch, status: BatchStatus, ctx: TxContext, note?: string) {
  b.status = status
  b.history.push({ status, at: ctx.now, by: ctx.userId, note })
}

function mergeInputs(inputs: PlannedInput[]): PlannedInput[] {
  const m = new Map<ID, number>()
  for (const i of inputs) {
    if (!i.lotId || !(Number(i.quantity) > 0)) continue
    m.set(i.lotId, round((m.get(i.lotId) ?? 0) + Number(i.quantity)))
  }
  return [...m.entries()].map(([lotId, quantity]) => ({ lotId, quantity }))
}

export interface BatchInput {
  processId: ID
  primaryItemId: ID
  supervisorId: ID
  startDate: string
  plannedOutputQty: number
  plannedInputs: PlannedInput[]
  otherMaterials: string
  notes: string
  costEstimateKes?: number
}

export function validateBatchInput(db: Database, input: BatchInput) {
  const inputs = mergeInputs(input.plannedInputs)
  const lotErrors: string[] = []
  for (const i of inputs) {
    try {
      const v = lotView(db, i.lotId)
      if (!CONSUMABLE.has(v.item.category)) lotErrors.push(`${v.lot.code} is a finished product and cannot be used as a raw material.`)
      else assertAvailable(db, i.lotId, i.quantity, 'production')
    } catch (e) {
      lotErrors.push((e as Error).message)
    }
  }
  assertValid({
    processId: !db.processes.some((p) => p.id === input.processId) ? 'Choose the production process.' : undefined,
    primaryItemId: !db.items.some((i) => i.id === input.primaryItemId && i.category === 'finished') ? 'Choose the main product.' : undefined,
    supervisorId: !db.users.some((u) => u.id === input.supervisorId) ? 'Choose the production supervisor.' : undefined,
    startDate: !/^\d{4}-\d{2}-\d{2}$/.test(input.startDate) ? 'Choose the start date.' : undefined,
    plannedOutputQty: !(input.plannedOutputQty >= 0) ? 'Planned output cannot be negative.' : undefined,
    plannedInputs: lotErrors.length ? lotErrors.join(' ') : undefined,
  })
  return inputs
}

export function createBatch(db: Database, ctx: TxContext, input: BatchInput, opts: { start?: boolean } = {}): ProductionBatch {
  requirePermission(db, ctx, 'production.manage')
  const inputs = validateBatchInput(db, input)
  const process = must(db.processes.find((p) => p.id === input.processId), 'Process')
  const b: ProductionBatch = {
    id: uid(),
    ref: nextRef(db, 'GRI-PRD', ctx, { pad: 5 }),
    processId: process.id,
    primaryItemId: input.primaryItemId,
    supervisorId: input.supervisorId,
    startDate: input.startDate,
    plannedOutputQty: round(input.plannedOutputQty || 0),
    plannedInputs: inputs,
    status: 'draft',
    stages: process.stages.map((name) => ({ name, done: false })),
    inputs: [],
    outputs: [],
    lossesKg: 0,
    lossNotes: '',
    otherMaterials: input.otherMaterials.trim(),
    notes: input.notes.trim(),
    costEstimateKes: input.costEstimateKes && input.costEstimateKes > 0 ? input.costEstimateKes : undefined,
    history: [],
    createdAt: ctx.now,
    createdBy: ctx.userId,
  }
  setStatus(b, 'draft', ctx)
  db.batches.push(b)
  const item = db.items.find((i) => i.id === b.primaryItemId)
  logActivity(db, ctx, { action: 'batch_created', entityType: 'batch', entityId: b.id, summary: `Created production batch ${b.ref} for ${item?.name}` })
  if (opts.start) startBatch(db, ctx, b.id)
  return b
}

export function updateDraftBatch(db: Database, ctx: TxContext, id: ID, input: BatchInput) {
  requirePermission(db, ctx, 'production.manage')
  const b = must(db.batches.find((x) => x.id === id), 'Batch')
  if (b.status !== 'draft') throw new BusinessRuleError('Only draft batches can be edited.')
  const inputs = validateBatchInput(db, input)
  const process = must(db.processes.find((p) => p.id === input.processId), 'Process')
  Object.assign(b, {
    processId: process.id,
    primaryItemId: input.primaryItemId,
    supervisorId: input.supervisorId,
    startDate: input.startDate,
    plannedOutputQty: round(input.plannedOutputQty || 0),
    plannedInputs: inputs,
    otherMaterials: input.otherMaterials.trim(),
    notes: input.notes.trim(),
    costEstimateKes: input.costEstimateKes && input.costEstimateKes > 0 ? input.costEstimateKes : undefined,
  })
  if (b.stages.length === 0 || b.processId !== process.id) b.stages = process.stages.map((name) => ({ name, done: false }))
  logActivity(db, ctx, { action: 'batch_updated', entityType: 'batch', entityId: id, summary: `Updated draft batch ${b.ref}` })
}

function consume(db: Database, ctx: TxContext, b: ProductionBatch, lotId: ID, quantity: number) {
  const v = lotView(db, lotId)
  if (!CONSUMABLE.has(v.item.category)) throw new BusinessRuleError(`${v.item.name} cannot be consumed in production.`)
  assertAvailable(db, lotId, quantity, 'production')
  const mv = addMovement(db, ctx, {
    type: 'production_consumption',
    lotId,
    quantity: -quantity,
    relatedType: 'batch',
    relatedId: b.id,
    fromLocationId: v.lot.locationId,
    counterparty: `Batch ${b.ref}`,
    notes: `Consumed in ${b.ref}`,
  })
  b.inputs.push({ id: uid(), lotId, itemId: v.item.id, quantity: round(quantity), movementId: mv.id, at: ctx.now, by: ctx.userId })
}

/** Start production: deducts every planned input from stock in one transaction. */
export function startBatch(db: Database, ctx: TxContext, id: ID) {
  requirePermission(db, ctx, 'production.manage')
  const b = must(db.batches.find((x) => x.id === id), 'Batch')
  if (b.status !== 'draft') throw new BusinessRuleError(`Batch ${b.ref} has already started.`)
  if (b.plannedInputs.length === 0) throw new BusinessRuleError('Add at least one raw material lot before starting production.')
  for (const i of b.plannedInputs) consume(db, ctx, b, i.lotId, i.quantity)
  b.startedAt = ctx.now
  setStatus(b, 'in_progress', ctx)
  const total = round(b.inputs.reduce((s, i) => s + i.quantity, 0))
  logActivity(db, ctx, {
    action: 'batch_started',
    entityType: 'batch',
    entityId: b.id,
    summary: `Started ${b.ref}: consumed ${total} kg from ${b.inputs.length} lot${b.inputs.length === 1 ? '' : 's'}`,
  })
}

export function addBatchInput(db: Database, ctx: TxContext, id: ID, input: PlannedInput) {
  requirePermission(db, ctx, 'production.manage')
  const b = must(db.batches.find((x) => x.id === id), 'Batch')
  if (b.status !== 'in_progress') throw new BusinessRuleError('Materials can only be added to a batch that is in progress.')
  assertValid({ quantity: !(input.quantity > 0) ? 'Enter a quantity greater than zero.' : undefined, lotId: !input.lotId ? 'Choose a stock lot.' : undefined })
  consume(db, ctx, b, input.lotId, round(input.quantity))
  const lot = db.lots.find((l) => l.id === input.lotId)
  logActivity(db, ctx, { action: 'batch_input_added', entityType: 'batch', entityId: b.id, summary: `Added ${input.quantity} from lot ${lot?.code} to ${b.ref}` })
}

export function toggleStage(db: Database, ctx: TxContext, id: ID, stageIndex: number, notes = '') {
  requirePermission(db, ctx, 'production.manage')
  const b = must(db.batches.find((x) => x.id === id), 'Batch')
  if (!['in_progress', 'awaiting_qc'].includes(b.status)) throw new BusinessRuleError('Stages can be updated while the batch is running.')
  const stage = must(b.stages[stageIndex], 'Stage')
  stage.done = !stage.done
  stage.at = stage.done ? ctx.now : undefined
  stage.by = stage.done ? ctx.userId : undefined
  if (notes) stage.notes = notes
  logActivity(db, ctx, { action: 'batch_stage', entityType: 'batch', entityId: b.id, summary: `${b.ref}: ${stage.name} ${stage.done ? 'completed' : 'reopened'}` })
}

export interface OutputInput {
  itemId: ID
  quantity: number
  packaging: string
  notes: string
}

export interface CompleteBatchInput {
  outputs: OutputInput[]
  lossesKg: number
  lossNotes: string
}

/** Record actual measured output. Creates quarantined lots + pending inspections. */
export function completeBatch(db: Database, ctx: TxContext, id: ID, input: CompleteBatchInput) {
  requirePermission(db, ctx, 'production.manage')
  const b = must(db.batches.find((x) => x.id === id), 'Batch')
  if (b.status !== 'in_progress') throw new BusinessRuleError(`Batch ${b.ref} is not in progress.`)
  if (b.inputs.filter((i) => !i.returned).length === 0) throw new BusinessRuleError('This batch has no recorded material inputs.')
  const outputs = input.outputs.filter((o) => o.itemId && Number(o.quantity) > 0)
  const itemIds = outputs.map((o) => o.itemId)
  assertValid({
    outputs:
      outputs.length === 0
        ? 'Record at least one measured output quantity.'
        : new Set(itemIds).size !== itemIds.length
          ? 'Each product should appear once — add the quantities together.'
          : outputs.some((o) => db.items.find((i) => i.id === o.itemId)?.category !== 'finished')
            ? 'Outputs must be finished products.'
            : undefined,
    lossesKg: !(Number(input.lossesKg) >= 0) ? 'Losses cannot be negative (enter 0 if not measured).' : undefined,
  })

  for (const o of outputs) {
    const item = must(db.items.find((i) => i.id === o.itemId), 'Product')
    const lot = createLot(db, ctx, {
      itemId: item.id,
      locationId: item.defaultLocationId,
      status: 'quarantined',
      origin: { kind: 'production', batchId: b.id, outputId: '' },
    })
    const out: ProductionBatchOutput = {
      id: uid(),
      itemId: item.id,
      quantity: round(o.quantity),
      unit: item.unit,
      packaging: o.packaging.trim() || item.product?.packSizeLabel || '',
      notes: o.notes.trim(),
      lotId: lot.id,
      qcStatus: 'awaiting',
    }
    lot.origin = { kind: 'production', batchId: b.id, outputId: out.id }
    lot.statusReason = 'Awaiting quality inspection'
    addMovement(db, ctx, {
      type: 'production_output',
      lotId: lot.id,
      quantity: out.quantity,
      relatedType: 'batch',
      relatedId: b.id,
      toLocationId: item.defaultLocationId,
      counterparty: `Batch ${b.ref}`,
      notes: 'Held in quarantine until quality approval',
    })
    b.outputs.push(out)
    const insp: QualityInspection = {
      id: uid(),
      ref: nextRef(db, 'GRI-QC', ctx),
      batchId: b.id,
      outputId: out.id,
      lotId: lot.id,
      itemId: item.id,
      sampleRef: '',
      results: [],
      notes: '',
      attachments: [],
      decision: 'awaiting',
      reason: '',
      createdAt: ctx.now,
    }
    db.inspections.push(insp)
  }
  b.lossesKg = round(Number(input.lossesKg) || 0)
  b.lossNotes = input.lossNotes.trim()
  b.completedAt = ctx.now
  for (const s of b.stages) {
    if (!s.done && !/quality|release/i.test(s.name)) {
      s.done = true
      s.at = ctx.now
      s.by = ctx.userId
      s.notes = s.notes || 'Marked complete when output was recorded'
    }
  }
  setStatus(b, 'awaiting_qc', ctx)
  const summary = b.outputs
    .map((o) => `${o.quantity} ${o.unit} ${db.items.find((i) => i.id === o.itemId)?.name}`)
    .join(', ')
  logActivity(db, ctx, { action: 'batch_completed', entityType: 'batch', entityId: b.id, summary: `Recorded output for ${b.ref}: ${summary} — held for quality inspection` })
  notify(db, ctx, {
    title: 'Batch awaiting quality inspection',
    body: `${b.ref} produced ${summary}. Stock stays quarantined until approved.`,
    link: `/production/quality`,
    kind: 'action',
  })
}

/** Cancel a batch. Draft: no stock effect. In progress: consumed material is returned with reversal movements. */
export function cancelBatch(db: Database, ctx: TxContext, id: ID, reason: string) {
  requirePermission(db, ctx, 'production.manage')
  const b = must(db.batches.find((x) => x.id === id), 'Batch')
  if (!['draft', 'in_progress'].includes(b.status)) throw new BusinessRuleError('Only draft or running batches can be cancelled.')
  assertValid({ reason: reason.trim().length < 3 ? 'Give a short reason.' : undefined })
  if (b.status === 'in_progress') {
    for (const input of b.inputs) {
      if (input.returned) continue
      addMovement(db, ctx, {
        type: 'return',
        lotId: input.lotId,
        quantity: input.quantity,
        relatedType: 'batch',
        relatedId: b.id,
        counterparty: `Batch ${b.ref} (cancelled)`,
        notes: 'Unused material returned to stock — reversal of production consumption',
        reversalOf: input.movementId,
      })
      input.returned = true
    }
  }
  b.cancelReason = reason.trim()
  b.closedAt = ctx.now
  setStatus(b, 'cancelled', ctx, reason.trim())
  logActivity(db, ctx, { action: 'batch_cancelled', entityType: 'batch', entityId: b.id, summary: `Cancelled ${b.ref}: ${reason.trim()}` })
}

// ─── Quality control ────────────────────────────────────────────────────────

export interface InspectionInput {
  sampleRef: string
  inspectionDate: string
  results: QcResult[]
  notes: string
  attachments: string[]
  decision: Exclude<QcDecision, 'awaiting'>
  reason: string
}

export function recordInspection(db: Database, ctx: TxContext, inspectionId: ID, input: InspectionInput) {
  requirePermission(db, ctx, 'quality.decide')
  const insp = must(db.inspections.find((i) => i.id === inspectionId), 'Inspection')
  const b = must(db.batches.find((x) => x.id === insp.batchId), 'Batch')
  const out = must(b.outputs.find((o) => o.id === insp.outputId), 'Batch output')
  const lot = must(db.lots.find((l) => l.id === insp.lotId), 'Stock lot')
  if (insp.decision === 'approved' || insp.decision === 'rejected') {
    throw new BusinessRuleError(`${insp.ref} already has a final decision (${insp.decision}).`)
  }
  assertValid({
    sampleRef: input.sampleRef.trim().length < 2 ? 'Enter the sample reference.' : undefined,
    inspectionDate: !/^\d{4}-\d{2}-\d{2}$/.test(input.inspectionDate) ? 'Enter the inspection date.' : input.inspectionDate > nairobiDateKey(ctx.now) ? 'Inspection date cannot be in the future.' : undefined,
    reason: input.decision !== 'approved' && input.reason.trim().length < 3 ? 'Explain the reason for this decision.' : undefined,
    results: input.decision === 'approved' && input.results.some((r) => r.parameter && !r.pass) ? 'A failed test result cannot be approved. Reject or hold the lot instead.' : undefined,
  })
  insp.sampleRef = input.sampleRef.trim()
  insp.inspectionDate = input.inspectionDate
  insp.inspectorId = ctx.userId
  insp.results = input.results.filter((r) => r.parameter.trim())
  insp.notes = input.notes.trim()
  insp.attachments = input.attachments.slice(0, 3)
  insp.decision = input.decision
  insp.reason = input.reason.trim()
  insp.decidedAt = ctx.now

  const item = db.items.find((i) => i.id === lot.itemId)
  if (input.decision === 'approved') {
    lot.status = 'available'
    lot.statusReason = `Released by ${insp.ref}`
    out.qcStatus = 'approved'
  } else if (input.decision === 'rejected') {
    lot.status = 'rejected'
    lot.statusReason = input.reason.trim()
    out.qcStatus = 'rejected'
  } else {
    lot.status = 'quarantined'
    lot.statusReason = `On hold: ${input.reason.trim()}`
    out.qcStatus = 'quarantined'
  }

  // Batch status follows its outputs.
  const pending = b.outputs.some((o) => o.qcStatus === 'awaiting' || o.qcStatus === 'quarantined')
  if (!pending) {
    const anyApproved = b.outputs.some((o) => o.qcStatus === 'approved')
    for (const s of b.stages) {
      if (!s.done && /quality|release/i.test(s.name)) {
        s.done = true
        s.at = ctx.now
        s.by = ctx.userId
      }
    }
    b.closedAt = ctx.now
    setStatus(b, anyApproved ? 'approved' : 'rejected', ctx)
  }

  const verb = input.decision === 'approved' ? 'approved' : input.decision === 'rejected' ? 'rejected' : 'placed on hold'
  logActivity(db, ctx, {
    action: `qc_${input.decision}`,
    entityType: 'inspection',
    entityId: insp.id,
    summary: `${insp.ref}: ${out.quantity} ${out.unit} ${item?.name} from ${b.ref} ${verb}${input.decision === 'approved' ? ` — lot ${lot.code} is now available stock` : ''}`,
  })
  if (input.decision === 'approved') {
    notify(db, ctx, { title: 'Finished stock released', body: `${out.quantity} ${out.unit} of ${item?.name} (lot ${lot.code}) is now available.`, link: `/inventory/items/${lot.itemId}`, kind: 'success' })
  }
}

// ─── Batch metrics (no assumed yields) ──────────────────────────────────────

export interface BatchMetrics {
  inputKg: number
  outputKg: number
  outputL: number
  approvedKg: number
  approvedL: number
  lossesKg: number
  unexplainedKg: number
  /** Output (kg) ÷ input (kg) × 100, only when both are measured in kg. */
  massYieldPct: number | null
  durationDays: number | null
}

export function batchMetrics(db: Database, b: ProductionBatch): BatchMetrics {
  const unitOf = (itemId: ID) => db.items.find((i) => i.id === itemId)?.unit
  const inputKg = round(b.inputs.filter((i) => !i.returned && unitOf(i.itemId) === 'kg').reduce((s, i) => s + i.quantity, 0))
  const outputKg = round(b.outputs.filter((o) => o.unit === 'kg').reduce((s, o) => s + o.quantity, 0))
  const outputL = round(b.outputs.filter((o) => o.unit === 'L').reduce((s, o) => s + o.quantity, 0))
  const approvedKg = round(b.outputs.filter((o) => o.unit === 'kg' && o.qcStatus === 'approved').reduce((s, o) => s + o.quantity, 0))
  const approvedL = round(b.outputs.filter((o) => o.unit === 'L' && o.qcStatus === 'approved').reduce((s, o) => s + o.quantity, 0))
  const unexplainedKg = b.outputs.length && outputL === 0 ? round(inputKg - outputKg - b.lossesKg) : 0
  const massYieldPct = inputKg > 0 && outputKg > 0 ? round((outputKg / inputKg) * 100, 1) : null
  const end = b.closedAt ?? b.completedAt
  const durationDays = b.startedAt && end ? Math.max(0, Math.round((new Date(end).getTime() - new Date(b.startedAt).getTime()) / 86_400_000)) : null
  return { inputKg, outputKg, outputL, approvedKg, approvedL, lossesKg: b.lossesKg, unexplainedKg, massYieldPct, durationDays }
}
