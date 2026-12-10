import type { ID } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Checkbox, Field, Input, Textarea } from '@/components/ui/Field'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { upsertLocation, upsertProgramme, upsertVehicle } from '@/services/admin'
import { PermissionNote } from '@/features/common/PermissionNote'
import { nairobiDateKey } from '@/utils/dates'

function Footer({ onClose, onSave, label = 'Save' }: { onClose: () => void; onSave: () => void; label?: string }) {
  return (
    <>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" onClick={onSave}>{label}</Button>
    </>
  )
}

export function ProgrammeForm({ onClose, programmeId }: { onClose: () => void; programmeId?: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const p = db.programmes.find((x) => x.id === programmeId)
  const { values: v, set, errors, setErrors } = useForm({ code: p?.code ?? '', name: p?.name ?? '', partner: p?.partner ?? '', description: p?.description ?? '', active: (p?.status ?? 'active') === 'active', startDate: p?.startDate ?? nairobiDateKey(new Date()) })
  const save = () => {
    const r = tx((d, ctx) => upsertProgramme(d, ctx, p?.id ?? null, { code: v.code.trim().toUpperCase(), name: v.name.trim(), partner: v.partner.trim(), description: v.description.trim(), status: v.active ? 'active' : 'closed', startDate: v.startDate }), { onFieldErrors: setErrors, success: 'Programme saved' })
    if (r.ok) onClose()
  }
  return (
    <Sheet open onClose={onClose} title={p ? `Edit ${p.name}` : 'New programme'} description="Support programmes under which beneficiaries receive products." footer={<Footer onClose={onClose} onSave={save} />}>
      <div className="space-y-4">
        <PermissionNote permission="settings.manage" />
        <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
          <Field label="Code" required error={errors.code}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} className="uppercase" value={v.code} onChange={(e) => set('code', e.target.value)} />}</Field>
          <Field label="Name" required error={errors.name}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={v.name} onChange={(e) => set('name', e.target.value)} />}</Field>
        </div>
        <Field label="Partner / funder" optional>{(id) => <Input id={id} value={v.partner} onChange={(e) => set('partner', e.target.value)} />}</Field>
        <Field label="Start date">{(id) => <Input id={id} type="date" value={v.startDate} onChange={(e) => set('startDate', e.target.value)} />}</Field>
        <Field label="Description" optional>{(id) => <Textarea id={id} rows={3} value={v.description} onChange={(e) => set('description', e.target.value)} />}</Field>
        <Checkbox checked={v.active} onChange={(c) => set('active', c)} label="Active" description="Closed programmes stay in history but cannot receive new distributions." />
      </div>
    </Sheet>
  )
}

export function LocationForm({ onClose, locationId }: { onClose: () => void; locationId?: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const l = db.locations.find((x) => x.id === locationId)
  const { values: v, set, errors, setErrors } = useForm({ code: l?.code ?? '', name: l?.name ?? '', description: l?.description ?? '', active: l?.active ?? true })
  const save = () => {
    const r = tx((d, ctx) => upsertLocation(d, ctx, l?.id ?? null, { code: v.code.trim().toUpperCase(), name: v.name.trim(), description: v.description.trim(), active: v.active }), { onFieldErrors: setErrors, success: 'Location saved' })
    if (r.ok) onClose()
  }
  return (
    <Sheet open onClose={onClose} title={l ? `Edit ${l.name}` : 'New stock location'} footer={<Footer onClose={onClose} onSave={save} />}>
      <div className="space-y-4">
        <PermissionNote permission="settings.manage" />
        <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
          <Field label="Code" required error={errors.code}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} className="uppercase" value={v.code} onChange={(e) => set('code', e.target.value)} />}</Field>
          <Field label="Name" required error={errors.name}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={v.name} onChange={(e) => set('name', e.target.value)} />}</Field>
        </div>
        <Field label="Description" optional>{(id) => <Textarea id={id} rows={2} value={v.description} onChange={(e) => set('description', e.target.value)} />}</Field>
        <Checkbox checked={v.active} onChange={(c) => set('active', c)} label="Active" description="A location must be empty before it can be deactivated." />
      </div>
    </Sheet>
  )
}

export function VehicleForm({ onClose, vehicleId }: { onClose: () => void; vehicleId?: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const x = db.vehicles.find((y) => y.id === vehicleId)
  const { values: v, set, errors, setErrors } = useForm({ registration: x?.registration ?? '', description: x?.description ?? '', active: x?.active ?? true })
  const save = () => {
    const r = tx((d, ctx) => upsertVehicle(d, ctx, x?.id ?? null, v), { onFieldErrors: setErrors, success: 'Vehicle saved' })
    if (r.ok) onClose()
  }
  return (
    <Sheet open onClose={onClose} title={x ? `Edit ${x.registration}` : 'New vehicle'} footer={<Footer onClose={onClose} onSave={save} />}>
      <div className="space-y-4">
        <PermissionNote permission="settings.manage" />
        <Field label="Registration" required error={errors.registration}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} className="uppercase" value={v.registration} onChange={(e) => set('registration', e.target.value)} placeholder="KCX 123A" />}</Field>
        <Field label="Description" optional>{(id) => <Input id={id} value={v.description} onChange={(e) => set('description', e.target.value)} placeholder="e.g. 3-tonne pickup" />}</Field>
        <Checkbox checked={v.active} onChange={(c) => set('active', c)} label="In service" />
      </div>
    </Sheet>
  )
}
