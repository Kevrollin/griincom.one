/**
 * Central people & organisation directory.
 * A person exists once; farmer, beneficiary and customer are roles on that record.
 */
import type {
  BeneficiaryCategory,
  BeneficiaryProfile,
  Database,
  EligibilityStatus,
  FarmerProfile,
  Gender,
  ID,
  Organisation,
  OrganisationRelationship,
  OrganisationType,
  Person,
  PersonRole,
  TxContext,
} from '@/types'
import { uid } from '@/utils/id'
import { isValidKenyanPhone, nameSimilarity, normaliseName, normalisePhone } from '@/utils/text'
import { nairobiDateKey } from '@/utils/dates'
import { assertValid, BusinessRuleError, DuplicatePersonError, PermissionError, type PossibleDuplicate } from './errors'
import { getUser, logActivity, must, nextRef, requirePermission } from './core'
import { roleCan } from './permissions'
import { BENEFICIARY_CATEGORY_LABELS } from '@/data/labels'

// ─── Duplicate detection ────────────────────────────────────────────────────

export function findPossibleDuplicates(
  db: Database,
  input: { fullName: string; phone: string },
  excludeId?: ID,
): PossibleDuplicate[] {
  const phone = normalisePhone(input.phone)
  const out: PossibleDuplicate[] = []
  for (const p of db.people) {
    if (p.id === excludeId) continue
    if (phone.length >= 10 && normalisePhone(p.phone) === phone) {
      out.push({ personId: p.id, reason: 'phone', score: 1 })
      continue
    }
    if (input.fullName.trim().length >= 4) {
      const s = nameSimilarity(input.fullName, p.fullName)
      if (s >= 0.85) out.push({ personId: p.id, reason: 'name', score: s })
    }
  }
  return out.sort((a, b) => b.score - a.score)
}

/** Pairs of existing records that look like the same person (for admin review). */
export function duplicatePairs(db: Database): { a: Person; b: Person; reason: 'phone' | 'name'; score: number }[] {
  const dismissed = new Set(db.duplicateDismissals.map((d) => [d.a, d.b].sort().join('|')))
  const out: { a: Person; b: Person; reason: 'phone' | 'name'; score: number }[] = []
  for (let i = 0; i < db.people.length; i++) {
    for (let j = i + 1; j < db.people.length; j++) {
      const a = db.people[i]
      const b = db.people[j]
      if (dismissed.has([a.id, b.id].sort().join('|'))) continue
      if (normalisePhone(a.phone) === normalisePhone(b.phone)) out.push({ a, b, reason: 'phone', score: 1 })
      else {
        const s = nameSimilarity(a.fullName, b.fullName)
        if (s >= 0.85) out.push({ a, b, reason: 'name', score: s })
      }
    }
  }
  return out
}

export function dismissDuplicate(db: Database, ctx: TxContext, aId: ID, bId: ID) {
  requirePermission(db, ctx, 'people.resolveDuplicates')
  const [a, b] = [aId, bId].sort()
  db.duplicateDismissals.push({ a, b, by: ctx.userId, at: ctx.now })
  const pa = must(db.people.find((p) => p.id === aId), 'Person')
  const pb = must(db.people.find((p) => p.id === bId), 'Person')
  logActivity(db, ctx, {
    action: 'duplicate_resolved',
    entityType: 'person',
    entityId: pa.id,
    summary: `Confirmed ${pa.fullName} (${pa.ref}) and ${pb.fullName} (${pb.ref}) are different people`,
    personIds: [pa.id, pb.id],
  })
}

/**
 * Authorised resolution of a confirmed duplicate: the duplicate record is
 * deactivated and points to the record being kept. Nothing is merged
 * automatically — history stays on both records for a person to review.
 */
