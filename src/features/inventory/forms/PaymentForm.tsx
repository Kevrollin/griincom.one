import { useState } from 'react'
import { Banknote, Landmark, RefreshCw, Smartphone } from 'lucide-react'
import type { ID, PaymentMethod, PaymentStatus } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { ChoiceCards, Field, Input, Notice, NumberInput, Textarea } from '@/components/ui/Field'
import { useDatabase, useTx } from '@/store/hooks'
import { useForm } from '@/features/common/useForm'
import { customerName, mockMpesaRef, orderPaid, orderPending, orderTotal, recordPayment } from '@/services/orders'
import { PermissionNote } from '@/features/common/PermissionNote'
import { fmtKes, round } from '@/utils/format'

/** Simulated payment capture — no real money moves and no M-Pesa API is called. */
export function PaymentForm({ onClose, orderId }: { onClose: () => void; orderId: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const o = db.orders.find((x) => x.id === orderId)!
  const total = orderTotal(o)
  const paid = orderPaid(db, o.id)
  const pending = orderPending(db, o.id)
  const outstanding = round(total - paid - pending, 2)
  const [simulating, setSimulating] = useState(false)
  const { values: v, set, errors, setErrors } = useForm({
    method: 'mpesa' as PaymentMethod,
    amountKes: (outstanding > 0 ? outstanding : '') as number | '',
    transactionRef: mockMpesaRef(),
    status: 'verified' as PaymentStatus,
    notes: '',
  })

  const simulateMpesa = () => {
    setSimulating(true)
    window.setTimeout(() => {
      set('transactionRef', mockMpesaRef())
      setSimulating(false)
    }, 700)
  }

  const submit = () => {
    const r = tx((d, ctx) => recordPayment(d, ctx, o.id, { ...v, amountKes: Number(v.amountKes) || 0 }), {
      onFieldErrors: setErrors,
      success: (p) => `${p.status === 'verified' ? 'Payment verified' : p.status === 'pending' ? 'Payment recorded as pending' : 'Failed payment recorded'} — ${fmtKes(p.amountKes)}`,
      successBody: (p) => `${p.ref} · reference ${p.transactionRef}. Simulated — no money has moved.`,
    })
    if (r.ok) onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={`Record payment — ${o.ref}`}
      description={`${customerName(db, o.customer)} · order total ${fmtKes(total)}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>Record payment</Button>
        </>
      }
    >
      <div className="space-y-5">
        <PermissionNote permission="orders.payments" />
        <dl className="grid grid-cols-3 gap-2 rounded-xl bg-sunken p-3 text-center text-sm">
          <div><dt className="text-xs text-muted">Total</dt><dd className="font-semibold tabular">{fmtKes(total)}</dd></div>
          <div><dt className="text-xs text-muted">Verified</dt><dd className="font-semibold text-brand-800 tabular">{fmtKes(paid)}</dd></div>
          <div><dt className="text-xs text-muted">Outstanding</dt><dd className="font-semibold tabular">{fmtKes(Math.max(0, outstanding))}</dd></div>
        </dl>
        {pending > 0 && <Notice tone="warning">{fmtKes(pending)} is recorded but still pending verification.</Notice>}
        <Field label="Payment method">
          {() => (
            <ChoiceCards
              name="method"
              columns={3}
              value={v.method}
              onChange={(m) => {
                set('method', m)
                set('transactionRef', m === 'mpesa' ? mockMpesaRef() : m === 'bank_transfer' ? `BNK${Math.floor(100000 + Math.random() * 899999)}` : '')
              }}
              options={[
                { value: 'mpesa', label: 'M-Pesa', description: 'Simulated', icon: <Smartphone className="size-4" /> },
                { value: 'cash', label: 'Cash', description: 'Receipt issued', icon: <Banknote className="size-4" /> },
                { value: 'bank_transfer', label: 'Bank transfer', description: 'Simulated', icon: <Landmark className="size-4" /> },
              ]}
            />
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount received" required error={errors.amountKes}>
            {(id, d, inv) => <NumberInput id={id} aria-describedby={d} invalid={inv} value={v.amountKes} onChange={(x) => set('amountKes', x)} suffix="KSh" />}
          </Field>
          <Field label={v.method === 'cash' ? 'Receipt number' : 'Transaction reference'} optional={v.method === 'cash'} error={errors.transactionRef} hint={v.method === 'mpesa' ? 'Mock M-Pesa code — generated for the demo.' : undefined}>
            {(id, d, inv) => (
              <div className="flex gap-2">
                <Input id={id} aria-describedby={d} invalid={inv} className="font-mono uppercase" value={v.transactionRef} onChange={(e) => set('transactionRef', e.target.value)} />
                {v.method === 'mpesa' && <Button icon={RefreshCw} loading={simulating} onClick={simulateMpesa} aria-label="Simulate a new M-Pesa confirmation" />}
              </div>
            )}
          </Field>
        </div>
        <Field label="Status">
          {() => (
            <ChoiceCards
              name="status"
              columns={3}
              value={v.status}
              onChange={(s) => set('status', s)}
              options={[
                { value: 'verified', label: 'Verified', description: 'Money confirmed received' },
                { value: 'pending', label: 'Pending', description: 'Awaiting confirmation' },
                { value: 'failed', label: 'Failed', description: 'Did not go through' },
              ]}
            />
          )}
        </Field>
        <Field label="Notes" optional>{(id) => <Textarea id={id} rows={2} value={v.notes} onChange={(e) => set('notes', e.target.value)} />}</Field>
        <Notice>This is a demonstration. No M-Pesa, bank or payment service is connected; references are generated locally.</Notice>
      </div>
    </Sheet>
  )
}
