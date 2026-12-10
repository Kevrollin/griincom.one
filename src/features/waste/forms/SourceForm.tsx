import type { CollectionArrangement, ID, WasteSourceType } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select, Textarea, FormSection } from '@/components/ui/Field'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { createSource, updateSource } from '@/services/waste'
import { ARRANGEMENT_LABELS, WASTE_SOURCE_TYPE_LABELS } from '@/data/labels'
import { COUNTIES } from '@/data/kenya'
import { PermissionNote } from '@/features/common/PermissionNote'

export function SourceForm({ onClose, sourceId }: { onClose: () => void; sourceId?: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const s = db.wasteSources.find((x) => x.id === sourceId)
  const org = db.organisations.find((o) => o.id === s?.organisationId)
  const wasteItems = db.items.filter((i) => i.category === 'raw_waste')
  const { values: v, set, errors, setErrors } = useForm({
    name: s?.name ?? '', type: (s?.type ?? 'market') as WasteSourceType, organisationName: org?.name ?? '', contactName: s?.contactName ?? '', contactPhone: s?.contactPhone ?? '',
    location: s?.location ?? '', county: s?.county ?? 'Nakuru', wasteItemId: s?.wasteItemId ?? wasteItems[0]?.id ?? '', arrangement: (s?.arrangement ?? 'weekly') as CollectionArrangement, notes: s?.notes ?? '',
  })
  const submit = () => {
    const r = tx((d, ctx) => (s ? (updateSource(d, ctx, s.id, v), s) : createSource(d, ctx, v)), {
      onFieldErrors: setErrors,
      success: (x) => (s ? `${x.name} updated` : `${x.name} registered as a waste source`),
      successBody: (x) => (s ? undefined : `Reference ${x.ref}. You can now schedule collections from it.`),
      successAction: (x) => ({ label: 'Open source', to: `/waste/sources/${x.id}` }),
    })
    if (r.ok) onClose()
  }
  return (
    <Sheet open onClose={onClose} size="lg" title={s ? `Edit ${s.name}` : 'Add waste source'} description="A place Griincom collects organic waste from." footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit}>{s ? 'Save changes' : 'Register source'}</Button></>}>
      <div className="space-y-7">
        <PermissionNote permission="waste.manage" />
        <FormSection title="Source">
          <Field label="Source name" required error={errors.name}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={v.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Mwariki Fresh Produce Market" data-autofocus />}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type">{(id) => <Select id={id} value={v.type} onChange={(e) => set('type', e.target.value as WasteSourceType)}>{Object.entries(WASTE_SOURCE_TYPE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
            <Field label="Main waste category" required error={errors.wasteItemId}>{(id) => <Select id={id} value={v.wasteItemId} onChange={(e) => set('wasteItemId', e.target.value)}>{wasteItems.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</Select>}</Field>
          </div>
          {!s && v.type !== 'household' && (
            <Field label="Organisation" optional hint="Leave blank to use the source name. An existing organisation with the same name is reused, not duplicated.">
              {(id) => <Input id={id} value={v.organisationName} onChange={(e) => set('organisationName', e.target.value)} list="org-names" />}
            </Field>
          )}
          <datalist id="org-names">{db.organisations.map((o) => <option key={o.id} value={o.name} />)}</datalist>
        </FormSection>
        <FormSection title="Contact & location">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Contact person" required error={errors.contactName}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={v.contactName} onChange={(e) => set('contactName', e.target.value)} />}</Field>
            <Field label="Phone number" required error={errors.contactPhone}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} type="tel" value={v.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} placeholder="07XX XXX XXX" />}</Field>
            <Field label="Area / town" required error={errors.location}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={v.location} onChange={(e) => set('location', e.target.value)} placeholder="e.g. Mwariki, Nakuru Town West" />}</Field>
            <Field label="County">{(id) => <Select id={id} value={v.county} onChange={(e) => set('county', e.target.value)}>{COUNTIES.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
          </div>
        </FormSection>
        <FormSection title="Arrangement">
          <Field label="How often do we collect?">{(id) => <Select id={id} value={v.arrangement} onChange={(e) => set('arrangement', e.target.value as CollectionArrangement)}>{Object.entries(ARRANGEMENT_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
          <Field label="Notes" optional>{(id) => <Textarea id={id} value={v.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Access instructions, separation agreements…" />}</Field>
        </FormSection>
      </div>
    </Sheet>
  )
}