export function markAsDuplicate(db: Database, ctx: TxContext, duplicateId: ID, keepId: ID) {
  requirePermission(db, ctx, 'people.resolveDuplicates')
  if (duplicateId === keepId) throw new BusinessRuleError('Choose two different records.')
  const dup = must(db.people.find((p) => p.id === duplicateId), 'Person')
  const keep = must(db.people.find((p) => p.id === keepId), 'Person')
  dup.status = 'inactive'
  dup.notes = [dup.notes, `Duplicate of ${keep.fullName} (${keep.ref}) — marked ${ctx.now.slice(0, 10)}.`].filter(Boolean).join(' ')
  const [a, b] = [duplicateId, keepId].sort()
  db.duplicateDismissals.push({ a, b, by: ctx.userId, at: ctx.now })
  logActivity(db, ctx, {
    action: 'duplicate_marked',
    entityType: 'person',
    entityId: keep.id,
    summary: `Marked ${dup.fullName} (${dup.ref}) as a duplicate of ${keep.fullName} (${keep.ref}); the duplicate record is now inactive`,
    personIds: [dup.id, keep.id],
  })
}

// ─── Registration ───────────────────────────────────────────────────────────

export interface FarmerInput {
  farmSizeAcres: number
  crops: string[]
  livestock: string[]
  interests: string[]
  farmerGroup: string
}

export interface BeneficiaryInput {
  category: BeneficiaryCategory
  groupName: string
  groupSize?: number
  programmeIds: ID[]
  eligibility: EligibilityStatus
}

export interface PersonInput {
  fullName: string
  phone: string
  email?: string
  gender: Gender
  county: string
  subcounty: string
  ward: string
  village: string
  registrationDate: string
  registrationSource: string
  notes: string
  consentGiven: boolean
  roles: PersonRole[]
  farmer?: FarmerInput
  beneficiary?: BeneficiaryInput
  /** Set when an authorised employee confirms this is a different person from a possible match. */
  confirmedNotDuplicate?: boolean
}

export function validatePersonInput(input: PersonInput, opts: { requireLocation?: boolean } = {}) {
  const requireLocation = opts.requireLocation ?? true
  const email = input.email?.trim()
  assertValid({
    fullName: input.fullName.trim().length < 3 ? 'Enter the full name (at least first and last name).' : undefined,
    phone: !input.phone.trim()
      ? 'Phone number is required so we can find this person again.'
      : !isValidKenyanPhone(input.phone)
        ? 'Enter a Kenyan mobile number, e.g. 0712 345 678.'
        : undefined,
    email: email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'Enter a valid email address or leave it blank.' : undefined,
    county: requireLocation && !input.county ? 'Choose a county.' : undefined,
    subcounty: requireLocation && !input.subcounty.trim() ? 'Enter the sub-county.' : undefined,
    registrationSource: !input.registrationSource ? 'How did we meet this person?' : undefined,
    consentGiven: !input.consentGiven ? 'The person must agree to Griincom keeping their details.' : undefined,
    roles: input.roles.length === 0 ? 'Choose at least one relationship.' : undefined,
    farmSizeAcres:
      input.roles.includes('farmer') && input.farmer && (!(input.farmer.farmSizeAcres >= 0) || input.farmer.farmSizeAcres > 10000)
        ? 'Enter the farm size in acres (0 if unknown).'
        : undefined,
    crops:
      input.roles.includes('farmer') && input.farmer && input.farmer.crops.length === 0 && input.farmer.livestock.length === 0
        ? 'Add at least one crop or livestock type.'
        : undefined,
    programmeIds:
      input.roles.includes('beneficiary') && input.beneficiary && input.beneficiary.programmeIds.length === 0
        ? 'Link the beneficiary to a programme.'
        : undefined,
    groupName:
      input.roles.includes('beneficiary') &&
      input.beneficiary &&
      input.beneficiary.category !== 'individual' &&
      input.beneficiary.category !== 'household' &&
      !input.beneficiary.groupName.trim()
        ? `Enter the name of the ${BENEFICIARY_CATEGORY_LABELS[input.beneficiary.category].toLowerCase()}.`
        : undefined,
  })
}

function createFarmerProfile(db: Database, ctx: TxContext, personId: ID, f: FarmerInput, registeredAt: string): FarmerProfile {
  const profile: FarmerProfile = {
    personId,
    ref: nextRef(db, 'GRI-FRM', ctx, { yearly: false, pad: 5 }),
    farmSizeAcres: Number(f.farmSizeAcres) || 0,
    crops: [...f.crops],
    livestock: [...f.livestock],
    interests: [...f.interests],
    farmerGroup: f.farmerGroup.trim(),
    registeredAt,
  }
  db.farmerProfiles.push(profile)
  return profile
}

