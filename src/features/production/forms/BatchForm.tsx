import { useMemo } from 'react'
import { Plus, Play, Save, Trash2 } from 'lucide-react'
import type { ID } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button, IconButton } from '@/components/ui/Button'
import { Field, FormSection, Input, Notice, NumberInput, Select, Textarea } from '@/components/ui/Field'
import { Combobox } from '@/components/ui/Combobox'
import { useDatabase, useTx } from '@/store/hooks'
import { useCurrentUser } from '@/store/appStore'
import { useForm } from '@/features/common/useForm'
import { createBatch, updateDraftBatch, type BatchInput } from '@/services/production'
import { allLotViews } from '@/services/stock'
import { lotOptions } from '@/features/common/entities'
import { nairobiDateKey } from '@/utils/dates'
import { fmtQty, round } from '@/utils/format'
import { cn } from '@/utils/cn'
import { PermissionNote } from '@/features/common/PermissionNote'

interface Row {
  key: string
  lotId: ID
  quantity: number | ''
}

let rowSeq = 0
const newRow = (lotId: ID = '', quantity: number | '' = ''): Row => ({ key: `r${++rowSeq}`, lotId, quantity })

export function BatchForm({ onClose, prefillLotId, batchId }: { onClose: () => void; prefillLotId?: ID; batchId?: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const user = useCurrentUser()
  const existing = db.batches.find((b) => b.id === batchId && b.status === 'draft')
  const products = db.items.filter((i) => i.category === 'finished' && i.product?.status === 'active')
  const views = useMemo(() => allLotViews(db), [db])
  const prefill = views.find((v) => v.lot.id === prefillLotId)
  const defaultProduct = existing?.primaryItemId ?? (prefill?.item.id === 'itm-rw-manure' ? 'itm-fg-granulated' : 'itm-fg-bsfl')
  const procFor = (itemId: ID) => db.processes.find((p) => p.productionType === db.items.find((i) => i.id === itemId)?.product?.productionType)?.id ?? db.processes[0].id

  const { values: v, set, errors, setErrors } = useForm({
    primaryItemId: products.some((p) => p.id === defaultProduct) ? defaultProduct : products[0]?.id ?? '',
    processId: existing?.processId ?? procFor(defaultProduct),
    supervisorId: existing?.supervisorId ?? (user.role === 'production' ? user.id : db.users.find((u) => u.role === 'production')?.id ?? user.id),
    startDate: existing?.startDate ?? nairobiDateKey(new Date()),
    plannedOutputQty: (existing?.plannedOutputQty ?? '') as number | '',
    rows: existing ? existing.plannedInputs.map((i) => newRow(i.lotId, i.quantity)) : prefill ? [newRow(prefill.lot.id, prefill.available)] : [newRow()],
    otherMaterials: existing?.otherMaterials ?? '',
    notes: existing?.notes ?? '',
    costEstimateKes: (existing?.costEstimateKes ?? '') as number | '',
  })

  const product = db.items.find((i) => i.id === v.primaryItemId)
  const process = db.processes.find((p) => p.id === v.processId)
  const totalKg = round(v.rows.reduce((s, r) => s + (views.find((x) => x.lot.id === r.lotId)?.item.unit === 'kg' ? Number(r.quantity) || 0 : 0), 0))

  const setRow = (key: string, patch: Partial<Row>) => set('rows', v.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  const toInput = (): BatchInput => ({
    processId: v.processId,
    primaryItemId: v.primaryItemId,
    supervisorId: v.supervisorId,
    startDate: v.startDate,
    plannedOutputQty: Number(v.plannedOutputQty) || 0,
    plannedInputs: v.rows.filter((r) => r.lotId).map((r) => ({ lotId: r.lotId, quantity: Number(r.quantity) || 0 })),
    otherMaterials: v.otherMaterials,
    notes: v.notes,
    costEstimateKes: Number(v.costEstimateKes) || undefined,
  })

  const save = (start: boolean) => {
    const input = toInput()
    if (start && input.plannedInputs.length === 0) {
      setErrors({ plannedInputs: 'Choose at least one raw material lot to start production.' })
      return
    }
    const r = tx(
      (d, ctx) => {
        if (existing) {
          updateDraftBatch(d, ctx, existing.id, input)
          return existing
        }
        return createBatch(d, ctx, input, { start })
      },
      {
        onFieldErrors: setErrors,
        success: (b) => (start ? `Production started — ${b.ref}` : `Draft batch ${b.ref} saved`),
        successBody: () => (start ? `${fmtQty(totalKg, 'kg')} deducted from raw material stock.` : 'No stock is used until production starts.'),
        successAction: (b) => ({ label: 'Open batch', to: `/production/batches/${b.id}` }),
      },
    )
    if (r.ok) onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      size="lg"
      title={existing ? `Edit draft ${existing.ref}` : 'Start production'}
      description="Choose the product and the raw material lots this batch will use. The batch number is generated automatically."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button icon={Save} onClick={() => save(false)}>{existing ? 'Save draft' : 'Save as draft'}</Button>
          {!existing && <Button variant="primary" icon={Play} onClick={() => save(true)}>Start production now</Button>}
        </>
      }
    >
      <div className="space-y-7">
        <PermissionNote permission="production.manage" />
        <FormSection title="Product & process">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Main product" required error={errors.primaryItemId}>
              {(id, d, inv) => (
                <Select id={id} aria-describedby={d} invalid={inv} value={v.primaryItemId} onChange={(e) => { set('primaryItemId', e.target.value); set('processId', procFor(e.target.value)) }}>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Process" error={errors.processId} hint={process ? `Stages: ${process.stages.join(' → ')}` : undefined}>
              {(id) => <Select id={id} value={v.processId} onChange={(e) => set('processId', e.target.value)}>{db.processes.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>}
            </Field>
            <Field label="Supervisor" required error={errors.supervisorId}>
              {(id) => <Select id={id} value={v.supervisorId} onChange={(e) => set('supervisorId', e.target.value)}>{db.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>}
            </Field>
            <Field label="Start date" required error={errors.startDate}>{(id) => <Input id={id} type="date" value={v.startDate} onChange={(e) => set('startDate', e.target.value)} />}</Field>
            <Field label="Planned output" optional hint="A target for reference only — actual output is measured and entered later.">
              {(id) => <NumberInput id={id} value={v.plannedOutputQty} onChange={(x) => set('plannedOutputQty', x)} suffix={product?.unit} />}
            </Field>
            <Field label="Cost estimate" optional hint="Illustrative, for reports.">{(id) => <NumberInput id={id} value={v.costEstimateKes} onChange={(x) => set('costEstimateKes', x)} suffix="KSh" />}</Field>
          </div>
        </FormSection>

        <FormSection title="Raw material inputs" description="Only accepted, available stock can be used. You can combine several lots.">
          <div className="space-y-3">
            {v.rows.map((r, idx) => {
              const view = views.find((x) => x.lot.id === r.lotId)
              const over = view && Number(r.quantity) > view.available
              return (
                <div key={r.key} className="rounded-xl border border-line p-3">
                  <div className="flex items-start gap-2">
                    <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[1fr_160px]">
                      <Field label={`Lot ${idx + 1}`}>
                        {(id) => (
                          <Combobox
                            id={id}
                            value={r.lotId}
                            onChange={(lotId) => {
                              const vw = views.find((x) => x.lot.id === lotId)
                              setRow(r.key, { lotId, quantity: r.quantity === '' && vw ? vw.available : r.quantity })
                            }}
                            options={lotOptions(db, { categories: ['raw_waste', 'raw_material', 'packaging'], views, excludeIds: v.rows.filter((x) => x.key !== r.key).map((x) => x.lotId) })}
                            placeholder="Search lot code, material or source…"
                            emptyText="No available material matches. Receive waste first."
                          />
                        )}
                      </Field>
                      <Field label="Quantity to use">
                        {(id) => <NumberInput id={id} invalid={!!over} value={r.quantity} onChange={(q) => setRow(r.key, { quantity: q })} suffix={view?.item.unit ?? 'kg'} />}
                      </Field>
                    </div>
                    {v.rows.length > 1 && <IconButton icon={Trash2} label={`Remove lot ${idx + 1}`} className="mt-7" onClick={() => set('rows', v.rows.filter((x) => x.key !== r.key))} />}
                  </div>
                  {view && (
                    <p className={cn('mt-2 text-xs', over ? 'font-medium text-danger-700' : 'text-muted')}>
                      {over ? `Only ${fmtQty(view.available, view.item.unit)} available — reduce the quantity.` : `${fmtQty(view.available, view.item.unit)} available in ${view.lot.code}`}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button size="sm" variant="ghost" icon={Plus} onClick={() => set('rows', [...v.rows, newRow()])}>Add another lot</Button>
            <p className="text-sm">
              Total raw input: <strong className="tabular">{fmtQty(totalKg, 'kg')}</strong>
            </p>
          </div>
          {errors.plannedInputs && <Notice tone="danger">{errors.plannedInputs}</Notice>}
        </FormSection>

        <FormSection title="Other details">
          <Field label="Other ingredients or materials" optional hint="e.g. BSF neonates, water, emulsifier — free text.">{(id) => <Input id={id} value={v.otherMaterials} onChange={(e) => set('otherMaterials', e.target.value)} />}</Field>
          <Field label="Production notes" optional>{(id) => <Textarea id={id} value={v.notes} onChange={(e) => set('notes', e.target.value)} rows={2} />}</Field>
        </FormSection>
        <Notice>Saving as a draft reserves nothing. <strong>Start production</strong> deducts the quantities above from stock straight away, with a ledger movement for each lot.</Notice>
      </div>
    </Sheet>
  )
}
