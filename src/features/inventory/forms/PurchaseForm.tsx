import { PackagePlus } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Field, Input, Notice, NumberInput, Select, Textarea } from '@/components/ui/Field'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { receivePurchase } from '@/services/inventory'
import { PermissionNote } from '@/features/common/PermissionNote'
import { ITEM_CATEGORY_LABELS } from '@/data/labels'
import { fmtQty } from '@/utils/format'

/** Goods received note for bought-in materials, packaging and supplies. */
export function PurchaseForm({ onClose, itemId }: { onClose: () => void; itemId?: string }) {
  const db = useDatabase()
  const tx = useTx()
  const receivable = db.items.filter((i) => ['raw_material', 'packaging', 'supply'].includes(i.category))
  const first = db.items.find((i) => i.id === itemId)
  const { values: v, set, errors, setErrors } = useForm({
    itemId: itemId ?? '',
    quantity: '' as number | '',
    locationId: first?.defaultLocationId ?? db.locations.find((l) => l.id === 'loc-main')?.id ?? db.locations[0]?.id ?? '',
    supplier: '',
    reference: '',
    expiryDate: '',
    notes: '',
  })
  const item = db.items.find((i) => i.id === v.itemId)
  const submit = () => {
    const r = tx((d, ctx) => receivePurchase(d, ctx, { ...v, quantity: Number(v.quantity) || 0, expiryDate: v.expiryDate || undefined }), {
      onFieldErrors: setErrors,
      success: (lot) => `Received into lot ${lot.code}`,
      successBody: `${fmtQty(Number(v.quantity), item?.unit ?? 'kg')} ${item?.name} added to stock.`,
      successAction: (lot) => ({ label: 'View lot', to: `/inventory/lots/${lot.id}` }),
    })
    if (r.ok) onClose()
  }
  return (
    <Sheet open onClose={onClose} title="Receive purchased stock" description="Bulking agents, additives, packaging and supplies bought from suppliers." footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon={PackagePlus} onClick={submit}>Receive stock</Button></>}>
      <div className="space-y-4">
        <PermissionNote permission="stock.receive" />
        <Field label="Material" required error={errors.itemId}>
          {(id, d, inv) => (
            <Select id={id} aria-describedby={d} invalid={inv} value={v.itemId} onChange={(e) => { set('itemId', e.target.value); const it = db.items.find((i) => i.id === e.target.value); if (it) set('locationId', it.defaultLocationId) }}>
              <option value="">Choose…</option>
              {(['raw_material', 'packaging', 'supply'] as const).map((cat) => (
                <optgroup key={cat} label={ITEM_CATEGORY_LABELS[cat]}>
                  {receivable.filter((i) => i.category === cat).map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
                </optgroup>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Quantity received" required error={errors.quantity}>{(id, d, inv) => <NumberInput id={id} aria-describedby={d} invalid={inv} value={v.quantity} onChange={(x) => set('quantity', x)} suffix={item?.unit} />}</Field>
          <Field label="Store in" required error={errors.locationId}>
            {(id) => (
              <Select id={id} value={v.locationId} onChange={(e) => set('locationId', e.target.value)}>
                {db.locations.filter((l) => l.active).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Supplier" required error={errors.supplier}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={v.supplier} onChange={(e) => set('supplier', e.target.value)} placeholder="e.g. Lanet Agrovet Supplies" list="suppliers" />}</Field>
          <Field label="Delivery note / invoice no." optional>{(id) => <Input id={id} value={v.reference} onChange={(e) => set('reference', e.target.value)} />}</Field>
          <Field label="Expiry date" optional>{(id) => <Input id={id} type="date" value={v.expiryDate} onChange={(e) => set('expiryDate', e.target.value)} />}</Field>
        </div>
        <datalist id="suppliers">{db.organisations.map((o) => <option key={o.id} value={o.name} />)}</datalist>
        <Field label="Notes" optional>{(id) => <Textarea id={id} rows={2} value={v.notes} onChange={(e) => set('notes', e.target.value)} />}</Field>
        <Notice>Organic waste is received through Waste Management so it is weighed and traced to its source. Finished products only enter stock after quality approval.</Notice>
      </div>
    </Sheet>
  )
}