function createBeneficiaryProfile(db: Database, ctx: TxContext, personId: ID, b: BeneficiaryInput, registeredAt: string): BeneficiaryProfile {
  const profile: BeneficiaryProfile = {
    personId,
    ref: nextRef(db, 'GRI-BEN', ctx, { yearly: false, pad: 5 }),
    category: b.category,
    groupName: b.groupName.trim(),
    groupSize: b.groupSize,
    programmeIds: [...new Set(b.programmeIds)],
    eligibility: b.eligibility,
    registeredAt,
  }
  db.beneficiaryProfiles.push(profile)
  return profile
}

export function registerPerson(db: Database, ctx: TxContext, input: PersonInput, opts: { requireLocation?: boolean } = {}): Person {
  requirePermission(db, ctx, 'people.register')
  validatePersonInput(input, opts)

  const matches = findPossibleDuplicates(db, input)
  const strong = matches.filter((m) => m.reason === 'phone')
  if (matches.length > 0 && !input.confirmedNotDuplicate) throw new DuplicatePersonError(matches)
  if (strong.length > 0 && input.confirmedNotDuplicate) {
    const user = getUser(db, ctx.userId)
    if (!user || !roleCan(user.role, 'people.resolveDuplicates')) {
      throw new PermissionError('Only an Administrator, Management or Field Officer can register a person whose phone number is already on file.')
    }
  }

  const roles = [...new Set(input.roles)]
  const person: Person = {
    id: uid(),
    ref: nextRef(db, 'GRI-PPL', ctx, { yearly: false, pad: 5 }),
    fullName: input.fullName.trim().replace(/\s+/g, ' '),
    phone: normalisePhone(input.phone),
    email: input.email?.trim() || undefined,
    gender: input.gender,
    county: input.county,
    subcounty: input.subcounty.trim(),
    ward: input.ward.trim(),
    village: input.village.trim(),
    registrationDate: input.registrationDate || nairobiDateKey(ctx.now),
    registrationSource: input.registrationSource,
    roles,
    status: 'active',
    notes: input.notes.trim(),
    consentGiven: input.consentGiven,
    consentDate: input.consentGiven ? input.registrationDate || nairobiDateKey(ctx.now) : undefined,
    createdAt: ctx.now,
    createdBy: ctx.userId,
  }
  db.people.push(person)

  const parts: string[] = []
  if (roles.includes('farmer')) {
    const fp = createFarmerProfile(db, ctx, person.id, input.farmer ?? emptyFarmer(), person.registrationDate)
    parts.push(`farmer ${fp.ref}`)
  }
  if (roles.includes('beneficiary')) {
    const bp = createBeneficiaryProfile(db, ctx, person.id, input.beneficiary ?? emptyBeneficiary(), person.registrationDate)
    parts.push(`beneficiary ${bp.ref}`)
  }
  if (roles.includes('customer')) parts.push('customer')

  logActivity(db, ctx, {
    action: 'person_registered',
    entityType: 'person',
    entityId: person.id,
    summary: `Registered ${person.fullName} (${person.ref}) as ${parts.join(', ')}${input.confirmedNotDuplicate && matches.length ? ' — confirmed as a different person from a possible match' : ''}`,
    personIds: [person.id],
  })
  return person
}

export function emptyFarmer(): FarmerInput {
  return { farmSizeAcres: 0, crops: [], livestock: [], interests: [], farmerGroup: '' }
}

export function emptyBeneficiary(): BeneficiaryInput {
  return { category: 'individual', groupName: '', programmeIds: [], eligibility: 'eligible' }
}

/** Give an existing person the farmer role — never creates a second person record. */
export function addFarmerRole(db: Database, ctx: TxContext, personId: ID, farmer: FarmerInput) {
  requirePermission(db, ctx, 'people.register')
  const person = must(db.people.find((p) => p.id === personId), 'Person')
  if (db.farmerProfiles.some((f) => f.personId === personId)) throw new BusinessRuleError(`${person.fullName} is already a registered farmer.`)
  assertValid({
    crops: farmer.crops.length === 0 && farmer.livestock.length === 0 ? 'Add at least one crop or livestock type.' : undefined,
  })
  const fp = createFarmerProfile(db, ctx, personId, farmer, nairobiDateKey(ctx.now))
  if (!person.roles.includes('farmer')) person.roles.push('farmer')
  logActivity(db, ctx, {
    action: 'role_added',
    entityType: 'person',
    entityId: personId,
    summary: `${person.fullName} registered as a farmer (${fp.ref}) using the existing person record`,
    personIds: [personId],
  })
}

