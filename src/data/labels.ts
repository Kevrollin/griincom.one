import type {
  AcknowledgementMethod,
  BatchStatus,
  BeneficiaryCategory,
  CollectionArrangement,
  CollectionStatus,
  ContaminationLevel,
  EligibilityStatus,
  ItemCategory,
  LotStatus,
  MovementType,
  OrderStatus,
  OrganisationType,
  OutputQcStatus,
  PaymentMethod,
  PaymentStatus,
  PersonRole,
  ProductionType,
  QcDecision,
  RoleKey,
  WasteSourceType,
  AdjustmentStatus,
  Gender,
} from '@/types'

export type Tone = 'neutral' | 'green' | 'blue' | 'amber' | 'red' | 'violet' | 'teal'

export const ROLE_LABELS: Record<RoleKey, string> = {
  administrator: 'Administrator',
  management: 'Management',
  operations: 'Operations Officer',
  production: 'Production Officer',
  quality: 'Quality Officer',
  stores: 'Stores Officer',
  field: 'Farmer / Field Officer',
}

export const ROLE_DESCRIPTIONS: Record<RoleKey, string> = {
  administrator: 'Full access, including settings and demo reset.',
  management: 'Oversight, reports and approval of stock adjustments.',
  operations: 'Waste sources, collection scheduling and receiving.',
  production: 'Production batches, material use and outputs.',
  quality: 'Quality inspections and release of finished stock.',
  stores: 'Stock, receiving, orders, dispatch and stocktakes.',
  field: 'Farmer and beneficiary registration, orders and distributions.',
}

export const PERSON_ROLE_LABELS: Record<PersonRole, string> = {
  farmer: 'Farmer',
  beneficiary: 'Beneficiary',
  customer: 'Customer',
}

export const GENDER_LABELS: Record<Gender, string> = {
  female: 'Female',
  male: 'Male',
  other: 'Other',
  unspecified: 'Prefer not to say',
}

export const WASTE_SOURCE_TYPE_LABELS: Record<WasteSourceType, string> = {
  market: 'Market',
  hotel: 'Hotel',
  restaurant: 'Restaurant',
  household: 'Households',
  school: 'School',
  institution: 'Institution',
  farm: 'Farm',
  food_processor: 'Food processing business',
  other: 'Other approved supplier',
}

export const ORG_TYPE_LABELS: Record<OrganisationType, string> = {
  market: 'Market',
  hotel: 'Hotel',
  restaurant: 'Restaurant',
  school: 'School',
  institution: 'Institution',
  farm: 'Farm',
  food_processor: 'Food processor',
  business: 'Business',
  partner: 'Agricultural partner',
  community_group: 'Community group',
  other: 'Other',
}

export const ARRANGEMENT_LABELS: Record<CollectionArrangement, string> = {
  daily: 'Daily',
  twice_weekly: 'Twice a week',
  weekly: 'Weekly',
  fortnightly: 'Every two weeks',
  on_call: 'On call',
}

export const COLLECTION_STATUS: Record<CollectionStatus, { label: string; tone: Tone }> = {
  scheduled: { label: 'Scheduled', tone: 'neutral' },
  assigned: { label: 'Assigned', tone: 'blue' },
  in_progress: { label: 'In progress', tone: 'violet' },
  collected: { label: 'Collected', tone: 'amber' },
  received: { label: 'Received', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'red' },
}

export const CONTAMINATION: Record<ContaminationLevel, { label: string; tone: Tone; hint: string }> = {
  none: { label: 'None', tone: 'green', hint: 'Clean, well-separated organic waste.' },
  low: { label: 'Low', tone: 'teal', hint: 'A few non-organic items removed by hand.' },
  moderate: { label: 'Moderate', tone: 'amber', hint: 'Noticeable plastics, glass or other contaminants.' },
  high: { label: 'High', tone: 'red', hint: 'Heavily mixed; most of the load could not be used.' },
}

