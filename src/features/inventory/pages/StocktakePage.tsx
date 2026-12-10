import { useMemo, useState } from 'react'
import { CheckCircle2, ClipboardCheck, PackageMinus, XCircle } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/Layout'
import { Input, Notice, NumberInput, Select } from '@/components/ui/Field'
import { useDatabase, useTx } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { allLotViews } from '@/services/stock'
import { decideAdjustment, recordStockCount } from '@/services/inventory'
import { PermissionNote } from '@/features/common/PermissionNote'
import { MiniTable } from '@/features/common/charts'
import { LotLink, itemName, userName } from '@/features/common/entities'
import { ADJUSTMENT_STATUS } from '@/data/labels'
import { fmtDate, fmtDateTime } from '@/utils/dates'
import { fmtNumber, fmtQty, round } from '@/utils/format'
import { cn } from '@/utils/cn'

export function StocktakePage() {
  const db = useDatabase()
  const tx = useTx()
  const openForm = useUi((s) => s.openForm)
  const askConfirm = useUi((s) => s.askConfirm)
  const [locationId, setLocationId] = useState(db.locations.find((l) => l.id === 'loc-finished')?.id ?? db.locations[0]?.id ?? '')
  const [counts, setCounts] = useState<Record<string, { qty: number | ''; reason: string }>>({})
  const [error, setError] = useState<string>()
  const views = useMemo(() => allLotViews(db).filter((v) => v.lot.locationId === locationId && v.onHand > 0).sort((a, b) => a.item.name.localeCompare(b.item.name)), [db, locationId])
  const pending = db.adjustments.filter((a) => a.status === 'pending')
  const decided = db.adjustments.filter((a) => a.status !== 'pending').sort((a, b) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? ''))
  const entered = Object.entries(counts).filter(([, c]) => c.qty !== '')

  const submit = () => {
    const r = tx((d, ctx) => recordStockCount(d, ctx, entered.map(([lotId, c]) => ({ lotId, physicalQty: Number(c.qty), reason: c.reason }))), {
      onFieldErrors: (f) => setError(f.counts),
      success: (adj) => (adj.length ? `${adj.length} difference${adj.length > 1 ? 's' : ''} sent for approval` : 'Count matches the records'),
      successBody: (adj) => (adj.length ? 'Stock will change only after a manager approves.' : 'No adjustment needed.'),
    })
    if (r.ok) {
      setCounts({})
      setError(undefined)
    }
  }
  const decide = (id: string, approve: boolean) => {
    const a = db.adjustments.find((x) => x.id === id)!
    askConfirm({
      title: approve ? `Approve ${a.ref}?` : `Reject ${a.ref}?`,
      body: approve ? `A ledger movement of ${a.difference > 0 ? '+' : ''}${fmtNumber(a.difference)} ${db.items.find((i) => i.id === a.itemId)?.unit} will be recorded for ${db.lots.find((l) => l.id === a.lotId)?.code}.` : 'Stock stays as recorded. The count is kept in history.',
      confirmLabel: approve ? 'Approve adjustment' : 'Reject',
      tone: approve ? 'primary' : 'danger',
      reason: { label: approve ? 'Approval note' : 'Why is it rejected?', required: !approve, placeholder: approve ? 'Optional' : 'e.g. Recount requested' },
      onConfirm: (note) => tx((d, ctx) => decideAdjustment(d, ctx, id, approve, note), { success: approve ? 'Adjustment approved — ledger updated' : 'Adjustment rejected' }).ok,
    })
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Waiting for approval" description="Count differences and write-offs change stock only after approval" icon={<ClipboardCheck className="size-4" />} />
        <div className="px-5"><PermissionNote permission="stock.approveAdjustments" /></div>
        {pending.length === 0 ? (
          <EmptyState compact icon={CheckCircle2} title="Nothing to approve" />
        ) : (
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {pending.map((a) => {
              const unit = db.items.find((i) => i.id === a.itemId)?.unit ?? ''
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      {itemName(db, a.itemId)} · <LotLink db={db} id={a.lotId} />
                    </p>
                    <p className="text-xs text-muted">
                      {a.ref} · {a.movementType === 'adjustment' ? 'Count difference' : a.movementType === 'damage' ? 'Damage write-off' : 'Expiry write-off'} · recorded {fmtQty(a.recordedQty, unit)}, counted {fmtQty(a.physicalQty, unit)} · {userName(db, a.countedBy)}, {fmtDateTime(a.countedAt)}
                    </p>
                    <p className="mt-0.5 text-xs">{a.reason}</p>
                  </div>
                  <span className={cn('font-semibold tabular', a.difference < 0 ? 'text-danger-700' : 'text-brand-800')}>
                    {a.difference > 0 ? '+' : ''}
                    {fmtQty(a.difference, unit)}
                  </span>
                  <span className="flex gap-2">
                    <Button size="sm" variant="ghost" icon={XCircle} onClick={() => decide(a.id, false)}>Reject</Button>
                    <Button size="sm" variant="primary" icon={CheckCircle2} onClick={() => decide(a.id, true)}>Approve</Button>
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Count stock"
          description="Enter what is physically on the shelf. Leave blank to skip a lot."
          actions={<Button size="sm" variant="ghost" icon={PackageMinus} onClick={() => openForm('writeOff')}>Request write-off</Button>}
        />
        <div className="space-y-4 px-5 pb-5">
          <PermissionNote permission="stock.count" />
          <div className="max-w-xs">
            <label htmlFor="count-loc" className="mb-1.5 block text-sm font-medium">Location</label>
            <Select id="count-loc" value={locationId} onChange={(e) => { setLocationId(e.target.value); setCounts({}) }}>
              {db.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </Select>
          </div>
          {views.length === 0 ? (
            <p className="text-sm text-muted">No stock recorded in this location.</p>
          ) : (
            <div className="divide-y divide-line rounded-xl border border-line">
              {views.map((v) => {
                const c = counts[v.lot.id] ?? { qty: '', reason: '' }
                const diff = c.qty === '' ? 0 : round(Number(c.qty) - v.onHand)
                const pendingHere = pending.some((a) => a.lotId === v.lot.id)
                return (
                  <div key={v.lot.id} className="grid gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_140px_minmax(0,1fr)] sm:items-center">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{v.item.name}</p>
                      <p className="text-xs text-muted"><span className="font-mono">{v.lot.code}</span> · on record {fmtQty(v.onHand, v.item.unit)}{pendingHere ? ' · adjustment pending' : ''}</p>
                    </div>
                    <NumberInput aria-label={`Physical count for ${v.lot.code}`} value={c.qty} disabled={pendingHere} onChange={(q) => setCounts({ ...counts, [v.lot.id]: { ...c, qty: q } })} suffix={v.item.unit} />
                    <div>
                      {c.qty !== '' && diff !== 0 ? (
                        <Input aria-label={`Reason for difference on ${v.lot.code}`} placeholder={`Why ${diff > 0 ? '+' : ''}${fmtNumber(diff)} ${v.item.unit}?`} value={c.reason} onChange={(e) => setCounts({ ...counts, [v.lot.id]: { ...c, reason: e.target.value } })} />
                      ) : c.qty !== '' ? (
                        <p className="text-xs font-medium text-brand-800">Matches the record</p>
                      ) : null}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          {error && <Notice tone="danger">{error}</Notice>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted">{entered.length} lot{entered.length === 1 ? '' : 's'} counted</p>
            <Button variant="primary" disabled={entered.length === 0} onClick={submit}>Submit count</Button>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Adjustment history" />
        <div className="px-5 pb-5">
          {decided.length ? (
            <MiniTable
              columns={['Decided', 'Reference', 'Lot', 'Difference', 'Status', 'Decided by']}
              rows={decided.map((a) => [fmtDate(a.decidedAt), a.ref, <LotLink key={a.id} db={db} id={a.lotId} />, `${a.difference > 0 ? '+' : ''}${fmtQty(a.difference, db.items.find((i) => i.id === a.itemId)?.unit ?? '')}`, <StatusBadge key={`s${a.id}`} map={ADJUSTMENT_STATUS} value={a.status} />, userName(db, a.decidedBy)])}
            />
          ) : (
            <p className="text-sm text-muted">No decisions yet.</p>
          )}
        </div>
      </Card>
    </div>
  )
}
