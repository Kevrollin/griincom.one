import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ShieldCheck, UserCheck, Users } from 'lucide-react'
import type { BeneficiaryCategory, EligibilityStatus, Gender, ID, PersonRole } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Checkbox, ChipSelect, Field, FormSection, Input, Notice, NumberInput, Select, Textarea } from '@/components/ui/Field'
import { Badge } from '@/components/ui/Badge'
import { useDatabase, useTx, useCan } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { useForm } from '@/features/common/useForm'
import { findPossibleDuplicates, registerPerson, type PersonInput } from '@/services/people'
import { COUNTIES, CROPS, FARMING_INTERESTS, LIVESTOCK, NAKURU_SUBCOUNTIES, REGISTRATION_SOURCES } from '@/data/kenya'
import { BENEFICIARY_CATEGORY_LABELS, ELIGIBILITY, GENDER_LABELS, PERSON_ROLE_LABELS } from '@/data/labels'
import { nairobiDateKey } from '@/utils/dates'
import { fmtPhone } from '@/utils/text'
import { PermissionNote } from '@/features/common/PermissionNote'

interface Props {
  onClose: () => void
  preset?: PersonRole
  /** Called with the new (or chosen existing) person — used by the order form. */
  onSelected?: (personId: ID) => void
  compact?: boolean
  initialName?: string
  tour?: boolean
}

interface Values {
  fullName: string
  phone: string
  email: string
  gender: Gender
  county: string
  subcounty: string
  ward: string
  village: string
  roles: PersonRole[]
  farmSizeAcres: number | ''
  crops: string[]
  livestock: string[]
  interests: string[]
  farmerGroup: string
  category: BeneficiaryCategory
  groupName: string
  groupSize: number | ''
  programmeIds: ID[]
  eligibility: EligibilityStatus
  registrationSource: string
  registrationDate: string
  notes: string
  consentGiven: boolean
  confirmedNotDuplicate: boolean
}