export const ITEM_CATEGORY_LABELS: Record<ItemCategory, string> = {
  raw_waste: 'Raw waste',
  raw_material: 'Other raw materials',
  wip: 'Work in progress',
  finished: 'Finished products',
  packaging: 'Packaging materials',
  supply: 'Other supplies',
}

export const PRODUCTION_TYPE_LABELS: Record<ProductionType, string> = {
  bsf_bioconversion: 'BSF bioconversion',
  composting: 'Composting & granulation',
  fermentation: 'Fermentation',
  botanical_extraction: 'Botanical extraction',
  other: 'Other process',
}

export const LOT_STATUS: Record<LotStatus, { label: string; tone: Tone }> = {
  available: { label: 'Available', tone: 'green' },
  quarantined: { label: 'Quarantined', tone: 'amber' },
  rejected: { label: 'Rejected', tone: 'red' },
}

export const MOVEMENT_LABELS: Record<MovementType, { label: string; tone: Tone }> = {
  receiving: { label: 'Receiving', tone: 'green' },
  production_consumption: { label: 'Production consumption', tone: 'violet' },
  production_output: { label: 'Production output', tone: 'teal' },
  transfer_out: { label: 'Transfer out', tone: 'blue' },
  transfer_in: { label: 'Transfer in', tone: 'blue' },
  customer_dispatch: { label: 'Customer dispatch', tone: 'amber' },
  beneficiary_distribution: { label: 'Beneficiary distribution', tone: 'amber' },
  return: { label: 'Return', tone: 'teal' },
  damage: { label: 'Damage', tone: 'red' },
  expiry: { label: 'Expiry', tone: 'red' },
  adjustment: { label: 'Approved adjustment', tone: 'neutral' },
}

export const BATCH_STATUS: Record<BatchStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  in_progress: { label: 'In progress', tone: 'blue' },
  awaiting_qc: { label: 'Awaiting quality inspection', tone: 'amber' },
  approved: { label: 'Approved', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}

export const OUTPUT_QC: Record<OutputQcStatus, { label: string; tone: Tone }> = {
  awaiting: { label: 'Awaiting inspection', tone: 'amber' },
  approved: { label: 'Approved', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
  quarantined: { label: 'On hold', tone: 'violet' },
}

export const QC_DECISION: Record<QcDecision, { label: string; tone: Tone }> = {
  awaiting: { label: 'Awaiting inspection', tone: 'amber' },
  approved: { label: 'Approved', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
  quarantined: { label: 'Quarantined (hold)', tone: 'violet' },
}

export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  confirmed: { label: 'Confirmed', tone: 'blue' },
  reserved: { label: 'Stock reserved', tone: 'violet' },
  partially_dispatched: { label: 'Partially dispatched', tone: 'amber' },
  dispatched: { label: 'Dispatched', tone: 'teal' },
  completed: { label: 'Completed', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'red' },
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  mpesa: 'M-Pesa',
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
}

export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Pending', tone: 'amber' },
  verified: { label: 'Verified', tone: 'green' },
  failed: { label: 'Failed', tone: 'red' },
}

export const BENEFICIARY_CATEGORY_LABELS: Record<BeneficiaryCategory, string> = {
  individual: 'Individual',
  youth_group: 'Youth group',
  womens_group: "Women's group",
  community_group: 'Community group',
  institution: 'Institution',
  household: 'Household',
}

export const ELIGIBILITY: Record<EligibilityStatus, { label: string; tone: Tone }> = {
  eligible: { label: 'Eligible', tone: 'green' },
  pending_review: { label: 'Pending review', tone: 'amber' },
  not_eligible: { label: 'Not eligible', tone: 'red' },
}

export const ACK_METHOD_LABELS: Record<AcknowledgementMethod, string> = {
  signature: 'Signed delivery note',
  sms_confirmation: 'SMS confirmation',
  thumbprint: 'Thumbprint',
  group_register: 'Group register signed',
}

export const ADJUSTMENT_STATUS: Record<AdjustmentStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Awaiting approval', tone: 'amber' },
  approved: { label: 'Approved', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
}
