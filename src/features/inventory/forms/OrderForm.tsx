import { useMemo, useState } from 'react'
import { Building2, CheckCircle2, Plus, Save, Trash2, UserPlus } from 'lucide-react'
import type { CustomerRef, ID } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button, IconButton } from '@/components/ui/Button'
import { Field, FormSection, Input, Notice, NumberInput, Select, Textarea } from '@/components/ui/Field'
import { Combobox } from '@/components/ui/Combobox'
import { Segmented } from '@/components/ui/Layout'
import { Badge } from '@/components/ui/Badge'
import { useDatabase, useTx } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { useForm } from '@/features/common/useForm'
import { confirmOrder, createOrder, updateDraftOrder, type OrderInput } from '@/services/orders'
import { itemStockSummary } from '@/services/stock'
import { personOptions, ProductThumb } from '@/features/common/entities'
import { nairobiDateKey } from '@/utils/dates'
import { fmtKes, fmtQty, round } from '@/utils/format'
import { fmtPhone } from '@/utils/text'
import { cn } from '@/utils/cn'
import { PERSON_ROLE_LABELS, ORG_TYPE_LABELS } from '@/data/labels'
import { PermissionNote } from '@/features/common/PermissionNote'

interface Line {
  key: string
  itemId: ID
  quantity: number | ''
  unitPriceKes: number | ''
}
let seq = 0

