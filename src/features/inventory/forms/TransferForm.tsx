import { useMemo } from 'react'
import { ArrowRightLeft } from 'lucide-react'
import type { ID } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Field, Notice, NumberInput, Select, Textarea } from '@/components/ui/Field'
import { Combobox } from '@/components/ui/Combobox'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { transferStock } from '@/services/inventory'
import { allLotViews } from '@/services/stock'
import { lotOptions } from '@/features/common/entities'
import { PermissionNote } from '@/features/common/PermissionNote'
import { fmtQty } from '@/utils/format'

/** Move stock between locations. The moved part becomes a child lot so traceability is kept. */
export function TransferForm({ onClose, lotId }: { onClose: () => void; lotId?: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const views = useMemo(() => allLotViews(db), [db])
  const initial = views.find((x) => x.lot.id === lotId)
  const { values: v, set, errors, setErrors } = useForm({ lotId: lotId ?? '', quantity: (initial?.available ?? '') as number | '', toLocationId: '', notes: '' })
  const view = views.find((x) => x.lot.id === v.lotId)
  const fromLoc = db.locations.find((l) => l.id === view?.lot.locationId)
  const submit = () => {
    const r = tx((d, ctx) => transferStock(d, ctx, { lotId: v.lotId, quantity: Number(v.quantity) || 0, toLocationId: v.toLocationId, notes: v.notes }), {
      onFieldErrors: setErrors,
      success: 'Stock transferred',
      successBody: `${fmtQty(Number(v.quantity), view?.item.unit ?? 'kg')} moved to ${db.locations.find((l) => l.id === v.toLocationId)?.name}. Ledger updated.`,
    })
    if (r.ok) onClose()
  }
  return (
    <Sheet open onClose={onClose} title="Transfer stock" description="Move stock between store locations. The ledger records both sides of the move." footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon={ArrowRightLeft} onClick={submit}>Transfer</Button></>}>
      <div className="space-y-4">
        <PermissionNote permission="stock.transfer" />
        <Field label="Stock lot" required error={errors.lotId}>
          {(id, d, inv) => <Combobox id={id} describedBy={d} invalid={inv} value={v.lotId} onChange={(x) => { set('lotId', x); set('quantity', views.find((y) => y.lot.id === x)?.available ?? '') }} options={lotOptions(db, { views })} />}
        </Field>
        {view && <p className="-mt-2 text-xs text-muted">Currently in <strong className="font-medium text-ink">{fromLoc?.name}</strong> · {fmtQty(view.available, view.item.unit)} free to move{view.reserved > 0 ? ` (${fmtQty(view.reserved, view.item.unit)} reserved for orders stays)` : ''}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Quantity" required error={errors.quantity}>{(id, d, inv) => <NumberInput id={id} aria-describedby={d} invalid={inv} value={v.quantity} onChange={(x) => set('quantity', x)} suffix={view?.item.unit} />}</Field>
          <Field label="Move to" required error={errors.toLocationId}>
            {(id, d, inv) => (
              <Select id={id} aria-describedby={d} invalid={inv} value={v.toLocationId} onChange={(e) => set('toLocationId', e.target.value)}>
                <option value="">Choose location…</option>
                {db.locations.filter((l) => l.active && l.id !== view?.lot.locationId).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </Select>
            )}
          </Field>
        </div>
        <Field label="Notes" optional>{(id) => <Textarea id={id} rows={2} value={v.notes} onChange={(e) => set('notes', e.target.value)} />}</Field>
        <Notice>Moving part of a lot creates a linked lot (e.g. LOT-FG-2026-0012-A) in the new location, so its history still traces back to the original batch.</Notice>
      </div>
    </Sheet>
  )
}
