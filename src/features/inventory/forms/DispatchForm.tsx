import type { ID } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Field, Input, Notice, NumberInput, Textarea } from '@/components/ui/Field'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { customerName, dispatchOrder, lineDispatched, lineReserved, orderPaid, orderTotal } from '@/services/orders'
import { ProductThumb } from '@/features/common/entities'
import { PermissionNote } from '@/features/common/PermissionNote'
import { fmtKes, fmtQty, round } from '@/utils/format'

export function DispatchForm({ onClose, orderId }: { onClose: () => void; orderId: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const o = db.orders.find((x) => x.id === orderId)!
  const open = (l: (typeof o.lines)[number]) => round(lineReserved(l) - lineDispatched(l))
  const { values: v, set, errors, setErrors } = useForm({
    qty: Object.fromEntries(o.lines.map((l) => [l.id, open(l)])) as Record<ID, number | ''>,
    vehicleOrMethod: db.vehicles.find((x) => x.active)?.registration ?? 'Customer pickup',
    notes: '',
  })
  const unpaid = round(orderTotal(o) - orderPaid(db, o.id))

  const submit = () => {
    const r = tx((d, ctx) => dispatchOrder(d, ctx, o.id, { lines: o.lines.map((l) => ({ lineId: l.id, quantity: Number(v.qty[l.id]) || 0 })), vehicleOrMethod: v.vehicleOrMethod, notes: v.notes }), {
      onFieldErrors: setErrors,
      success: (dsp) => `Dispatched — ${dsp.ref}`,
      successBody: 'Stock has left the store and the ledger has been updated.',
    })
    if (r.ok) onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={`Dispatch ${o.ref}`}
      description={`To ${customerName(db, o.customer)}. Dispatch removes the reserved stock from its lots.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>Confirm dispatch</Button>
        </>
      }
    >
      <div className="space-y-5">
        <PermissionNote permission="stock.dispatch" />
        <div className="space-y-3">
          {o.lines.map((l) => {
            const item = db.items.find((i) => i.id === l.itemId)
            const remaining = open(l)
            return (
              <div key={l.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                <ProductThumb item={item} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{item?.name}</p>
                  <p className="text-xs text-muted">
                    Ordered {fmtQty(l.quantity, item?.unit ?? 'kg')} · dispatched {fmtQty(lineDispatched(l), item?.unit ?? 'kg')} · {fmtQty(remaining, item?.unit ?? 'kg')} ready
                  </p>
                  <p className="mt-0.5 text-xs text-subtle">From lot{l.allocations.length > 1 ? 's' : ''} {l.allocations.map((a) => db.lots.find((x) => x.id === a.lotId)?.code).join(', ')}</p>
                </div>
                <div className="w-32 shrink-0">
                  <NumberInput aria-label={`Quantity of ${item?.name} to dispatch`} value={v.qty[l.id]} disabled={remaining <= 0} onChange={(q) => set('qty', { ...v.qty, [l.id]: q })} suffix={item?.unit} />
                </div>
              </div>
            )
          })}
          {errors.lines && <Notice tone="danger">{errors.lines}</Notice>}
        </div>
        <Field label="Vehicle or method" required error={errors.vehicleOrMethod}>
          {(id, d, inv) => (
            <>
              <Input id={id} aria-describedby={d} invalid={inv} list="dispatch-methods" value={v.vehicleOrMethod} onChange={(e) => set('vehicleOrMethod', e.target.value)} />
              <datalist id="dispatch-methods">
                {db.vehicles.filter((x) => x.active).map((x) => <option key={x.id} value={x.registration}>{x.description}</option>)}
                <option value="Customer pickup" />
                <option value="Courier" />
              </datalist>
            </>
          )}
        </Field>
        <Field label="Notes" optional>{(id) => <Textarea id={id} rows={2} value={v.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Delivery point, who received…" />}</Field>
        {unpaid > 0.5 && <Notice tone="warning">{fmtKes(unpaid)} is not yet verified as paid. You can dispatch on credit; the order completes once payment is verified.</Notice>}
      </div>
    </Sheet>
  )
}
