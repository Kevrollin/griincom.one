import { Plus, Trash2, Scale } from 'lucide-react'
import type { ID } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button, IconButton } from '@/components/ui/Button'
import { Field, Input, Notice, NumberInput, Select, Textarea } from '@/components/ui/Field'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { completeBatch } from '@/services/production'
import { fmtQty, round } from '@/utils/format'
import { cn } from '@/utils/cn'
import { PermissionNote } from '@/features/common/PermissionNote'

interface Row {
  key: string
  itemId: ID
  quantity: number | ''
  packaging: string
  notes: string
}
let seq = 0

/** Record measured output. No conversion ratio is assumed — every quantity is entered as weighed. */
export function BatchOutputForm({ onClose, batchId }: { onClose: () => void; batchId: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const b = db.batches.find((x) => x.id === batchId)!
  const products = db.items.filter((i) => i.category === 'finished' && i.product?.status === 'active')
  const primary = db.items.find((i) => i.id === b.primaryItemId)
  const byproduct = b.processId === 'prc-bsf' ? db.items.find((i) => i.id === (b.primaryItemId === 'itm-fg-frass' ? 'itm-fg-bsfl' : 'itm-fg-frass')) : undefined
  const mk = (itemId: ID): Row => ({ key: `o${++seq}`, itemId, quantity: '', packaging: db.items.find((i) => i.id === itemId)?.product?.packSizeLabel ?? '', notes: '' })
  const { values: v, set, errors, setErrors } = useForm({
    rows: [mk(b.primaryItemId), ...(byproduct ? [mk(byproduct.id)] : [])],
    lossesKg: '' as number | '',
    lossNotes: '',
  })
  const inputKg = round(b.inputs.filter((i) => !i.returned && db.items.find((x) => x.id === i.itemId)?.unit === 'kg').reduce((s, i) => s + i.quantity, 0))
  const outKg = round(v.rows.reduce((s, r) => s + (db.items.find((i) => i.id === r.itemId)?.unit === 'kg' ? Number(r.quantity) || 0 : 0), 0))
  const outL = round(v.rows.reduce((s, r) => s + (db.items.find((i) => i.id === r.itemId)?.unit === 'L' ? Number(r.quantity) || 0 : 0), 0))
  const unexplained = round(inputKg - outKg - (Number(v.lossesKg) || 0))
  const setRow = (key: string, p: Partial<Row>) => set('rows', v.rows.map((r) => (r.key === key ? { ...r, ...p } : r)))

  const submit = () => {
    const r = tx(
      (d, ctx) => completeBatch(d, ctx, b.id, { outputs: v.rows.map((r) => ({ itemId: r.itemId, quantity: Number(r.quantity) || 0, packaging: r.packaging, notes: r.notes })), lossesKg: Number(v.lossesKg) || 0, lossNotes: v.lossNotes }),
      { onFieldErrors: setErrors, success: `Output recorded for ${b.ref}`, successBody: 'New lots are in quarantine until quality approves them.', successAction: { label: 'Go to quality control', to: `/production/quality?batch=${b.id}` } },
    )
    if (r.ok) onClose()
  }

  return (
    <Sheet open onClose={onClose} size="lg" title={`Record output — ${b.ref}`} description={`${primary?.name} · weigh or measure what was actually produced.`} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon={Scale} onClick={submit}>Record output & send to quality</Button></>}>
      <div className="space-y-6">
        <PermissionNote permission="production.manage" />
        <Notice title="Enter measured quantities only">No conversion ratio is assumed. A batch can produce several products or by-products — add a line for each.</Notice>
        <div className="space-y-3">
          {v.rows.map((r, idx) => {
            const item = db.items.find((i) => i.id === r.itemId)
            return (
              <div key={r.key} className="rounded-xl border border-line p-3">
                <div className="flex items-start gap-2">
                  <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
                    <Field label={`Product ${idx + 1}`}>{(id) => <Select id={id} value={r.itemId} onChange={(e) => setRow(r.key, { itemId: e.target.value, packaging: db.items.find((i) => i.id === e.target.value)?.product?.packSizeLabel ?? '' })}>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>}</Field>
                    <Field label="Actual quantity">{(id) => <NumberInput id={id} value={r.quantity} onChange={(q) => setRow(r.key, { quantity: q })} suffix={item?.unit} data-autofocus={idx === 0 || undefined} />}</Field>
                    <Field label="Packaging">{(id) => <Input id={id} value={r.packaging} onChange={(e) => setRow(r.key, { packaging: e.target.value })} />}</Field>
                    <Field label="Notes" optional>{(id) => <Input id={id} value={r.notes} onChange={(e) => setRow(r.key, { notes: e.target.value })} />}</Field>
                  </div>
                  {v.rows.length > 1 && <IconButton icon={Trash2} label={`Remove product ${idx + 1}`} className="mt-7" onClick={() => set('rows', v.rows.filter((x) => x.key !== r.key))} />}
                </div>
              </div>
            )
          })}
          <Button size="sm" variant="ghost" icon={Plus} onClick={() => set('rows', [...v.rows, mk(products[0].id)])}>Add another product or by-product</Button>
          {errors.outputs && <Notice tone="danger">{errors.outputs}</Notice>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Measured losses & residues" optional error={errors.lossesKg} hint="Moisture loss, screened residue… Leave blank if not measured.">{(id, d, inv) => <NumberInput id={id} aria-describedby={d} invalid={inv} value={v.lossesKg} onChange={(x) => set('lossesKg', x)} suffix="kg" />}</Field>
          <Field label="Loss notes" optional>{(id) => <Textarea id={id} rows={2} value={v.lossNotes} onChange={(e) => set('lossNotes', e.target.value)} />}</Field>
        </div>

        <div className="rounded-xl border border-line bg-sunken/50 p-4 text-sm">
          <p className="mb-2 font-semibold">Mass balance (for information — never forced)</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4">
            <div><dt className="text-xs text-muted">Raw input</dt><dd className="font-medium tabular">{fmtQty(inputKg, 'kg')}</dd></div>
            <div><dt className="text-xs text-muted">Output (kg)</dt><dd className="font-medium tabular">{fmtQty(outKg, 'kg')}{outL ? ` + ${fmtQty(outL, 'L')}` : ''}</dd></div>
            <div><dt className="text-xs text-muted">Recorded losses</dt><dd className="font-medium tabular">{fmtQty(Number(v.lossesKg) || 0, 'kg')}</dd></div>
            <div><dt className="text-xs text-muted">Unexplained</dt><dd className={cn('font-medium tabular', !outL && Math.abs(unexplained) > inputKg * 0.15 && 'text-amber-700')}>{outL ? 'n/a (liquid output)' : fmtQty(unexplained, 'kg')}</dd></div>
          </dl>
        </div>
      </div>
    </Sheet>
  )
}
