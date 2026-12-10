/**
 * GRIINCOM ONE — shared domain model.
 *
 * Every module reads and writes these same records. There is one people
 * directory, one organisation directory and one stock ledger. Dates are ISO
 * strings (timestamps in UTC; date-only fields as YYYY-MM-DD in Nairobi time).
 * Quantities are numbers in the item's base unit (kg, L or pcs).
 */

export type ID = string
export type ISODate = string // YYYY-MM-DD
export type ISODateTime = string // full ISO timestamp

// ─── Users & roles ──────────────────────────────────────────────────────────

export type RoleKey =
  | 'administrator'
  | 'management'
  | 'operations'
  | 'production'
  | 'quality'
  | 'stores'
  | 'field'

export interface User {
  id: ID
  name: string
  role: RoleKey
  title: string
  phone: string
}

// ─── People & organisations ─────────────────────────────────────────────────

export type PersonRole = 'farmer' | 'beneficiary' | 'customer'
export type Gender = 'female' | 'male' | 'other' | 'unspecified'
export type RecordStatus = 'active' | 'inactive'

export interface Person {
  id: ID
  ref: string // GRI-PPL-00001
  fullName: string
  phone: string // normalised 07XXXXXXXX / 01XXXXXXXX
  email?: string
  gender: Gender
  county: string
  subcounty: string
  ward: string
  village: string
  registrationDate: ISODate
  registrationSource: string
  roles: PersonRole[]
  status: RecordStatus
  notes: string
  consentGiven: boolean
  consentDate?: ISODate
  organisationId?: ID // e.g. representative of a group or institution
  createdAt: ISODateTime
  createdBy: ID
}

export interface FarmerProfile {
  personId: ID
  ref: string // GRI-FRM-00124
  farmSizeAcres: number
  crops: string[]
  livestock: string[]
  interests: string[]
  farmerGroup: string
  registeredAt: ISODate
}

export type BeneficiaryCategory =
  | 'individual'
  | 'youth_group'
  | 'womens_group'
  | 'community_group'
  | 'institution'
  | 'household'

export type EligibilityStatus = 'eligible' | 'pending_review' | 'not_eligible'

export interface BeneficiaryProfile {
  personId: ID
  ref: string // GRI-BEN-00012
  category: BeneficiaryCategory
  groupName: string
  groupSize?: number
  programmeIds: ID[]
  eligibility: EligibilityStatus
  registeredAt: ISODate
}

export type OrganisationType =
  | 'market'
  | 'hotel'
  | 'restaurant'
  | 'school'
  | 'institution'
  | 'farm'
  | 'food_processor'
  | 'business'
  | 'partner'
  | 'community_group'
  | 'other'

export type OrganisationRelationship = 'waste_supplier' | 'customer' | 'partner' | 'beneficiary_group'

export interface Organisation {
  id: ID
  ref: string // GRI-ORG-0001
  name: string
  type: OrganisationType
  phone: string
  email?: string
  location: string
  county: string
  relationships: OrganisationRelationship[]
  status: RecordStatus
  notes: string
  createdAt: ISODateTime
}

export interface Programme {
  id: ID
  code: string
  name: string
  partner: string
  description: string
  status: 'active' | 'closed'
  startDate: ISODate
}

export interface FieldNote {
  id: ID
  personId: ID
  text: string
  at: ISODateTime
  by: ID
}

// ─── Waste ──────────────────────────────────────────────────────────────────

export type WasteSourceType =
  | 'market'
  | 'hotel'
  | 'restaurant'
  | 'household'
  | 'school'
  | 'institution'
  | 'farm'
  | 'food_processor'
  | 'other'

export type CollectionArrangement = 'daily' | 'twice_weekly' | 'weekly' | 'fortnightly' | 'on_call'

export interface WasteSource {
  id: ID
  ref: string // GRI-SRC-0001
  name: string
  type: WasteSourceType
  organisationId?: ID
  contactName: string
  contactPhone: string
  location: string // area / town
  county: string
  wasteItemId: ID // main raw waste category (an Item)
  arrangement: CollectionArrangement
  notes: string
  status: RecordStatus
  createdAt: ISODateTime
  createdBy: ID
}

