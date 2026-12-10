import { useMemo } from 'react'
import type { ID } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Field, NumberInput } from '@/components/ui/Field'
import { Combobox } from '@/components/ui/Combobox'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { addBatchInput } from '@/services/production'
import { allLotViews } from '@/services/stock'
import { lotOptions } from '@/features/common/entities'
import { fmtQty } from '@/utils/format'

export function BatchInputForm({ onClose, batchId }: { onClose: () => void; batchId: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const b = db.batches.find((x) => x.id === batchId)!
  const views = useMemo(() => allLotViews(db), [db])
  const { values: v, set, errors, setErrors } = useForm({ lotId: '', quantity: '' as number | '' })
  const view = views.find((x) => x.lot.id === v.lotId)
  const submit = () => {
    const r = tx((d, ctx) => addBatchInput(d, ctx, b.id, { lotId: v.lotId, quantity: Number(v.quantity) || 0 }), {
      onFieldErrors: setErrors,
      success: 'Material added to the batch',
      successBody: `${fmtQty(Number(v.quantity), view?.item.unit ?? 'kg')} deducted from ${view?.lot.code}.`,
    })
    if (r.ok) onClose()
  }
  return (
    <Sheet open onClose={onClose} title={`Add material to ${b.ref}`} description="For processes that are fed over several days (e.g. composting)." footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit}>Use material</Button></>}>
      <div className="space-y-4">
        <Field label="Stock lot" required error={errors.lotId}>{(id, d, inv) => <Combobox id={id} describedBy={d} invalid={inv} value={v.lotId} onChange={(x) => { set('lotId', x); const vw = views.find((y) => y.lot.id === x); if (vw && v.quantity === '') set('quantity', vw.available) }} options={lotOptions(db, { categories: ['raw_waste', 'raw_material', 'packaging'], views })} />}</Field>
        <Field label="Quantity" required error={errors.quantity} hint={view ? `${fmtQty(view.available, view.item.unit)} available` : undefined}>{(id, d, inv) => <NumberInput id={id} aria-describedby={d} invalid={inv} value={v.quantity} onChange={(x) => set('quantity', x)} suffix={view?.item.unit ?? 'kg'} />}</Field>
      </div>
    </Sheet>
  )
}