/** Give an existing person (e.g. a farmer) the beneficiary role on the same record. */
export function addBeneficiaryRole(db: Database, ctx: TxContext, personId: ID, b: BeneficiaryInput) {
  requirePermission(db, ctx, 'people.register')
  const person = must(db.people.find((p) => p.id === personId), 'Person')
  if (db.beneficiaryProfiles.some((x) => x.personId === personId)) throw new BusinessRuleError(`${person.fullName} is already a beneficiary.`)
  assertValid({ programmeIds: b.programmeIds.length === 0 ? 'Link the beneficiary to a programme.' : undefined })
  const bp = createBeneficiaryProfile(db, ctx, personId, b, nairobiDateKey(ctx.now))
  if (!person.roles.includes('beneficiary')) person.roles.push('beneficiary')
  logActivity(db, ctx, {
    action: 'role_added',
    entityType: 'person',
    entityId: personId,
    summary: `${person.fullName} added as a beneficiary (${bp.ref}) using the existing person record`,
    personIds: [personId],
  })
}

export function enrolInProgramme(db: Database, ctx: TxContext, personId: ID, programmeId: ID) {
  requirePermission(db, ctx, 'people.register')
  const bp = must(db.beneficiaryProfiles.find((b) => b.personId === personId), 'Beneficiary profile')
  const prog = must(db.programmes.find((p) => p.id === programmeId), 'Programme')
  if (!bp.programmeIds.includes(programmeId)) bp.programmeIds.push(programmeId)
  logActivity(db, ctx, { action: 'programme_enrolled', entityType: 'person', entityId: personId, summary: `Enrolled in ${prog.name}`, personIds: [personId] })
}

export interface PersonUpdate {
  fullName: string
  phone: string
  email?: string
  gender: Gender
  county: string
  subcounty: string
  ward: string
  village: string
  notes: string
  status: Person['status']
  farmer?: FarmerInput
  beneficiary?: Pick<BeneficiaryInput, 'category' | 'groupName' | 'groupSize' | 'eligibility'>
}

export function updatePerson(db: Database, ctx: TxContext, personId: ID, input: PersonUpdate) {
  requirePermission(db, ctx, 'people.register')
  const person = must(db.people.find((p) => p.id === personId), 'Person')
  assertValid({
    fullName: input.fullName.trim().length < 3 ? 'Enter the full name.' : undefined,
    phone: !isValidKenyanPhone(input.phone) ? 'Enter a Kenyan mobile number, e.g. 0712 345 678.' : undefined,
    county: !input.county ? 'Choose a county.' : undefined,
  })
  const phone = normalisePhone(input.phone)
  const clash = db.people.find((p) => p.id !== personId && normalisePhone(p.phone) === phone)
  if (clash) throw new BusinessRuleError(`That phone number already belongs to ${clash.fullName} (${clash.ref}).`)
  const changes: string[] = []
  if (person.fullName !== input.fullName.trim()) changes.push('name')
  if (person.phone !== phone) changes.push('phone')
  if (person.status !== input.status) changes.push(`status → ${input.status}`)
  Object.assign(person, {
    fullName: input.fullName.trim(),
    phone,
    email: input.email?.trim() || undefined,
    gender: input.gender,
    county: input.county,
    subcounty: input.subcounty.trim(),
    ward: input.ward.trim(),
    village: input.village.trim(),
    notes: input.notes,
    status: input.status,
  })
  if (input.farmer) {
    const fp = db.farmerProfiles.find((f) => f.personId === personId)
    if (fp) Object.assign(fp, { ...input.farmer, farmSizeAcres: Number(input.farmer.farmSizeAcres) || 0 })
  }
  if (input.beneficiary) {
    const bp = db.beneficiaryProfiles.find((b) => b.personId === personId)
    if (bp) Object.assign(bp, input.beneficiary)
  }
  logActivity(db, ctx, {
    action: 'person_updated',
    entityType: 'person',
    entityId: personId,
    summary: `Updated profile of ${person.fullName}${changes.length ? ` (${changes.join(', ')})` : ''}`,
    personIds: [personId],
  })
}

