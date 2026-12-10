import type { BeneficiaryCategory, EligibilityStatus, ID } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Checkbox, ChipSelect, Field, Input, Notice, NumberInput, Select } from '@/components/ui/Field'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { addBeneficiaryRole, addFarmerRole } from '@/services/people'
import { CROPS, FARMING_INTERESTS, LIVESTOCK } from '@/data/kenya'
import { BENEFICIARY_CATEGORY_LABELS, ELIGIBILITY } from '@/data/labels'

/** Adds the farmer or beneficiary role to an EXISTING person — no second record is created. */
export function AddRoleForm({ onClose, personId, role }: { onClose: () => void; personId: ID; role: 'farmer' | 'beneficiary' }) {
  const db = useDatabase()
  const tx = useTx()
  const person = db.people.find((p) => p.id === personId)
  const { values: v, set, errors, setErrors } = useForm({
    farmSizeAcres: '' as number | '',
    crops: [] as string[],
    livestock: [] as string[],
    interests: [] as string[],
    farmerGroup: '',
    category: 'individual' as BeneficiaryCategory,
    groupName: '',
    groupSize: '' as number | '',
    programmeIds: [] as ID[],
    eligibility: 'eligible' as EligibilityStatus,
  })
  if (!person) return null
  const submit = () => {
    const r = tx(
      (d, ctx) =>
        role === 'farmer'
          ? addFarmerRole(d, ctx, personId, { farmSizeAcres: Number(v.farmSizeAcres) || 0, crops: v.crops, livestock: v.livestock, interests: v.interests, farmerGroup: v.farmerGroup })
          : addBeneficiaryRole(d, ctx, personId, { category: v.category, groupName: v.groupName, groupSize: v.groupSize === '' ? undefined : Number(v.groupSize), programmeIds: v.programmeIds, eligibility: v.eligibility }),
      { onFieldErrors: setErrors, success: `${person.fullName} is now ${role === 'farmer' ? 'a registered farmer' : 'a beneficiary'}`, successBody: `Added to the existing record ${person.ref} — no duplicate created.` },
    )
    if (r.ok) onClose()
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={role === 'farmer' ? `Register ${person.fullName} as a farmer` : `Add ${person.fullName} as a beneficiary`}
      description={`Uses the existing central record ${person.ref}.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Notice tone="success" title="Same person, new role">
          {person.fullName} keeps one record. Their orders, payments and distributions all stay together on one profile.
        </Notice>
        {role === 'farmer' ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Farm size">{(id) => <NumberInput id={id} value={v.farmSizeAcres} onChange={(x) => set('farmSizeAcres', x)} suffix="acres" step={0.25} />}</Field>
              <Field label="Farmer group" optional>{(id) => <Input id={id} value={v.farmerGroup} onChange={(e) => set('farmerGroup', e.target.value)} />}</Field>
            </div>
            <Field label="Crops grown" error={errors.crops}>{() => <ChipSelect options={CROPS} value={v.crops} onChange={(x) => set('crops', x)} allowCustom />}</Field>
            <Field label="Livestock" optional>{() => <ChipSelect options={LIVESTOCK} value={v.livestock} onChange={(x) => set('livestock', x)} allowCustom />}</Field>
            <Field label="Interested in" optional>{() => <ChipSelect options={FARMING_INTERESTS} value={v.interests} onChange={(x) => set('interests', x)} />}</Field>
          </>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Beneficiary type">
                {(id) => (
                  <Select id={id} value={v.category} onChange={(e) => set('category', e.target.value as BeneficiaryCategory)}>
                    {Object.entries(BENEFICIARY_CATEGORY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Eligibility">
                {(id) => (
                  <Select id={id} value={v.eligibility} onChange={(e) => set('eligibility', e.target.value as EligibilityStatus)}>
                    {Object.entries(ELIGIBILITY).map(([k, l]) => <option key={k} value={k}>{l.label}</option>)}
                  </Select>
                )}
              </Field>
              {!['individual', 'household'].includes(v.category) && (
                <>
                  <Field label="Group name">{(id) => <Input id={id} value={v.groupName} onChange={(e) => set('groupName', e.target.value)} />}</Field>
                  <Field label="Members" optional>{(id) => <NumberInput id={id} value={v.groupSize} onChange={(x) => set('groupSize', x)} step={1} />}</Field>
                </>
              )}
            </div>
            <Field label="Programmes" required error={errors.programmeIds}>
              {() => (
                <div className="grid gap-1 sm:grid-cols-2">
                  {db.programmes.filter((p) => p.status === 'active').map((p) => (
                    <Checkbox key={p.id} checked={v.programmeIds.includes(p.id)} onChange={(c) => set('programmeIds', c ? [...v.programmeIds, p.id] : v.programmeIds.filter((x) => x !== p.id))} label={p.name} description={p.partner} />
                  ))}
                </div>
              )}
            </Field>
          </>
        )}
      </div>
    </Sheet>
  )
}