export type CollectionStatus = 'scheduled' | 'assigned' | 'in_progress' | 'collected' | 'received' | 'cancelled'

export interface StatusChange<S extends string> {
  status: S
  at: ISODateTime
  by: ID
  note?: string
}

export interface Collection {
  id: ID
  ref: string // GRI-COL-2026-0001
  sourceId: ID
  plannedDate: ISODate
  assignedTo?: ID // user
  team: string
  vehicleId?: ID
  expectedQtyKg: number
  wasteItemId: ID
  notes: string
  status: CollectionStatus
  actualDate?: ISODate
  collectedQtyKg?: number // field estimate, if measured
  collectionNotes?: string
  photos: string[] // compressed data URLs
  cancelReason?: string
  receptionId?: ID
  history: StatusChange<CollectionStatus>[]
  createdAt: ISODateTime
  createdBy: ID
}

export type ContaminationLevel = 'none' | 'low' | 'moderate' | 'high'

export interface WasteReception {
  id: ID
  ref: string // GRI-RCV-2026-0001
  collectionId?: ID // undefined = direct delivery
  sourceId: ID
  wasteItemId: ID
  vehicleReg: string
  grossKg: number
  tareKg: number
  netKg: number
  acceptedKg: number
  rejectedKg: number
  contamination: ContaminationLevel
  rejectionReason: string
  receivedBy: ID
  receivedAt: ISODateTime
  lotId?: ID // raw material lot created from accepted quantity
  locationId: ID
  notes: string
}

// ─── Items, products & stock ────────────────────────────────────────────────

export type ItemCategory = 'raw_waste' | 'raw_material' | 'wip' | 'finished' | 'packaging' | 'supply'
export type Unit = 'kg' | 'L' | 'pcs'
export type ProductionType = 'bsf_bioconversion' | 'composting' | 'fermentation' | 'botanical_extraction' | 'other'

export interface ProductInfo {
  description: string
  packSizeLabel: string // e.g. "50 kg bag"
  image?: string
  productionType: ProductionType
  demoPriceKes: number // per base unit — illustrative only
  status: 'active' | 'discontinued'
  isCoreGriincom: boolean
}

export interface Item {
  id: ID
  sku: string
  name: string
  category: ItemCategory
  unit: Unit
  minStock: number
  defaultLocationId: ID
  notes: string
  product?: ProductInfo // present when category === 'finished'
}

export interface StockLocation {
  id: ID
  code: string
  name: string
  description: string
  active: boolean
}

export type LotStatus = 'available' | 'quarantined' | 'rejected'

export type LotOrigin =
  | { kind: 'reception'; receptionId: ID; sourceId: ID }
  | { kind: 'production'; batchId: ID; outputId: ID }
  | { kind: 'purchase'; supplier: string; reference: string }
  | { kind: 'transfer'; parentLotId: ID }
  | { kind: 'opening'; note: string }

export interface StockLot {
  id: ID
  code: string // GRI-LOT-RW-0001 / GRI-LOT-FG-0001
  itemId: ID
  locationId: ID
  status: LotStatus
  origin: LotOrigin
  receivedAt: ISODateTime
  expiryDate?: ISODate
  statusReason?: string
  createdAt: ISODateTime
}

export type MovementType =
  | 'receiving'
  | 'production_consumption'
  | 'production_output'
  | 'transfer_out'
  | 'transfer_in'
  | 'customer_dispatch'
  | 'beneficiary_distribution'
  | 'return'
  | 'damage'
  | 'expiry'
  | 'adjustment'

export type RelatedType =
  | 'reception'
  | 'batch'
  | 'order'
  | 'distribution'
  | 'transfer'
  | 'adjustment'
  | 'purchase'
  | 'writeoff'

