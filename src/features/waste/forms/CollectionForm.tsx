import { useMemo } from 'react'
import type { ID } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Field, Input, NumberInput, Select, Textarea } from '@/components/ui/Field'
import { Combobox } from '@/components/ui/Combobox'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { assignCollection, scheduleCollection } from '@/services/waste'
import { addDaysKey, nairobiDateKey } from '@/utils/dates'
import { WASTE_SOURCE_TYPE_LABELS, ROLE_LABELS } from '@/data/labels'
import { PermissionNote } from '@/features/common/PermissionNote'

/** Schedule a new collection, or assign/reschedule an existing one. */
export function CollectionForm({ onClose, collectionId, sourceId }: { onClose: () => void; collectionId?: ID; sourceId?: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const c = db.collections.find((x) => x.id === collectionId)
  const firstSource = db.wasteSources.find((s) => s.id === (c?.sourceId ?? sourceId))
  const { values: v, set, errors, setErrors } = useForm({
    sourceId: firstSource?.id ?? '',
    plannedDate: c?.plannedDate ?? addDaysKey(nairobiDateKey(new Date()), 1),
    assignedTo: c?.assignedTo ?? '',
    team: c?.team ?? db.settings.collectionTeams[0] ?? '',
    vehicleId: c?.vehicleId ?? '',
    expectedQtyKg: (c?.expectedQtyKg ?? '') as number | '',
    wasteItemId: c?.wasteItemId ?? firstSource?.wasteItemId ?? '',
    notes: c?.notes ?? '',
  })
  const sourceOpts = useMemo(
    () => db.wasteSources.filter((s) => s.status === 'active').map((s) => ({ value: s.id, label: s.name, keywords: `${s.ref} ${s.location}`, description: `${WASTE_SOURCE_TYPE_LABELS[s.type]} · ${s.location}` })),
    [db.wasteSources],
  )
  const submit = () => {
    const r = tx(
      (d, ctx) => {
        if (c) {
          assignCollection(d, ctx, c.id, { assignedTo: v.assignedTo, team: v.team, vehicleId: v.vehicleId, plannedDate: v.plannedDate })
          return c
        }
        return scheduleCollection(d, ctx, { ...v, expectedQtyKg: Number(v.expectedQtyKg) || 0 })
      },
      { onFieldErrors: setErrors, success: (x) => (c ? `${x.ref} assigned` : `Collection ${x.ref} scheduled`), successAction: (x) => ({ label: 'Open collection', to: `/waste/collections/${x.id}` }) },
    )
    if (r.ok) onClose()
  }
  return (
    <Sheet open onClose={onClose} title={c ? `Assign ${c.ref}` : 'Schedule collection'} description={c ? 'Choose who will collect and with which vehicle.' : 'Plan a pickup from a waste source. Scheduled waste is not stock — only weighed, accepted waste is.'} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit}>{c ? 'Assign' : 'Schedule'}</Button></>}>
      <div className="space-y-4">
        <PermissionNote permission="waste.manage" />
        {!c && (
          <Field label="Waste source" required error={errors.sourceId}>
            {(id, d, inv) => (
              <Combobox id={id} describedBy={d} invalid={inv} value={v.sourceId} options={sourceOpts} placeholder="Search sources…" onChange={(x) => { set('sourceId', x); const s = db.wasteSources.find((y) => y.id === x); if (s) set('wasteItemId', s.wasteItemId) }} />
            )}
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Collection date" required error={errors.plannedDate}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} type="date" value={v.plannedDate} onChange={(e) => set('plannedDate', e.target.value)} />}</Field>
          {!c && (
            <Field label="Expected quantity" required error={errors.expectedQtyKg} hint="An estimate. The real weight is captured at the facility.">
              {(id, d, inv) => <NumberInput id={id} aria-describedby={d} invalid={inv} value={v.expectedQtyKg} onChange={(x) => set('expectedQtyKg', x)} suffix="kg" />}
            </Field>
          )}
          {!c && (
            <Field label="Waste type">{(id) => <Select id={id} value={v.wasteItemId} onChange={(e) => set('wasteItemId', e.target.value)}>{db.items.filter((i) => i.category === 'raw_waste').map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</Select>}</Field>
          )}
          <Field label="Assigned to" optional={!c} required={!!c} error={errors.assignedTo}>
            {(id, d, inv) => (
              <Select id={id} aria-describedby={d} invalid={inv} value={v.assignedTo} onChange={(e) => set('assignedTo', e.target.value)}>
                <option value="">{c ? 'Choose…' : 'Not yet assigned'}</option>
                {db.users.map((u) => <option key={u.id} value={u.id}>{u.name} — {ROLE_LABELS[u.role]}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Team">{(id) => <Select id={id} value={v.team} onChange={(e) => set('team', e.target.value)}>{db.settings.collectionTeams.map((t) => <option key={t}>{t}</option>)}</Select>}</Field>
          <Field label="Vehicle" optional>{(id) => <Select id={id} value={v.vehicleId} onChange={(e) => set('vehicleId', e.target.value)}><option value="">Not decided</option>{db.vehicles.filter((x) => x.active).map((x) => <option key={x.id} value={x.id}>{x.registration} — {x.description}</option>)}</Select>}</Field>
        </div>
        {!c && <Field label="Notes" optional>{(id) => <Textarea id={id} value={v.notes} onChange={(e) => set('notes', e.target.value)} />}</Field>}
      </div>
    </Sheet>
  )
}