export function PersonForm({ onClose, preset = 'farmer', onSelected, compact, initialName = '' }: Props) {
  const db = useDatabase()
  const tx = useTx()
  const navigate = useNavigate()
  const openForm = useUi((s) => s.openForm)
  const canResolve = useCan('people.resolveDuplicates')
  const { values: v, set, errors, setErrors } = useForm<Values>({
    fullName: initialName,
    phone: /^[\d\s+]+$/.test(initialName) ? initialName : '',
    email: '',
    gender: 'unspecified',
    county: 'Nakuru',
    subcounty: '',
    ward: '',
    village: '',
    roles: [preset],
    farmSizeAcres: '',
    crops: [],
    livestock: [],
    interests: [],
    farmerGroup: '',
    category: 'individual',
    groupName: '',
    groupSize: '',
    programmeIds: [],
    eligibility: 'eligible',
    registrationSource: compact ? 'Order desk' : preset === 'beneficiary' ? 'Programme enrolment' : 'Field visit',
    registrationDate: nairobiDateKey(new Date()),
    notes: '',
    consentGiven: false,
    confirmedNotDuplicate: false,
  })
  const [, setTick] = useState(0)

  const matches = useMemo(() => findPossibleDuplicates(db, { fullName: v.fullName, phone: v.phone }), [db, v.fullName, v.phone])
  const phoneMatch = matches.some((m) => m.reason === 'phone')
  const isNakuru = v.county === 'Nakuru'
  const wards = isNakuru ? NAKURU_SUBCOUNTIES[v.subcounty] ?? [] : []
  const isFarmer = v.roles.includes('farmer')
  const isBen = v.roles.includes('beneficiary')
  const isGroup = isBen && !['individual', 'household'].includes(v.category)

  const toggleRole = (r: PersonRole, on: boolean) => set('roles', on ? [...new Set([...v.roles, r])] : v.roles.filter((x) => x !== r))

  const chooseExisting = (personId: ID) => {
    const person = db.people.find((p) => p.id === personId)!
    if (onSelected) {
      onSelected(personId)
      onClose()
      return
    }
    const needsRole = v.roles.find((r) => r !== 'customer' && !person.roles.includes(r))
    onClose()
    navigate(`/people/${personId}`)
    if (needsRole) openForm('addRole', { personId, role: needsRole })
  }

  const submit = () => {
    const input: PersonInput = {
      fullName: v.fullName,
      phone: v.phone,
      email: v.email,
      gender: v.gender,
      county: v.county,
      subcounty: v.subcounty,
      ward: v.ward,
      village: v.village,
      registrationDate: v.registrationDate,
      registrationSource: v.registrationSource,
      notes: v.notes,
      consentGiven: v.consentGiven,
      roles: v.roles,
      farmer: isFarmer ? { farmSizeAcres: Number(v.farmSizeAcres) || 0, crops: v.crops, livestock: v.livestock, interests: v.interests, farmerGroup: v.farmerGroup } : undefined,
      beneficiary: isBen ? { category: v.category, groupName: v.groupName, groupSize: v.groupSize === '' ? undefined : Number(v.groupSize), programmeIds: v.programmeIds, eligibility: v.eligibility } : undefined,
      confirmedNotDuplicate: v.confirmedNotDuplicate,
    }
    const r = tx((d, ctx) => registerPerson(d, ctx, input, { requireLocation: !compact }), {
      onFieldErrors: setErrors,
      onDuplicate: () => setTick((t) => t + 1),
      success: (p) => `${p.fullName} registered`,
      successBody: (p) => `Central record ${p.ref} created${isFarmer ? ' with a farmer profile' : ''}${isBen ? ' and beneficiary profile' : ''}.`,
      successAction: (p) => (onSelected ? undefined : { label: 'Open profile', to: `/people/${p.id}` }),
    })
    if (r.ok) {
      onSelected?.(r.result.id)
      onClose()
    }
  }

  const title = compact ? 'Register new customer' : isBen && !isFarmer ? 'Register beneficiary' : isFarmer ? 'Register farmer' : 'Register person'

  return (
    <Sheet
      open
      onClose={onClose}
      size="lg"
      title={title}
      description="One central record per person. Farmer, beneficiary and customer are roles on the same record."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" icon={UserCheck} onClick={submit} disabled={matches.length > 0 && !v.confirmedNotDuplicate}>
            Save {compact ? 'customer' : 'registration'}
          </Button>
        </>
      }
    >
      <div className="space-y-7">
        <PermissionNote permission="people.register" />
        <FormSection title="Who is this?" description="We search for an existing record as you type the name and phone number.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required error={errors.fullName} className="sm:col-span-2">
              {(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={v.fullName} onChange={(e) => set('fullName', e.target.value)} autoComplete="off" placeholder="e.g. Jane Wanjiku" data-autofocus />}
            </Field>
            <Field label="Phone number" required error={errors.phone} hint="Mobile number used to find this person again.">
              {(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} type="tel" inputMode="tel" value={v.phone} onChange={(e) => set('phone', e.target.value)} placeholder="07XX XXX XXX" />}
            </Field>
            <Field label="Email" optional error={errors.email}>
              {(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} type="email" value={v.email} onChange={(e) => set('email', e.target.value)} />}
            </Field>
          </div>

          {matches.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5" role="status">
              <p className="flex items-center gap-2 text-sm font-semibold text-amber-800">
                <Users className="size-4" aria-hidden />
                {phoneMatch ? 'This phone number is already registered' : 'A similar name is already registered'}
              </p>
              <p className="mt-0.5 text-xs text-amber-800">Use the existing record to avoid creating a duplicate.</p>
              <ul className="mt-3 space-y-2">
                {matches.slice(0, 4).map((m) => {
                  const p = db.people.find((x) => x.id === m.personId)!
                  return (
                    <li key={m.personId} className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-surface px-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">
                          {p.fullName} <span className="font-mono text-xs text-muted">{p.ref}</span>
                        </p>
                        <p className="text-xs text-muted">
                          {fmtPhone(p.phone)} · {p.subcounty || p.county} · {m.reason === 'phone' ? 'same phone number' : `${Math.round(m.score * 100)}% name match`}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {p.roles.map((r) => (
                            <Badge key={r} tone="green" dot={false}>
                              {PERSON_ROLE_LABELS[r]}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <Button size="sm" variant="primary" onClick={() => chooseExisting(p.id)}>
                        Use this record
                      </Button>
                    </li>
                  )
                })}
              </ul>
              <div className="mt-3 border-t border-amber-200 pt-2">
                {phoneMatch && !canResolve ? (
                  <p className="text-xs text-amber-800">Only an Administrator, Management or Field Officer can register a second person with a phone number that is already on file.</p>
                ) : (
                  <Checkbox
                    checked={v.confirmedNotDuplicate}
                    onChange={(c) => set('confirmedNotDuplicate', c)}
                    label="I have checked — this is a different person"
                    description="A new record will be created. Duplicates can also be reviewed later under Administration."
                  />
                )}
              </div>
            </div>
          )}

          {!compact && (
            <Field label="Gender" optional>
              {(id) => (
                <Select id={id} value={v.gender} onChange={(e) => set('gender', e.target.value as Gender)}>
                  {Object.entries(GENDER_LABELS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
        </FormSection>

        <FormSection title="Location">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="County" required={!compact} error={errors.county}>
              {(id, d, inv) => (
                <Select id={id} aria-describedby={d} invalid={inv} value={v.county} onChange={(e) => { set('county', e.target.value); set('subcounty', ''); set('ward', '') }}>
                  {COUNTIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Sub-county" required={!compact} error={errors.subcounty}>
              {(id, d, inv) =>
                isNakuru ? (
                  <Select id={id} aria-describedby={d} invalid={inv} value={v.subcounty} onChange={(e) => { set('subcounty', e.target.value); set('ward', '') }}>
                    <option value="">Choose…</option>
                    {Object.keys(NAKURU_SUBCOUNTIES).map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </Select>
                ) : (
                  <Input id={id} aria-describedby={d} invalid={inv} value={v.subcounty} onChange={(e) => set('subcounty', e.target.value)} />
                )
              }
            </Field>
            <Field label="Ward" optional>
              {(id) =>
                wards.length ? (
                  <Select id={id} value={v.ward} onChange={(e) => set('ward', e.target.value)}>
                    <option value="">Choose…</option>
                    {wards.map((w) => (
                      <option key={w}>{w}</option>
                    ))}
                  </Select>
                ) : (
                  <Input id={id} value={v.ward} onChange={(e) => set('ward', e.target.value)} />
                )
              }
            </Field>
            <Field label="Village / area" optional>
              {(id) => <Input id={id} value={v.village} onChange={(e) => set('village', e.target.value)} />}
            </Field>
          </div>
        </FormSection>

        <FormSection title="Relationship with Griincom" description="Tick every role that applies. A person can hold several roles on one record.">
          <div className="grid gap-1 sm:grid-cols-3">
            {(['farmer', 'beneficiary', 'customer'] as PersonRole[]).map((r) => (
              <Checkbox
                key={r}
                checked={v.roles.includes(r)}
                onChange={(c) => toggleRole(r, c)}
                label={PERSON_ROLE_LABELS[r]}
                description={r === 'farmer' ? 'Farms and receives services' : r === 'beneficiary' ? 'Supported through a programme' : 'Buys products'}
              />
            ))}
          </div>
          {errors.roles && <p className="text-xs font-medium text-danger-700">{errors.roles}</p>}
        </FormSection>

        {isFarmer && (
          <FormSection title="Farm details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Farm size" error={errors.farmSizeAcres} hint="Approximate, in acres. Use 0 if unknown.">
                {(id, d, inv) => <NumberInput id={id} aria-describedby={d} invalid={inv} value={v.farmSizeAcres} onChange={(x) => set('farmSizeAcres', x)} suffix="acres" step={0.25} />}
              </Field>
              <Field label="Farmer group" optional>
                {(id) => <Input id={id} value={v.farmerGroup} onChange={(e) => set('farmerGroup', e.target.value)} placeholder="e.g. Gilgil Organic Growers" />}
              </Field>
            </div>
            <Field label="Crops grown" error={errors.crops}>
              {() => <ChipSelect options={CROPS} value={v.crops} onChange={(x) => set('crops', x)} allowCustom />}
            </Field>
            <Field label="Livestock" optional>
              {() => <ChipSelect options={LIVESTOCK} value={v.livestock} onChange={(x) => set('livestock', x)} allowCustom />}
            </Field>
            <Field label="Interested in" optional>
              {() => <ChipSelect options={FARMING_INTERESTS} value={v.interests} onChange={(x) => set('interests', x)} />}
            </Field>
          </FormSection>
        )}

        {isBen && (
          <FormSection title="Beneficiary details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Beneficiary type">
                {(id) => (
                  <Select id={id} value={v.category} onChange={(e) => set('category', e.target.value as BeneficiaryCategory)}>
                    {Object.entries(BENEFICIARY_CATEGORY_LABELS).map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Eligibility">
                {(id) => (
                  <Select id={id} value={v.eligibility} onChange={(e) => set('eligibility', e.target.value as EligibilityStatus)}>
                    {Object.entries(ELIGIBILITY).map(([k, l]) => (
                      <option key={k} value={k}>
                        {l.label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              {isGroup && (
                <>
                  <Field label="Group or institution name" required error={errors.groupName} hint="This person is the contact who receives support on the group's behalf.">
                    {(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={v.groupName} onChange={(e) => set('groupName', e.target.value)} />}
                  </Field>
                  <Field label="Number of members" optional>
                    {(id) => <NumberInput id={id} value={v.groupSize} onChange={(x) => set('groupSize', x)} step={1} />}
                  </Field>
                </>
              )}
            </div>
            <Field label="Programmes" required error={errors.programmeIds}>
              {() => (
                <div className="grid gap-1 sm:grid-cols-2">
                  {db.programmes
                    .filter((p) => p.status === 'active')
                    .map((p) => (
                      <Checkbox
                        key={p.id}
                        checked={v.programmeIds.includes(p.id)}
                        onChange={(c) => set('programmeIds', c ? [...v.programmeIds, p.id] : v.programmeIds.filter((x) => x !== p.id))}
                        label={p.name}
                        description={p.partner}
                      />
                    ))}
                </div>
              )}
            </Field>
          </FormSection>
        )}

        <FormSection title="Registration">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="How did we meet?" required error={errors.registrationSource}>
              {(id, d, inv) => (
                <Select id={id} aria-describedby={d} invalid={inv} value={v.registrationSource} onChange={(e) => set('registrationSource', e.target.value)}>
                  {REGISTRATION_SOURCES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Registration date">
              {(id) => <Input id={id} type="date" value={v.registrationDate} max={nairobiDateKey(new Date())} onChange={(e) => set('registrationDate', e.target.value)} />}
            </Field>
          </div>
          <Field label="Notes" optional>
            {(id) => <Textarea id={id} value={v.notes} onChange={(e) => set('notes', e.target.value)} rows={2} />}
          </Field>
          <Notice tone="info" icon={<ShieldCheck className="size-4" />} title="Privacy">
            Griincom keeps these contact and farm details to provide services and programme support. National ID numbers are not collected. The person can ask for their details to be corrected or removed at any time.
          </Notice>
          <div>
            <Checkbox checked={v.consentGiven} onChange={(c) => set('consentGiven', c)} label="The person agreed to Griincom keeping their details" />
            {errors.consentGiven && <p className="text-xs font-medium text-danger-700">{errors.consentGiven}</p>}
          </div>
        </FormSection>
      </div>
    </Sheet>
  )
}
