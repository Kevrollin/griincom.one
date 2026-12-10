import type { ID } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Field, Input, Notice, NumberInput, Select, Textarea } from '@/components/ui/Field'
import { PhotoInput } from '@/components/ui/PhotoInput'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { recordCollection } from '@/services/waste'
import { nairobiDateKey } from '@/utils/dates'
import { PermissionNote } from '@/features/common/PermissionNote'

/** Field record of a completed pickup. The real weight is captured later at reception. */
export function CollectionRecordForm({ onClose, collectionId }: { onClose: () => void; collectionId: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const c = db.collections.find((x) => x.id === collectionId)!
  const source = db.wasteSources.find((s) => s.id === c.sourceId)
  const { values: v, set, errors, setErrors } = useForm({
    actualDate: nairobiDateKey(new Date()), collectedQtyKg: '' as number | '', wasteItemId: c.wasteItemId, team: c.team, vehicleId: c.vehicleId ?? '', notes: '', photos: [] as string[],
  })
  const submit = () => {
    const r = tx((d, ctx) => recordCollection(d, ctx, c.id, { ...v, collectedQtyKg: v.collectedQtyKg === '' ? undefined : Number(v.collectedQtyKg) }), {
      onFieldErrors: setErrors,
      success: `${c.ref} marked as collected`,
      successBody: 'Next: weigh and receive it at the facility.',
      successAction: { label: 'Receive now', to: `/waste/receive?collection=${c.id}` },
    })
    if (r.ok) onClose()
  }
  return (
    <Sheet open onClose={onClose} title={`Record collection ${c.ref}`} description={source?.name} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit}>Mark as collected</Button></>}>
      <div className="space-y-4">
        <PermissionNote permission="waste.manage" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date collected" required error={errors.actualDate}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} type="date" max={nairobiDateKey(new Date())} value={v.actualDate} onChange={(e) => set('actualDate', e.target.value)} />}</Field>
          <Field label="Estimated quantity" optional error={errors.collectedQtyKg} hint="If measured or estimated in the field.">{(id, d, inv) => <NumberInput id={id} aria-describedby={d} invalid={inv} value={v.collectedQtyKg} onChange={(x) => set('collectedQtyKg', x)} suffix="kg" />}</Field>
          <Field label="Waste type">{(id) => <Select id={id} value={v.wasteItemId} onChange={(e) => set('wasteItemId', e.target.value)}>{db.items.filter((i) => i.category === 'raw_waste').map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</Select>}</Field>
          <Field label="Team">{(id) => <Select id={id} value={v.team} onChange={(e) => set('team', e.target.value)}>{db.settings.collectionTeams.map((t) => <option key={t}>{t}</option>)}</Select>}</Field>
          <Field label="Vehicle">{(id) => <Select id={id} value={v.vehicleId} onChange={(e) => set('vehicleId', e.target.value)}><option value="">—</option>{db.vehicles.map((x) => <option key={x.id} value={x.id}>{x.registration}</option>)}</Select>}</Field>
        </div>
        <Field label="Notes" optional>{(id) => <Textarea id={id} value={v.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Condition of bins, separation quality…" />}</Field>
        <Field label="Photos" optional hint="Photos are compressed and kept on this device.">{() => <PhotoInput value={v.photos} onChange={(x) => set('photos', x)} />}</Field>
        <Notice>Collected waste is <strong>not stock yet</strong>. It becomes raw material only after it is weighed and accepted at the facility.</Notice>
      </div>
    </Sheet>
  )
}