export interface StockMovement {
  id: ID
  ref: string // GRI-MOV-2026-00001
  at: ISODateTime
  type: MovementType
  itemId: ID
  lotId: ID
  /** Signed change to the lot balance: + into stock, − out of stock. */
  quantity: number
  fromLocationId?: ID
  toLocationId?: ID
  userId: ID
  relatedType: RelatedType
  relatedId: ID
  counterparty?: string // human-readable source / destination
  notes: string
  reversalOf?: ID
}

// ─── Production & quality ───────────────────────────────────────────────────

export type BatchStatus = 'draft' | 'in_progress' | 'awaiting_qc' | 'approved' | 'rejected' | 'cancelled'

export interface ProductionProcess {
  id: ID
  name: string
  productionType: ProductionType
  description: string
  stages: string[]
}

export interface BatchStage {
  name: string
  done: boolean
  at?: ISODateTime
  by?: ID
  notes?: string
}

export interface PlannedInput {
  lotId: ID
  quantity: number
}

export interface ProductionBatchInput {
  id: ID
  lotId: ID
  itemId: ID
  quantity: number
  movementId: ID
  at: ISODateTime
  by: ID
  returned?: boolean
}

export type OutputQcStatus = 'awaiting' | 'approved' | 'rejected' | 'quarantined'

export interface ProductionBatchOutput {
  id: ID
  itemId: ID
  quantity: number
  unit: Unit
  packaging: string
  notes: string
  lotId: ID
  qcStatus: OutputQcStatus
}

export interface ProductionBatch {
  id: ID
  ref: string // GRI-PRD-2026-00045
  processId: ID
  primaryItemId: ID
  supervisorId: ID
  startDate: ISODate
  plannedOutputQty: number
  plannedInputs: PlannedInput[]
  status: BatchStatus
  stages: BatchStage[]
  inputs: ProductionBatchInput[]
  outputs: ProductionBatchOutput[]
  lossesKg: number
  lossNotes: string
  otherMaterials: string
  notes: string
  startedAt?: ISODateTime
  completedAt?: ISODateTime
  closedAt?: ISODateTime
  costEstimateKes?: number
  cancelReason?: string
  history: StatusChange<BatchStatus>[]
  createdAt: ISODateTime
  createdBy: ID
}

export type QcDecision = 'awaiting' | 'approved' | 'rejected' | 'quarantined'

export interface QcResult {
  parameter: string
  value: string
  target: string
  pass: boolean
}

export interface QualityInspection {
  id: ID
  ref: string // GRI-QC-2026-0001
  batchId: ID
  outputId: ID
  lotId: ID
  itemId: ID
  sampleRef: string
  inspectionDate?: ISODate
  inspectorId?: ID
  results: QcResult[]
  notes: string
  attachments: string[]
  decision: QcDecision
  decidedAt?: ISODateTime
  reason: string
  createdAt: ISODateTime
}

// ─── Orders, payments & distributions ───────────────────────────────────────

export type OrderStatus =
  | 'draft'
  | 'confirmed'
  | 'reserved'
  | 'partially_dispatched'
  | 'dispatched'
  | 'completed'
  | 'cancelled'

export type CustomerRef = { kind: 'person'; id: ID } | { kind: 'organisation'; id: ID }

export interface LotAllocation {
  lotId: ID
  quantity: number // reserved from this lot
  dispatched: number
}

export interface OrderLine {
  id: ID
  itemId: ID
  quantity: number
  unitPriceKes: number
  allocations: LotAllocation[]
}

export interface Dispatch {
  id: ID
  ref: string // GRI-DSP-2026-0001
  at: ISODateTime
  by: ID
  lines: { lineId: ID; lotId: ID; quantity: number; movementId: ID }[]
  vehicleOrMethod: string
  notes: string
}

export interface CustomerOrder {
  id: ID
  ref: string // GRI-ORD-2026-0001
  customer: CustomerRef
  orderDate: ISODate
  status: OrderStatus
  lines: OrderLine[]
  dispatches: Dispatch[]
  deliveryNotes: string
  cancelReason?: string
  history: StatusChange<OrderStatus>[]
  createdAt: ISODateTime
  createdBy: ID
}

