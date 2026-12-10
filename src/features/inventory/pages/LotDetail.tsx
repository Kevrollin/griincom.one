import { useMemo, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowDown, ArrowRightLeft, Factory, PackageMinus } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { KeyValue, PageHeader, Stat } from '@/components/ui/Layout'
import { Notice } from '@/components/ui/Field'
import { BackLink } from '@/components/layout/ModuleLayout'
import { useDatabase } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { lotView } from '@/services/stock'
import { traceLot } from '@/services/analytics'
import { NotFound } from '@/features/common/NotFound'
import { BatchLink, LotLink, ProductThumb, linkCls, lotOriginLabel } from '@/features/common/entities'
import { LOT_STATUS, OUTPUT_QC } from '@/data/labels'
import { fmtDate, fmtDateTime } from '@/utils/dates'
import { fmtQty, round } from '@/utils/format'
import { MovementsTable } from './MovementsTable'
import { cn } from '@/utils/cn'

export function LotDetail() {
  const { id } = useParams()
  const db = useDatabase()
  const openForm = useUi((s) => s.openForm)
  const v = useMemo(() => {
    try {
      return db.lots.some((l) => l.id === id) ? lotView(db, id!) : null
    } catch {
      return null
    }
  }, [db, id])
  const trace = useMemo(() => (id ? traceLot(db, id) : null), [db, id])
  const movements = useMemo(() => db.movements.filter((m) => m.lotId === id).sort((a, b) => a.at.localeCompare(b.at)), [db.movements, id])
  const balances = useMemo(() => {
    const m = new Map<string, number>()
    let bal = 0
    for (const x of movements) {
      bal = round(bal + x.quantity)
      m.set(x.id, bal)
    }
    return m
  }, [movements])
  if (!v || !trace) return <NotFound what="stock lot" />
  const { lot, item } = v
  const children = db.lots.filter((l) => l.origin.kind === 'transfer' && l.origin.parentLotId === lot.id)
  const parent = lot.origin.kind === 'transfer' ? db.lots.find((l) => l.id === (lot.origin as { parentLotId: string }).parentLotId) : undefined
  const reception = lot.origin.kind === 'reception' ? db.receptions.find((r) => r.id === (lot.origin as { receptionId: string }).receptionId) : undefined
  const inspection = db.inspections.find((i) => i.lotId === lot.id)
  const out = movements.filter((m) => m.type === 'customer_dispatch' || m.type === 'beneficiary_distribution')

  return (
    <div className="space-y-6">
      <PageHeader
        back={<BackLink to={`/inventory/items/${item.id}`}>{item.name}</BackLink>}
        eyebrow="Stock lot"
        title={<span className="flex items-center gap-3"><ProductThumb item={item} /><span className="font-mono">{lot.code}</span></span>}
        description={`${item.name} · ${db.locations.find((l) => l.id === lot.locationId)?.name}`}
        actions={
          <>
            {v.onHand > 0 && <Button variant="ghost" icon={PackageMinus} onClick={() => openForm('writeOff', { lotId: lot.id })}>Write off</Button>}
            {v.available > 0 && <Button icon={ArrowRightLeft} onClick={() => openForm('transfer', { lotId: lot.id })}>Transfer</Button>}
            {v.available > 0 && (item.category === 'raw_waste' || item.category === 'raw_material') && <Button variant="primary" icon={Factory} onClick={() => openForm('batch', { prefillLotId: lot.id })}>Use in production</Button>}
          </>
        }
      />
      {lot.status === 'quarantined' && <Notice tone="warning" title="Quarantined">This lot cannot be sold, distributed or transferred until quality control approves it. {inspection && <Link className="font-medium underline" to={`/production/quality?batch=${inspection.batchId}`}>Go to inspection</Link>}</Notice>}
      {lot.status === 'rejected' && <Notice tone="danger" title="Rejected by quality control">{lot.statusReason ?? 'Held for disposal.'} Request a write-off to remove it from stock.</Notice>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="On hand" value={fmtQty(v.onHand, item.unit)} />
        <Stat label="Reserved" value={fmtQty(v.reserved, item.unit)} tone="neutral" />
        <Stat label="Available" value={fmtQty(v.available, item.unit)} tone={v.available > 0 ? 'green' : 'neutral'} />
        <Stat label="Status" value={<Badge tone={LOT_STATUS[lot.status].tone}>{LOT_STATUS[lot.status].label}</Badge>} sub={`since ${fmtDate(lot.createdAt)}`} tone="neutral" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="min-w-0">
          <CardHeader title="Traceability" description="Follow this lot back to where its material came from, and forward to who received it" />
          <ol className="space-y-2 px-5 pb-5">
            {trace.origin.kind === 'production' && trace.batch ? (
              <>
                <TraceStep label="Waste sources & materials">
                  <ul className="space-y-1">
                    {trace.inputs.map((i) => (
                      <li key={i.input.id} className="text-sm">
                        {i.source ? <Link to={`/waste/sources/${i.source.id}`} className={linkCls}>{i.source.name}</Link> : <span>{i.purchase ? `${i.purchase.supplier} (purchased)` : i.item?.name}</span>}
                        <span className="text-muted"> · {fmtQty(i.input.quantity, i.item?.unit ?? 'kg')} {i.item?.name}</span>
                        {i.reception && <span className="text-xs text-muted"> · received {fmtDate(i.reception.receivedAt)} (<Link to={`/waste/receptions/${i.reception.id}`} className={linkCls}>{i.reception.ref}</Link>)</span>}
                        {i.lot && <span className="text-xs"> · <LotLink db={db} id={i.lot.id} /></span>}
                      </li>
                    ))}
                  </ul>
                </TraceStep>
                <TraceStep label="Production batch">
                  <p className="text-sm"><BatchLink db={db} id={trace.batch.id} /> · {db.processes.find((p) => p.id === trace.batch!.processId)?.name} · started {fmtDate(trace.batch.startedAt)}</p>
                </TraceStep>
                <TraceStep label="Quality decision">
                  <p className="text-sm">
                    {inspection ? <>{inspection.ref} · <Badge tone={OUTPUT_QC[inspection.decision === 'awaiting' ? 'awaiting' : inspection.decision].tone}>{OUTPUT_QC[inspection.decision === 'awaiting' ? 'awaiting' : inspection.decision].label}</Badge>{inspection.decidedAt ? ` · ${fmtDate(inspection.decidedAt)}` : ''}</> : '—'}
                  </p>
                </TraceStep>
              </>
            ) : (
              <TraceStep label="Origin">
                <p className="text-sm">
                  {reception ? <>Received from <Link to={`/waste/sources/${reception.sourceId}`} className={linkCls}>{db.wasteSources.find((s) => s.id === reception.sourceId)?.name}</Link> on {fmtDateTime(reception.receivedAt)} (<Link to={`/waste/receptions/${reception.id}`} className={linkCls}>{reception.ref}</Link>)</> : lotOriginLabel(db, lot.id)}
                </p>
                {parent && <p className="mt-1 text-xs text-muted">Split from <LotLink db={db} id={parent.id} /> by a transfer.</p>}
              </TraceStep>
            )}
            <TraceStep label="This lot" highlight>
              <p className="text-sm"><span className="font-mono">{lot.code}</span> · {fmtQty(v.onHand, item.unit)} on hand{children.length ? ` · ${children.length} part${children.length > 1 ? 's' : ''} moved to other locations` : ''}</p>
              {children.map((c) => <p key={c.id} className="text-xs text-muted">→ <LotLink db={db} id={c.id} /> in {db.locations.find((l) => l.id === c.locationId)?.name}</p>)}
            </TraceStep>
            <TraceStep label="Went to" last>
              {out.length === 0 ? (
                <p className="text-sm text-muted">{movements.some((m) => m.type === 'production_consumption') ? 'Used in production — see the movements below.' : 'Not yet sold or distributed from this lot.'}</p>
              ) : (
                <ul className="space-y-1">
                  {out.map((m) => {
                    const order = m.type === 'customer_dispatch' ? db.orders.find((o) => o.id === m.relatedId) : undefined
                    const dist = m.type === 'beneficiary_distribution' ? db.distributions.find((d) => d.id === m.relatedId) : undefined
                    return (
                      <li key={m.id} className="text-sm">
                        {order ? <Link to={`/inventory/orders/${order.id}`} className={linkCls}>{m.counterparty}</Link> : dist ? <Link to={`/people/${dist.personId}`} className={linkCls}>{m.counterparty?.split(' · ')[0]}</Link> : m.counterparty}
                        <span className="text-muted"> · {fmtQty(-m.quantity, item.unit)} {order ? 'sold' : 'distributed'} · {fmtDate(m.at)}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </TraceStep>
          </ol>
        </Card>
        <Card>
          <CardHeader title="Lot details" />
          <div className="px-5 pb-5">
            <KeyValue
              columns={1}
              items={[
                { label: 'Item', value: <Link to={`/inventory/items/${item.id}`} className={linkCls}>{item.name}</Link> },
                { label: 'Location', value: db.locations.find((l) => l.id === lot.locationId)?.name },
                { label: 'Received / created', value: fmtDateTime(lot.receivedAt) },
                { label: 'Expiry', value: lot.expiryDate ? fmtDate(lot.expiryDate) : '—' },
                { label: 'Origin', value: lotOriginLabel(db, lot.id) },
                { label: 'Status note', value: lot.statusReason || '—' },
              ]}
            />
          </div>
        </Card>
      </div>
      <Card>
        <CardHeader title="Ledger for this lot" description="Balance is the running total after each movement" />
        <MovementsTable db={db} rows={movements} showItem={false} balances={balances} />
      </Card>
    </div>
  )
}

function TraceStep({ label, children, highlight, last }: { label: string; children: ReactNode; highlight?: boolean; last?: boolean }) {
  return (
    <li>
      <div className={cn('rounded-xl border p-3', highlight ? 'border-brand-200 bg-brand-50/60' : 'border-line')}>
        <p className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">{label}</p>
        {children}
      </div>
      {!last && (
        <div className="flex justify-center py-1 text-subtle" aria-hidden>
          <ArrowDown className="size-4" />
        </div>
      )}
    </li>
  )
}
