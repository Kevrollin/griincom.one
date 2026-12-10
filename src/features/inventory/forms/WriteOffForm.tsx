import { useMemo } from 'react'
import type { ID } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { ChoiceCards, Field, Notice, NumberInput, Textarea } from '@/components/ui/Field'
import { Combobox } from '@/components/ui/Combobox'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { requestWriteOff } from '@/services/inventory'
import { allLotViews } from '@/services/stock'
import { lotOriginLabel } from '@/features/common/entities'
import { PermissionNote } from '@/features/common/PermissionNote'
import { fmtQty } from '@/utils/format'

/** Request a damage/expiry write-off. Nothing leaves stock until a manager approves it. */
export function WriteOffForm({ onClose, lotId }: { onClose: () => void; lotId?: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const views = useMemo(() => allLotViews(db).filter((x) => x.onHand > 0), [db])
  const { values: v, set, errors, setErrors } = useForm({ lotId: lotId ?? '', quantity: '' as number | '', type: 'damage' as 'damage' | 'expiry', reason: '' })
  const view = views.find((x) => x.lot.id === v.lotId)
  const options = views.map((x) => ({ value: x.lot.id, label: `${x.lot.code} — ${x.item.name}`, keywords: x.item.name, description: `${fmtQty(x.onHand, x.item.unit)} on hand · ${lotOriginLabel(db, x.lot.id)}` }))
  const submit = () => {
    const r = tx((d, ctx) => requestWriteOff(d, ctx, { lotId: v.lotId, quantity: Number(v.quantity) || 0, type: v.type, reason: v.reason }), {
      onFieldErrors: setErrors,
      success: (adj) => `Write-off ${adj.ref} sent for approval`,
      successBody: 'Stock stays on record until a manager approves it.',
      successAction: { label: 'Approval queue', to: '/inventory/stocktake' },
    })
    if (r.ok) onClose()
  }
  return (
    <Sheet open onClose={onClose} title="Request write-off" description="Damaged, spoiled or expired stock. A manager must approve before the ledger changes." footer={<><Button onClick={onClose}>Cancel</Button><Button variant="danger" onClick={submit}>Send for approval</Button></>}>
      <div className="space-y-4">
        <PermissionNote permission="stock.count" />
        <Field label="Stock lot" required error={errors.lotId}>{(id, d, inv) => <Combobox id={id} describedBy={d} invalid={inv} value={v.lotId} onChange={(x) => set('lotId', x)} options={options} />}</Field>
        <Field label="Reason type">{() => <ChoiceCards name="wo-type" value={v.type} onChange={(t) => set('type', t)} options={[{ value: 'damage', label: 'Damage / spoilage' }, { value: 'expiry', label: 'Expired' }]} />}</Field>
        <Field label="Quantity to write off" required error={errors.quantity} hint={view ? `${fmtQty(view.onHand, view.item.unit)} on hand${view.reserved ? `, ${fmtQty(view.reserved, view.item.unit)} reserved` : ''}` : undefined}>
          {(id, d, inv) => <NumberInput id={id} aria-describedby={d} invalid={inv} value={v.quantity} onChange={(x) => set('quantity', x)} suffix={view?.item.unit} />}
        </Field>
        <Field label="What happened?" required error={errors.reason}>{(id, d, inv) => <Textarea id={id} aria-describedby={d} invalid={inv} rows={3} value={v.reason} onChange={(e) => set('reason', e.target.value)} placeholder="e.g. Bags torn during offloading, contents wet" />}</Field>
        {errors.counts && <Notice tone="danger">{errors.counts}</Notice>}
      </div>
    </Sheet>
  )
}
