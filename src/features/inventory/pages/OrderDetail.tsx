import { useParams } from 'react-router-dom'
import { Banknote, CheckCircle2, ClipboardCheck, Lock, Pencil, Printer, Truck, XCircle } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { KeyValue, PageHeader, Stat } from '@/components/ui/Layout'
import { Notice } from '@/components/ui/Field'
import { Timeline } from '@/components/ui/Timeline'
import { BackLink } from '@/components/layout/ModuleLayout'
import { useDatabase, useTx } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { cancelOrder, completeOrder, confirmOrder, customerName, lineDispatched, lineReserved, orderPaid, orderPending, orderTotal, reserveOrder, setPaymentStatus } from '@/services/orders'
import { NotFound } from '@/features/common/NotFound'
import { CustomerLink, LotLink, ProductThumb, userName } from '@/features/common/entities'
import { DemoLabel } from '@/components/layout/AppShell'
import { ORDER_STATUS, PAYMENT_METHOD_LABELS, PAYMENT_STATUS } from '@/data/labels'
import { fmtDate, fmtDateTime } from '@/utils/dates'
import { fmtKes, fmtQty, round } from '@/utils/format'

export function OrderDetail() {
  const { id } = useParams()
  const db = useDatabase()
  const tx = useTx()
  const openForm = useUi((s) => s.openForm)
  const askConfirm = useUi((s) => s.askConfirm)
  const o = db.orders.find((x) => x.id === id)
  if (!o) return <NotFound what="order" />
  const total = orderTotal(o)
  const paid = orderPaid(db, o.id)
  const pending = orderPending(db, o.id)
  const balance = round(total - paid, 2)
  const payments = db.payments.filter((p) => p.orderId === o.id).sort((a, b) => b.at.localeCompare(a.at))
  const canPay = !['draft', 'cancelled'].includes(o.status) && round(total - paid - pending, 2) > 0.5
  const canCancel = ['draft', 'confirmed', 'reserved'].includes(o.status)
  const canDispatch = o.status === 'reserved' || o.status === 'partially_dispatched'
  const name = customerName(db, o.customer)

  const cancel = () =>
    askConfirm({
      title: `Cancel ${o.ref}?`,
      body: o.status === 'reserved' ? 'Reserved stock will be released back to available stock. Pending payments will be marked failed.' : 'The order will be kept as cancelled.',
      confirmLabel: 'Cancel order',
      tone: 'danger',
      reason: { label: 'Reason', required: true, placeholder: 'e.g. Customer postponed planting' },
      onConfirm: (reason) => tx((d, ctx) => cancelOrder(d, ctx, o.id, reason), { success: `${o.ref} cancelled`, successBody: 'Any reserved stock is available again.' }).ok,
    })

  return (
    <div className="space-y-6">
      <div className="mb-4 hidden print:block">
        <img src="assets/griincom/logo-1.png" alt="Griincom" className="h-8" />
        <p className="mt-2 text-sm">Order summary · {o.ref} · printed {fmtDateTime(new Date().toISOString())}</p>
        <DemoLabel />
      </div>
      <PageHeader
        back={<BackLink to="/inventory/orders">Orders</BackLink>}
        eyebrow={o.ref}
        title={name}
        description={`Ordered ${fmtDate(o.orderDate)} · ${o.lines.length} product${o.lines.length === 1 ? '' : 's'} · created by ${userName(db, o.createdBy)}`}
        actions={
          <>
            {canCancel && <Button variant="ghost" icon={XCircle} onClick={cancel}>Cancel order</Button>}
            <Button variant="ghost" icon={Printer} onClick={() => window.print()}>Print</Button>
            {o.status === 'draft' && <Button icon={Pencil} onClick={() => openForm('order', { orderId: o.id })}>Edit draft</Button>}
            {o.status === 'draft' && <Button variant="primary" icon={CheckCircle2} onClick={() => tx((d, ctx) => confirmOrder(d, ctx, o.id), { success: `${o.ref} confirmed`, successBody: db.settings.reserveOnConfirm ? 'Stock reserved for this customer.' : 'Reserve stock before dispatch.' })}>Confirm order</Button>}
            {o.status === 'confirmed' && <Button variant="primary" icon={Lock} onClick={() => tx((d, ctx) => reserveOrder(d, ctx, o.id), { success: 'Stock reserved', successBody: 'Reserved stock is no longer available to other orders.' })}>Reserve stock</Button>}
            {canPay && <Button icon={Banknote} onClick={() => openForm('payment', { orderId: o.id })}>Record payment</Button>}
            {canDispatch && <Button variant="primary" icon={Truck} onClick={() => openForm('dispatch', { orderId: o.id })}>Dispatch</Button>}
            {o.status === 'dispatched' && balance <= 0.5 && <Button variant="primary" icon={ClipboardCheck} onClick={() => tx((d, ctx) => completeOrder(d, ctx, o.id), { success: `${o.ref} completed` })}>Complete</Button>}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge map={ORDER_STATUS} value={o.status} />
        {balance <= 0.5 && o.status !== 'draft' && o.status !== 'cancelled' ? <Badge tone="green">Paid in full</Badge> : paid > 0 ? <Badge tone="amber">Part paid</Badge> : o.status !== 'draft' && o.status !== 'cancelled' ? <Badge tone="neutral">Unpaid</Badge> : null}
      </div>
      {o.status === 'draft' && <Notice title="Draft">Drafts don’t reserve stock. Confirm the order to {db.settings.reserveOnConfirm ? 'reserve stock automatically' : 'move it forward'}.</Notice>}
      {o.status === 'confirmed' && <Notice tone="warning" title="Stock not yet reserved">Reserve stock so it is held for this customer and can be dispatched.</Notice>}
      {o.status === 'cancelled' && <Notice tone="danger" title="Cancelled">{o.cancelReason}</Notice>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Order total" value={fmtKes(total)} sub="illustrative demo prices" tone="neutral" />
        <Stat label="Paid (verified)" value={fmtKes(paid)} sub={pending ? `${fmtKes(pending)} pending` : 'simulated payments'} />
        <Stat label="Balance" value={fmtKes(Math.max(0, balance))} tone={balance > 0.5 && o.status !== 'cancelled' ? 'amber' : 'green'} />
        <Stat label="Dispatched" value={`${o.dispatches.length} dispatch${o.dispatches.length === 1 ? '' : 'es'}`} sub={o.dispatches[0] ? `last ${fmtDate(o.dispatches.at(-1)!.at)}` : 'nothing has left yet'} tone="neutral" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Products" description="Reserved lots are chosen oldest-first (FIFO)" />
            <ul className="divide-y divide-line border-t border-line">
              {o.lines.map((l) => {
                const item = db.items.find((i) => i.id === l.itemId)
                const reserved = lineReserved(l)
                const dispatched = lineDispatched(l)
                return (
                  <li key={l.id} className="flex flex-wrap items-start gap-3 px-4 py-3.5 sm:px-5">
                    <ProductThumb item={item} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{item?.name}</p>
                      <p className="text-xs text-muted">
                        {fmtQty(l.quantity, item?.unit ?? '')} × {fmtKes(l.unitPriceKes)} · reserved {fmtQty(reserved, item?.unit ?? '')} · dispatched {fmtQty(dispatched, item?.unit ?? '')}
                      </p>
                      {l.allocations.length > 0 && (
                        <p className="mt-1 flex flex-wrap gap-x-3 text-xs">
                          {l.allocations.map((a) => (
                            <span key={a.lotId}>
                              <LotLink db={db} id={a.lotId} /> <span className="text-muted">{fmtQty(a.quantity, item?.unit ?? '')}</span>
                            </span>
                          ))}
                        </p>
                      )}
                    </div>
                    <span className="font-medium tabular">{fmtKes(l.quantity * l.unitPriceKes)}</span>
                  </li>
                )
              })}
              <li className="flex justify-between px-4 py-3 text-sm font-semibold sm:px-5">
                <span>Total</span>
                <span className="tabular">{fmtKes(total)}</span>
              </li>
            </ul>
          </Card>
          <Card>
            <CardHeader title="Payments" description="Simulated — no M-Pesa or bank connection" actions={canPay ? <Button size="sm" icon={Banknote} onClick={() => openForm('payment', { orderId: o.id })}>Record payment</Button> : undefined} />
            {payments.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted">No payments recorded.</p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{fmtKes(p.amountKes)} · {PAYMENT_METHOD_LABELS[p.method]}</p>
                      <p className="text-xs text-muted"><span className="font-mono">{p.transactionRef}</span> · {fmtDateTime(p.at)} · {userName(db, p.recordedBy)}</p>
                    </div>
                    <StatusBadge map={PAYMENT_STATUS} value={p.status} />
                    {p.status === 'pending' && (
                      <span className="flex gap-2">
                        <Button size="sm" variant="subtle" onClick={() => tx((d, ctx) => setPaymentStatus(d, ctx, p.id, 'verified'), { success: 'Payment verified' })}>Verify</Button>
                        <Button size="sm" variant="ghost" onClick={() => tx((d, ctx) => setPaymentStatus(d, ctx, p.id, 'failed'), { success: 'Payment marked failed' })}>Failed</Button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Dispatches" />
            {o.dispatches.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted">Nothing dispatched yet.</p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {o.dispatches.map((d) => (
                  <li key={d.id} className="px-4 py-3 sm:px-5">
                    <p className="text-sm font-medium">{d.ref} · {fmtDateTime(d.at)}</p>
                    <p className="text-xs text-muted">{d.vehicleOrMethod} · {userName(db, d.by)}{d.notes ? ` · ${d.notes}` : ''}</p>
                    <p className="mt-1 flex flex-wrap gap-x-3 text-xs">
                      {d.lines.map((x, i) => {
                        const line = o.lines.find((l) => l.id === x.lineId)
                        const item = db.items.find((it) => it.id === line?.itemId)
                        return <span key={i}>{fmtQty(x.quantity, item?.unit ?? '')} {item?.name} from <LotLink db={db} id={x.lotId} /></span>
                      })}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Customer" />
            <div className="px-5 pb-5">
              <KeyValue columns={1} items={[{ label: 'Name', value: <CustomerLink db={db} customer={o.customer} /> }, { label: 'Type', value: o.customer.kind === 'person' ? 'Farmer / individual' : 'Organisation' }, { label: 'Delivery notes', value: o.deliveryNotes || '—' }]} />
            </div>
          </Card>
          <Card>
            <CardHeader title="History" />
            <div className="px-5 pb-5">
              <Timeline items={[...o.history].reverse().map((h, i) => ({ id: `${h.at}-${i}`, title: ORDER_STATUS[h.status].label, meta: `${fmtDateTime(h.at)} · ${userName(db, h.by)}`, body: h.note, tone: h.status === 'completed' ? 'green' : h.status === 'cancelled' ? 'red' : 'neutral' }))} />
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
