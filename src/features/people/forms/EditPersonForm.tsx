import type { BeneficiaryCategory, EligibilityStatus, Gender, ID, RecordStatus } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { ChipSelect, Field, Input, NumberInput, Select, Textarea, FormSection } from '@/components/ui/Field'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { updatePerson } from '@/services/people'
import { COUNTIES, CROPS, FARMING_INTERESTS, LIVESTOCK, NAKURU_SUBCOUNTIES } from '@/data/kenya'
import { BENEFICIARY_CATEGORY_LABELS, ELIGIBILITY, GENDER_LABELS } from '@/data/labels'

export function EditPersonForm({ onClose, personId }: { onClose: () => void; personId: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const p = db.people.find((x) => x.id === personId)!
  const fp = db.farmerProfiles.find((f) => f.personId === personId)
  const bp = db.beneficiaryProfiles.find((b) => b.personId === personId)
  const { values: v, set, errors, setErrors } = useForm({
    fullName: p.fullName, phone: p.phone, email: p.email ?? '', gender: p.gender, county: p.county, subcounty: p.subcounty, ward: p.ward, village: p.village, notes: p.notes, status: p.status,
    farmSizeAcres: (fp?.farmSizeAcres ?? '') as number | '', crops: fp?.crops ?? [], livestock: fp?.livestock ?? [], interests: fp?.interests ?? [], farmerGroup: fp?.farmerGroup ?? '',
    category: (bp?.category ?? 'individual') as BeneficiaryCategory, groupName: bp?.groupName ?? '', groupSize: (bp?.groupSize ?? '') as number | '', eligibility: (bp?.eligibility ?? 'eligible') as EligibilityStatus,
  })
  const submit = () => {
    const r = tx(
      (d, ctx) =>
        updatePerson(d, ctx, personId, {
          fullName: v.fullName, phone: v.phone, email: v.email, gender: v.gender, county: v.county, subcounty: v.subcounty, ward: v.ward, village: v.village, notes: v.notes, status: v.status,
          farmer: fp ? { farmSizeAcres: Number(v.farmSizeAcres) || 0, crops: v.crops, livestock: v.livestock, interests: v.interests, farmerGroup: v.farmerGroup } : undefined,
          beneficiary: bp ? { category: v.category, groupName: v.groupName, groupSize: v.groupSize === '' ? undefined : Number(v.groupSize), eligibility: v.eligibility } : undefined,
        }),
      { onFieldErrors: setErrors, success: 'Profile updated', successBody: 'The change is recorded in the activity timeline.' },
    )
    if (r.ok) onClose()
  }
  return (
    <Sheet open onClose={onClose} size="lg" title={`Edit ${p.fullName}`} description={p.ref} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit}>Save changes</Button></>}>
      <div className="space-y-7">
        <FormSection title="Personal details">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required error={errors.fullName}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={v.fullName} onChange={(e) => set('fullName', e.target.value)} />}</Field>
            <Field label="Phone" required error={errors.phone}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} type="tel" value={v.phone} onChange={(e) => set('phone', e.target.value)} />}</Field>
            <Field label="Email" optional>{(id) => <Input id={id} value={v.email} onChange={(e) => set('email', e.target.value)} />}</Field>
            <Field label="Gender">{(id) => <Select id={id} value={v.gender} onChange={(e) => set('gender', e.target.value as Gender)}>{Object.entries(GENDER_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
            <Field label="County" error={errors.county}>{(id) => <Select id={id} value={v.county} onChange={(e) => set('county', e.target.value)}>{COUNTIES.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
            <Field label="Sub-county">{(id) => v.county === 'Nakuru' ? <Select id={id} value={v.subcounty} onChange={(e) => set('subcounty', e.target.value)}><option value="">Choose…</option>{Object.keys(NAKURU_SUBCOUNTIES).map((s) => <option key={s}>{s}</option>)}</Select> : <Input id={id} value={v.subcounty} onChange={(e) => set('subcounty', e.target.value)} />}</Field>
            <Field label="Ward">{(id) => <Input id={id} value={v.ward} onChange={(e) => set('ward', e.target.value)} />}</Field>
            <Field label="Village">{(id) => <Input id={id} value={v.village} onChange={(e) => set('village', e.target.value)} />}</Field>
            <Field label="Status" hint="Inactive people stay on record with their full history.">{(id) => <Select id={id} value={v.status} onChange={(e) => set('status', e.target.value as RecordStatus)}><option value="active">Active</option><option value="inactive">Inactive</option></Select>}</Field>
          </div>
          <Field label="Notes">{(id) => <Textarea id={id} value={v.notes} onChange={(e) => set('notes', e.target.value)} />}</Field>
        </FormSection>
        {fp && (
          <FormSection title="Farm details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Farm size">{(id) => <NumberInput id={id} value={v.farmSizeAcres} onChange={(x) => set('farmSizeAcres', x)} suffix="acres" step={0.25} />}</Field>
              <Field label="Farmer group">{(id) => <Input id={id} value={v.farmerGroup} onChange={(e) => set('farmerGroup', e.target.value)} />}</Field>
            </div>
            <Field label="Crops">{() => <ChipSelect options={CROPS} value={v.crops} onChange={(x) => set('crops', x)} allowCustom />}</Field>
            <Field label="Livestock">{() => <ChipSelect options={LIVESTOCK} value={v.livestock} onChange={(x) => set('livestock', x)} allowCustom />}</Field>
            <Field label="Interests">{() => <ChipSelect options={FARMING_INTERESTS} value={v.interests} onChange={(x) => set('interests', x)} />}</Field>
          </FormSection>
        )}
        {bp && (
          <FormSection title="Beneficiary details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Type">{(id) => <Select id={id} value={v.category} onChange={(e) => set('category', e.target.value as BeneficiaryCategory)}>{Object.entries(BENEFICIARY_CATEGORY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
              <Field label="Eligibility">{(id) => <Select id={id} value={v.eligibility} onChange={(e) => set('eligibility', e.target.value as EligibilityStatus)}>{Object.entries(ELIGIBILITY).map(([k, l]) => <option key={k} value={k}>{l.label}</option>)}</Select>}</Field>
              <Field label="Group name">{(id) => <Input id={id} value={v.groupName} onChange={(e) => set('groupName', e.target.value)} />}</Field>
              <Field label="Members">{(id) => <NumberInput id={id} value={v.groupSize} onChange={(x) => set('groupSize', x)} step={1} />}</Field>
            </div>
          </FormSection>
        )}
      </div>
    </Sheet>
  )
}