export function OrderForm({ onClose, orderId, customerId, organisationId }: { onClose: () => void; orderId?: ID; customerId?: ID; organisationId?: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const openForm = useUi((s) => s.openForm)
  const existing = db.orders.find((o) => o.id === orderId && o.status === 'draft')
  const products = db.items.filter((i) => i.category === 'finished' && i.product?.status === 'active')
  const stock = useMemo(() => itemStockSummary(db), [db])
  const mk = (itemId: ID = '', quantity: number | '' = ''): Line => ({ key: `l${++seq}`, itemId, quantity, unitPriceKes: db.items.find((i) => i.id === itemId)?.product?.demoPriceKes ?? '' })
  const initialCustomer: CustomerRef | null = existing?.customer ?? (customerId ? { kind: 'person', id: customerId } : organisationId ? { kind: 'organisation', id: organisationId } : null)
  const [kind, setKind] = useState<'person' | 'organisation'>(initialCustomer?.kind ?? 'person')
  const { values: v, set, errors, setErrors } = useForm({
    customer: initialCustomer,
    orderDate: existing?.orderDate ?? nairobiDateKey(new Date()),
    lines: existing ? existing.lines.map((l) => ({ key: `l${++seq}`, itemId: l.itemId, quantity: l.quantity, unitPriceKes: l.unitPriceKes })) : [mk()],
    deliveryNotes: existing?.deliveryNotes ?? '',
  })
  const peopleOpts = useMemo(() => personOptions(db), [db])
  const orgOpts = useMemo(() => db.organisations.filter((o) => o.status === 'active').map((o) => ({ value: o.id, label: o.name, keywords: `${o.ref} ${o.phone} ${o.location}`, description: `${ORG_TYPE_LABELS[o.type]} · ${o.location}` })), [db.organisations])
  const total = round(v.lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitPriceKes) || 0), 0))
  const setLine = (key: string, p: Partial<Line>) => set('lines', v.lines.map((l) => (l.key === key ? { ...l, ...p } : l)))

  const person = v.customer?.kind === 'person' ? db.people.find((p) => p.id === v.customer!.id) : undefined
  const org = v.customer?.kind === 'organisation' ? db.organisations.find((o) => o.id === v.customer!.id) : undefined
  const previousOrders = v.customer ? db.orders.filter((o) => o.customer.kind === v.customer!.kind && o.customer.id === v.customer!.id && o.status !== 'draft' && o.id !== existing?.id).length : 0

  const toInput = (): OrderInput => ({
    customer: v.customer,
    orderDate: v.orderDate,
    deliveryNotes: v.deliveryNotes,
    lines: v.lines.filter((l) => l.itemId).map((l) => ({ itemId: l.itemId, quantity: Number(l.quantity) || 0, unitPriceKes: Number(l.unitPriceKes) || 0 })),
  })

  const save = (confirm: boolean) => {
    const r = tx(
      (d, ctx) => {
        if (existing) {
          updateDraftOrder(d, ctx, existing.id, toInput())
          // confirm in the same atomic transaction
          if (confirm) confirmOrder(d, ctx, existing.id)
          return existing
        }
        return createOrder(d, ctx, toInput(), { confirm })
      },
      {
        onFieldErrors: setErrors,
        success: (o) => (confirm ? `Order ${o.ref} confirmed` : `Draft order ${o.ref} saved`),
        successBody: () => (confirm ? (db.settings.reserveOnConfirm ? 'Stock has been reserved for this customer.' : 'Reserve stock from the order page before dispatch.') : 'Drafts do not reserve or remove stock.'),
        successAction: (o) => ({ label: 'Open order', to: `/inventory/orders/${o.id}` }),
      },
    )
    if (r.ok) onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      size="lg"
      title={existing ? `Edit draft ${existing.ref}` : 'New order'}
      description="Choose an existing customer or farmer — or register a new one — then add products from available stock."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button icon={Save} onClick={() => save(false)}>Save draft</Button>
          <Button variant="primary" icon={CheckCircle2} onClick={() => save(true)}>Confirm order</Button>
        </>
      }
    >
      <div className="space-y-7">
        <PermissionNote permission="orders.manage" />
        <FormSection title="Customer">
          <Segmented label="Customer type" value={kind} onChange={(k) => { setKind(k); set('customer', null) }} items={[{ key: 'person', label: 'Farmer / person' }, { key: 'organisation', label: 'Organisation' }]} />
          <Field label={kind === 'person' ? 'Find customer or farmer' : 'Find organisation'} required error={errors.customer} hint="Search by name, phone number or reference.">
            {(id, d, inv) =>
              kind === 'person' ? (
                <Combobox
                  id={id}
                  describedBy={d}
                  invalid={inv}
                  value={v.customer?.kind === 'person' ? v.customer.id : ''}
                  onChange={(pid) => set('customer', pid ? { kind: 'person', id: pid } : null)}
                  options={peopleOpts}
                  placeholder="e.g. Jane, 0712…, GRI-FRM-00124"
                  emptyText="No one matches. Register them as a new customer below."
                  footer={(q, close) => (
                    <button type="button" className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm font-medium text-brand-800 hover:bg-brand-50" onClick={() => { close(); openForm('person', { compact: true, preset: 'customer', initialName: q, onSelected: (pid: ID) => set('customer', { kind: 'person', id: pid }) }) }}>
                      <UserPlus className="size-4" /> Register new customer{q ? ` “${q}”` : ''}
                    </button>
                  )}
                />
              ) : (
                <Combobox
                  id={id}
                  describedBy={d}
                  invalid={inv}
                  value={v.customer?.kind === 'organisation' ? v.customer.id : ''}
                  onChange={(oid) => set('customer', oid ? { kind: 'organisation', id: oid } : null)}
                  options={orgOpts}
                  footer={(q, close) => (
                    <button type="button" className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm font-medium text-brand-800 hover:bg-brand-50" onClick={() => { close(); openForm('organisation', { initialName: q, onSelected: (oid: ID) => set('customer', { kind: 'organisation', id: oid }) }) }}>
                      <Building2 className="size-4" /> Register new organisation{q ? ` “${q}”` : ''}
                    </button>
                  )}
                />
              )
            }
          </Field>
          {(person || org) && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-brand-50/60 px-3 py-2.5 text-sm">
              <span className="font-medium">{person?.fullName ?? org?.name}</span>
              <span className="text-muted">{person ? `${person.ref} · ${fmtPhone(person.phone)}` : org?.ref}</span>
              {person?.roles.map((r) => <Badge key={r} tone="green" dot={false}>{PERSON_ROLE_LABELS[r]}</Badge>)}
              <span className="w-full text-xs text-brand-800">{previousOrders ? `Existing customer — ${previousOrders} previous order${previousOrders > 1 ? 's' : ''}. This order joins the same record.` : 'First order — the purchase will be added to this existing record.'}</span>
            </div>
          )}
        </FormSection>

        <FormSection title="Products">
          <div className="space-y-3">
            {v.lines.map((l, idx) => {
              const item = db.items.find((i) => i.id === l.itemId)
              const avail = item ? stock.get(item.id)?.available ?? 0 : 0
              const over = item && Number(l.quantity) > avail
              return (
                <div key={l.key} className="rounded-xl border border-line p-3">
                  <div className="flex items-start gap-3">
                    <ProductThumb item={item} size="md" className="mt-6 hidden sm:block" />
                    <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[1.6fr_1fr_1fr]">
                      <Field label={`Product ${idx + 1}`}>
                        {(id) => (
                          <Select id={id} value={l.itemId} onChange={(e) => setLine(l.key, { itemId: e.target.value, unitPriceKes: db.items.find((i) => i.id === e.target.value)?.product?.demoPriceKes ?? '' })}>
                            <option value="">Choose product…</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} — {fmtQty(stock.get(p.id)?.available ?? 0, p.unit)} available
                              </option>
                            ))}
                          </Select>
                        )}
                      </Field>
                      <Field label="Quantity">{(id) => <NumberInput id={id} invalid={!!over} value={l.quantity} onChange={(q) => setLine(l.key, { quantity: q })} suffix={item?.unit} />}</Field>
                      <Field label="Price per unit" hint="Demo price — editable">{(id) => <NumberInput id={id} value={l.unitPriceKes} onChange={(q) => setLine(l.key, { unitPriceKes: q })} suffix="KSh" />}</Field>
                    </div>
                    {v.lines.length > 1 && <IconButton icon={Trash2} label={`Remove product ${idx + 1}`} className="mt-6" onClick={() => set('lines', v.lines.filter((x) => x.key !== l.key))} />}
                  </div>
                  {item && (
                    <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs">
                      <span className={cn(over ? 'font-medium text-danger-700' : 'text-muted')}>{over ? `Only ${fmtQty(avail, item.unit)} available. You can save a draft, but it can't be confirmed.` : `${fmtQty(avail, item.unit)} available · ${item.product?.packSizeLabel}`}</span>
                      <span className="font-medium tabular">{fmtKes((Number(l.quantity) || 0) * (Number(l.unitPriceKes) || 0))}</span>
                    </div>
                  )}
                </div>
              )
            })}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button size="sm" variant="ghost" icon={Plus} onClick={() => set('lines', [...v.lines, mk()])}>Add product</Button>
              <p className="text-sm">Order total <strong className="ml-1 font-display text-lg tabular">{fmtKes(total)}</strong></p>
            </div>
            {errors.lines && <Notice tone="danger">{errors.lines}</Notice>}
          </div>
        </FormSection>

        <FormSection title="Details">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Order date">{(id) => <Input id={id} type="date" value={v.orderDate} onChange={(e) => set('orderDate', e.target.value)} />}</Field>
          </div>
          <Field label="Delivery notes" optional>{(id) => <Textarea id={id} rows={2} value={v.deliveryNotes} onChange={(e) => set('deliveryNotes', e.target.value)} placeholder="Pickup, delivery point, contact on arrival…" />}</Field>
          <Notice>Prices are illustrative demo values, not commercial quotations. {db.settings.reserveOnConfirm ? 'Confirming reserves stock immediately.' : 'Stock is reserved in a separate step after confirmation.'}</Notice>
        </FormSection>
      </div>
    </Sheet>
  )
}