export type PaymentMethod = 'mpesa' | 'cash' | 'bank_transfer'
export type PaymentStatus = 'pending' | 'verified' | 'failed'

export interface PaymentRecord {
  id: ID
  ref: string // GRI-PAY-2026-0001
  orderId: ID
  customer: CustomerRef
  amountKes: number
  method: PaymentMethod
  transactionRef: string // mock reference
  status: PaymentStatus
  at: ISODateTime
  recordedBy: ID
  notes: string
}

export type AcknowledgementMethod = 'signature' | 'sms_confirmation' | 'thumbprint' | 'group_register'

export interface ProductDistribution {
  id: ID
  ref: string // GRI-DST-2026-0001
  personId: ID
  programmeId: ID
  date: ISODate
  issuedBy: ID
  acknowledgement: { method: AcknowledgementMethod; receivedBy: string; confirmed: boolean }
  lines: { id: ID; itemId: ID; lotId: ID; quantity: number; movementId: ID }[]
  notes: string
  createdAt: ISODateTime
}

// ─── Stock control ──────────────────────────────────────────────────────────

export type AdjustmentStatus = 'pending' | 'approved' | 'rejected'

export interface StockAdjustment {
  id: ID
  ref: string // GRI-ADJ-2026-0001
  lotId: ID
  itemId: ID
  recordedQty: number
  physicalQty: number
  difference: number
  reason: string
  movementType: 'adjustment' | 'damage' | 'expiry'
  countedBy: ID
  countedAt: ISODateTime
  status: AdjustmentStatus
  decidedBy?: ID
  decidedAt?: ISODateTime
  decisionNote?: string
  movementId?: ID
}

// ─── System ─────────────────────────────────────────────────────────────────

export type EntityType =
  | 'person'
  | 'organisation'
  | 'source'
  | 'collection'
  | 'reception'
  | 'lot'
  | 'item'
  | 'batch'
  | 'inspection'
  | 'order'
  | 'payment'
  | 'distribution'
  | 'adjustment'
  | 'programme'
  | 'settings'
  | 'system'

export interface ActivityLog {
  id: ID
  at: ISODateTime
  userId: ID
  action: string
  entityType: EntityType
  entityId: ID
  summary: string
  personIds?: ID[]
}

export interface AppNotification {
  id: ID
  at: ISODateTime
  title: string
  body: string
  link?: string
  kind: 'info' | 'success' | 'warning' | 'action'
  read: boolean
}

export interface Vehicle {
  id: ID
  registration: string
  description: string
  active: boolean
}

export interface SystemSettings {
  organisationName: string
  reserveOnConfirm: boolean
  defaultReceivingLocationId: ID
  lowStockAlerts: boolean
  collectionTeams: string[]
  contaminationGuidance: string
  demoMode: boolean
}

export interface DuplicateDismissal {
  a: ID
  b: ID
  by: ID
  at: ISODateTime
}

export interface Database {
  users: User[]
  people: Person[]
  farmerProfiles: FarmerProfile[]
  beneficiaryProfiles: BeneficiaryProfile[]
  organisations: Organisation[]
  programmes: Programme[]
  fieldNotes: FieldNote[]
  wasteSources: WasteSource[]
  collections: Collection[]
  receptions: WasteReception[]
  items: Item[]
  locations: StockLocation[]
  lots: StockLot[]
  movements: StockMovement[]
  processes: ProductionProcess[]
  batches: ProductionBatch[]
  inspections: QualityInspection[]
  orders: CustomerOrder[]
  payments: PaymentRecord[]
  distributions: ProductDistribution[]
  adjustments: StockAdjustment[]
  activity: ActivityLog[]
  notifications: AppNotification[]
  vehicles: Vehicle[]
  settings: SystemSettings
  duplicateDismissals: DuplicateDismissal[]
  counters: Record<string, number>
  meta: { seededAt: ISODateTime; seedVersion: number }
}

/** Context passed to every transaction: who did it and when. */
export interface TxContext {
  userId: ID
  now: ISODateTime
}
