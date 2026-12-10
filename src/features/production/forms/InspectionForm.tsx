import { Plus, Trash2, ShieldCheck, ShieldX, ShieldAlert } from 'lucide-react'
import type { ID, QcResult } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button, IconButton } from '@/components/ui/Button'
import { Checkbox, ChoiceCards, Field, Input, Notice, Textarea } from '@/components/ui/Field'
import { PhotoInput } from '@/components/ui/PhotoInput'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { recordInspection } from '@/services/production'
import { nairobiDateKey } from '@/utils/dates'
import { fmtQty } from '@/utils/format'
import { ProductThumb } from '@/features/common/entities'
import { PermissionNote } from '@/features/common/PermissionNote'

function template(unit: string): QcResult[] {
  const base = [
    { parameter: 'Visual / foreign matter', value: '', target: 'None visible', pass: true },
    { parameter: 'Packaging & labelling', value: '', target: 'Correct', pass: true },
  ]
  return unit === 'L' ? [{ parameter: 'pH', value: '', target: '3.5–4.5', pass: true }, { parameter: 'Odour / appearance', value: '', target: 'Characteristic', pass: true }, ...base] : [{ parameter: 'Moisture content', value: '', target: 'Internal spec', pass: true }, ...base]
}

export function InspectionForm({ onClose, inspectionId }: { onClose: () => void; inspectionId: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const insp = db.inspections.find((i) => i.id === inspectionId)!
  const b = db.batches.find((x) => x.id === insp.batchId)!
  const out = b.outputs.find((o) => o.id === insp.outputId)!
  const item = db.items.find((i) => i.id === insp.itemId)
  const lot = db.lots.find((l) => l.id === insp.lotId)
  const { values: v, set, errors, setErrors } = useForm({
    sampleRef: insp.sampleRef || `SMP-${insp.ref.slice(-4)}`,
    inspectionDate: nairobiDateKey(new Date()),
    results: insp.results.length ? insp.results : template(out.unit),
    notes: insp.notes,
    attachments: insp.attachments,
    decision: 'approved' as 'approved' | 'rejected' | 'quarantined',
    reason: '',
  })
  const setRes = (i: number, p: Partial<QcResult>) => set('results', v.results.map((r, j) => (j === i ? { ...r, ...p } : r)))
  const failed = v.results.some((r) => r.parameter && !r.pass)
  const submit = () => {
    const r = tx((d, ctx) => recordInspection(d, ctx, insp.id, v), {
      onFieldErrors: setErrors,
      success: v.decision === 'approved' ? `${item?.name} approved` : v.decision === 'rejected' ? `${item?.name} rejected` : 'Lot kept on hold',
      successBody: v.decision === 'approved' ? `${fmtQty(out.quantity, out.unit)} (lot ${lot?.code}) is now available stock.` : v.decision === 'rejected' ? 'The lot stays unavailable and the reason is recorded.' : 'The lot stays in quarantine.',
      successAction: v.decision === 'approved' ? { label: 'View stock', to: `/inventory/lots/${insp.lotId}` } : undefined,
    })
    if (r.ok) onClose()
  }
  return (
    <Sheet open onClose={onClose} size="lg" title={`Quality inspection ${insp.ref}`} description={`${b.ref} · decides whether this lot can be sold or distributed.`} footer={<><Button onClick={onClose}>Cancel</Button><Button variant={v.decision === 'rejected' ? 'danger' : 'primary'} onClick={submit}>Record decision</Button></>}>
      <div className="space-y-6">
        <PermissionNote permission="quality.decide" />
        <div className="flex items-center gap-3 rounded-xl border border-line p-3">
          <ProductThumb item={item} size="lg" />
          <div className="min-w-0">
            <p className="font-semibold">{item?.name}</p>
            <p className="text-sm text-muted">{fmtQty(out.quantity, out.unit)} · lot <span className="font-mono">{lot?.code}</span> · {out.packaging}</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Sample reference" required error={errors.sampleRef}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={v.sampleRef} onChange={(e) => set('sampleRef', e.target.value)} />}</Field>
          <Field label="Inspection date" required error={errors.inspectionDate}>{(id) => <Input id={id} type="date" max={nairobiDateKey(new Date())} value={v.inspectionDate} onChange={(e) => set('inspectionDate', e.target.value)} />}</Field>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Test results</p>
          <p className="mb-3 text-xs text-muted">Parameters and targets are editable templates — replace them with Griincom's actual specifications.</p>
          <div className="space-y-2">
            {v.results.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto] items-start gap-2 rounded-lg border border-line p-2.5 sm:grid-cols-[1.4fr_1fr_1fr_auto_auto]">
                <Input aria-label="Parameter" value={r.parameter} onChange={(e) => setRes(i, { parameter: e.target.value })} placeholder="Parameter" className="col-span-2 sm:col-span-1" />
                <Input aria-label="Result" value={r.value} onChange={(e) => setRes(i, { value: e.target.value })} placeholder="Result" />
                <Input aria-label="Target" value={r.target} onChange={(e) => setRes(i, { target: e.target.value })} placeholder="Target" />
                <Checkbox checked={r.pass} onChange={(c) => setRes(i, { pass: c })} label="Pass" />
                <IconButton icon={Trash2} label="Remove test" onClick={() => set('results', v.results.filter((_, j) => j !== i))} />
              </div>
            ))}
          </div>
          <Button size="sm" variant="ghost" icon={Plus} className="mt-2" onClick={() => set('results', [...v.results, { parameter: '', value: '', target: '', pass: true }])}>Add test</Button>
          {errors.results && <p className="mt-2 text-xs font-medium text-danger-700">{errors.results}</p>}
        </div>
        <Field label="Decision">
          {() => (
            <ChoiceCards
              name="decision"
              columns={3}
              value={v.decision}
              onChange={(x) => set('decision', x)}
              options={[
                { value: 'approved', label: 'Approve', description: 'Release to available stock', icon: <ShieldCheck className="size-4" /> },
                { value: 'quarantined', label: 'Hold', description: 'Keep in quarantine for retest', icon: <ShieldAlert className="size-4" /> },
                { value: 'rejected', label: 'Reject', description: 'Never available for sale', icon: <ShieldX className="size-4" /> },
              ]}
            />
          )}
        </Field>
        {failed && v.decision === 'approved' && <Notice tone="warning">A test is marked as failed. Approving is blocked — reject or hold the lot, or correct the result.</Notice>}
        {v.decision !== 'approved' && <Field label="Reason" required error={errors.reason}>{(id, d, inv) => <Textarea id={id} aria-describedby={d} invalid={inv} rows={2} value={v.reason} onChange={(e) => set('reason', e.target.value)} />}</Field>}
        <Field label="Quality notes" optional>{(id) => <Textarea id={id} rows={2} value={v.notes} onChange={(e) => set('notes', e.target.value)} />}</Field>
        <Field label="Attachments" optional hint="Photos of the sample or lab sheet.">{() => <PhotoInput value={v.attachments} onChange={(x) => set('attachments', x)} label="Add file" />}</Field>
      </div>
    </Sheet>
  )
}
