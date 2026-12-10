import type { ID, OrganisationRelationship, OrganisationType, RecordStatus } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/Field'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { registerOrganisation, updateOrganisation, findOrganisationByName } from '@/services/people'
import { requirePermission } from '@/services/core'
import { COUNTIES } from '@/data/kenya'
import { ORG_TYPE_LABELS } from '@/data/labels'

const REL_LABELS: Record<OrganisationRelationship, string> = { waste_supplier: 'Waste supplier', customer: 'Customer', partner: 'Partner', beneficiary_group: 'Beneficiary group' }

export function OrganisationForm({ onClose, organisationId, onSelected, initialName = '' }: { onClose: () => void; organisationId?: ID; onSelected?: (id: ID) => void; initialName?: string }) {
  const db = useDatabase()
  const tx = useTx()
  const existing = db.organisations.find((o) => o.id === organisationId)
  const { values: v, set, errors, setErrors } = useForm({
    name: existing?.name ?? initialName, type: (existing?.type ?? 'business') as OrganisationType, phone: existing?.phone ?? '', email: existing?.email ?? '', location: existing?.location ?? '', county: existing?.county ?? 'Nakuru',
    notes: existing?.notes ?? '', relationships: existing?.relationships ?? (onSelected ? ['customer'] : []) as OrganisationRelationship[], status: (existing?.status ?? 'active') as RecordStatus,
  })
  const clash = !existing && v.name.trim().length > 2 ? findOrganisationByName(db, v.name) : undefined
  const submit = () => {
    const r = tx(
      (d, ctx) => {
        if (existing) {
          updateOrganisation(d, ctx, existing.id, v)
          return existing.id
        }
        requirePermission(d, ctx, 'people.register')
        return registerOrganisation(d, ctx, v).id
      },
      { onFieldErrors: setErrors, success: existing ? 'Organisation updated' : clash ? `Using existing record for ${clash.name}` : `${v.name} registered` },
    )
    if (r.ok) {
      onSelected?.(r.result)
      onClose()
    }
  }
  return (
    <Sheet open onClose={onClose} title={existing ? `Edit ${existing.name}` : 'Register organisation'} description="Organisations are shared: one record can be a waste supplier, a customer and a partner." footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit}>{clash ? 'Use existing record' : 'Save'}</Button></>}>
      <div className="space-y-4">
        <Field label="Organisation name" required error={errors.name} hint={clash ? `${clash.name} (${clash.ref}) already exists — saving will reuse it instead of creating a duplicate.` : undefined}>
          {(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={v.name} onChange={(e) => set('name', e.target.value)} data-autofocus />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type">{(id) => <Select id={id} value={v.type} onChange={(e) => set('type', e.target.value as OrganisationType)}>{Object.entries(ORG_TYPE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
          <Field label="Phone" optional error={errors.phone}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} type="tel" value={v.phone} onChange={(e) => set('phone', e.target.value)} />}</Field>
          <Field label="Location">{(id) => <Input id={id} value={v.location} onChange={(e) => set('location', e.target.value)} placeholder="Area, town" />}</Field>
          <Field label="County">{(id) => <Select id={id} value={v.county} onChange={(e) => set('county', e.target.value)}>{COUNTIES.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
          {existing && <Field label="Status">{(id) => <Select id={id} value={v.status} onChange={(e) => set('status', e.target.value as RecordStatus)}><option value="active">Active</option><option value="inactive">Inactive</option></Select>}</Field>}
        </div>
        <Field label="Relationships with Griincom">
          {() => (
            <div className="grid gap-1 sm:grid-cols-2">
              {(Object.keys(REL_LABELS) as OrganisationRelationship[]).map((r) => (
                <Checkbox key={r} checked={v.relationships.includes(r)} onChange={(c) => set('relationships', c ? [...v.relationships, r] : v.relationships.filter((x) => x !== r))} label={REL_LABELS[r]} />
              ))}
            </div>
          )}
        </Field>
        <Field label="Notes" optional>{(id) => <Textarea id={id} value={v.notes} onChange={(e) => set('notes', e.target.value)} />}</Field>
      </div>
    </Sheet>
  )
}