export function addFieldNote(db: Database, ctx: TxContext, personId: ID, text: string) {
  requirePermission(db, ctx, 'people.register')
  const person = must(db.people.find((p) => p.id === personId), 'Person')
  assertValid({ text: text.trim().length < 3 ? 'Write a short note.' : undefined })
  db.fieldNotes.unshift({ id: uid(), personId, text: text.trim(), at: ctx.now, by: ctx.userId })
  logActivity(db, ctx, { action: 'field_note', entityType: 'person', entityId: personId, summary: `Field note added for ${person.fullName}`, personIds: [personId] })
}

/** Mark a person as a customer once they actually buy (first dispatch or verified payment). */
export function markCustomer(db: Database, ctx: TxContext, personId: ID) {
  const person = db.people.find((p) => p.id === personId)
  if (person && !person.roles.includes('customer')) {
    person.roles.push('customer')
    logActivity(db, ctx, {
      action: 'became_customer',
      entityType: 'person',
      entityId: personId,
      summary: `${person.fullName} is now recognised as a customer`,
      personIds: [personId],
    })
  }
}

// ─── Organisations ──────────────────────────────────────────────────────────

export interface OrganisationInput {
  name: string
  type: OrganisationType
  phone: string
  email?: string
  location: string
  county: string
  notes: string
  relationships: OrganisationRelationship[]
}

export function findOrganisationByName(db: Database, name: string): Organisation | undefined {
  const n = normaliseName(name)
  return db.organisations.find((o) => normaliseName(o.name) === n)
}

export function registerOrganisation(db: Database, ctx: TxContext, input: OrganisationInput): Organisation {
  assertValid({
    name: input.name.trim().length < 3 ? 'Enter the organisation name.' : undefined,
    phone: input.phone && !isValidKenyanPhone(input.phone) ? 'Enter a valid phone number or leave it blank.' : undefined,
  })
  const existing = findOrganisationByName(db, input.name)
  if (existing) {
    for (const r of input.relationships) if (!existing.relationships.includes(r)) existing.relationships.push(r)
    return existing
  }
  const org: Organisation = {
    id: uid(),
    ref: nextRef(db, 'GRI-ORG', ctx, { yearly: false }),
    name: input.name.trim(),
    type: input.type,
    phone: input.phone ? normalisePhone(input.phone) : '',
    email: input.email?.trim() || undefined,
    location: input.location.trim(),
    county: input.county,
    relationships: [...new Set(input.relationships)],
    status: 'active',
    notes: input.notes,
    createdAt: ctx.now,
  }
  db.organisations.push(org)
  logActivity(db, ctx, { action: 'organisation_registered', entityType: 'organisation', entityId: org.id, summary: `Registered organisation ${org.name} (${org.ref})` })
  return org
}

export function updateOrganisation(db: Database, ctx: TxContext, id: ID, input: OrganisationInput & { status: Organisation['status'] }) {
  requirePermission(db, ctx, 'people.register')
  const org = must(db.organisations.find((o) => o.id === id), 'Organisation')
  assertValid({ name: input.name.trim().length < 3 ? 'Enter the organisation name.' : undefined })
  const clash = findOrganisationByName(db, input.name)
  if (clash && clash.id !== id) throw new BusinessRuleError(`Another organisation is already called ${clash.name}.`)
  Object.assign(org, {
    name: input.name.trim(),
    type: input.type,
    phone: input.phone ? normalisePhone(input.phone) : '',
    email: input.email?.trim() || undefined,
    location: input.location,
    county: input.county,
    notes: input.notes,
    relationships: [...new Set(input.relationships)],
    status: input.status,
  })
  logActivity(db, ctx, { action: 'organisation_updated', entityType: 'organisation', entityId: id, summary: `Updated organisation ${org.name}` })
}

export function markOrganisationCustomer(db: Database, orgId: ID) {
  const org = db.organisations.find((o) => o.id === orgId)
  if (org && !org.relationships.includes('customer')) org.relationships.push('customer')
}
