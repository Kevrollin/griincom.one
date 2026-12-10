import { useMemo, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowDown, ArrowRight, Check, CheckCircle2, FlaskConical, PackagePlus, Pencil, Play, Plus, XCircle } from 'lucide-react'
import type { Database, ID, ProductionBatch } from '@/types'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { KeyValue, PageHeader, Stat } from '@/components/ui/Layout'
import { Notice } from '@/components/ui/Field'
import { Timeline } from '@/components/ui/Timeline'
import { BackLink } from '@/components/layout/ModuleLayout'
import { useDatabase, useTx } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { batchMetrics, cancelBatch, startBatch, toggleStage } from '@/services/production'
import { rootOrigin } from '@/services/stock'
import { NotFound } from '@/features/common/NotFound'
import { MiniTable } from '@/features/common/charts'
import { LotLink, ProductThumb, itemName, linkCls, lotOriginLabel, userName } from '@/features/common/entities'
import { BATCH_STATUS, OUTPUT_QC } from '@/data/labels'
import { fmtDate, fmtDateTime } from '@/utils/dates'
import { fmtKes, fmtNumber, fmtQty } from '@/utils/format'
import { cn } from '@/utils/cn'

/** Everything downstream of a batch: product lots (incl. transferred parts) and who received them. */
function forwardTrace(db: Database, b: ProductionBatch) {
  const lotIds = new Set<ID>(b.outputs.map((o) => o.lotId))
  let grew = true
  while (grew) {
    grew = false
    for (const l of db.lots) if (l.origin.kind === 'transfer' && lotIds.has(l.origin.parentLotId) && !lotIds.has(l.id)) {
      lotIds.add(l.id)
      grew = true
    }
  }
  const out = db.movements.filter((m) => lotIds.has(m.lotId) && (m.type === 'customer_dispatch' || m.type === 'beneficiary_distribution'))
  return out.map((m) => {
    if (m.type === 'customer_dispatch') {
      const o = db.orders.find((x) => x.id === m.relatedId)
      return { id: m.id, kind: 'sale' as const, qty: -m.quantity, itemId: m.itemId, at: m.at, label: m.counterparty ?? 'Customer', to: o ? `/inventory/orders/${o.id}` : undefined, ref: o?.ref }
    }
    const d = db.distributions.find((x) => x.id === m.relatedId)
    return { id: m.id, kind: 'distribution' as const, qty: -m.quantity, itemId: m.itemId, at: m.at, label: m.counterparty ?? 'Beneficiary', to: d ? `/people/${d.personId}` : undefined, ref: d?.ref }
  })
}

export function BatchDetail() {
  const { id } = useParams()
  const db = useDatabase()
  const tx = useTx()
  const openForm = useUi((s) => s.openForm)
  const askConfirm = useUi((s) => s.askConfirm)
  const b = db.batches.find((x) => x.id === id)
  const metrics = useMemo(() => (b ? batchMetrics(db, b) : null), [db, b])
  const downstream = useMemo(() => (b ? forwardTrace(db, b) : []), [db, b])
  if (!b || !metrics) return <NotFound what="batch" />
  const process = db.processes.find((p) => p.id === b.processId)
  const product = db.items.find((i) => i.id === b.primaryItemId)
  const inspections = db.inspections.filter((i) => i.batchId === b.id)
  const running = b.status === 'in_progress'
  const canStage = b.status === 'in_progress' || b.status === 'awaiting_qc'

  const upstream = b.inputs
    .filter((i) => !i.returned)
    .map((i) => {
      const o = rootOrigin(db, i.lotId)
      const source = o.kind === 'reception' ? db.wasteSources.find((s) => s.id === o.sourceId) : undefined
      const reception = o.kind === 'reception' ? db.receptions.find((r) => r.id === o.receptionId) : undefined
      return { input: i, source, reception, purchase: o.kind === 'purchase' ? o.supplier : undefined }
    })
  const sources = [...new Map(upstream.filter((u) => u.source).map((u) => [u.source!.id, u.source!])).values()]
  const suppliers = [...new Set(upstream.map((u) => u.purchase).filter(Boolean))] as string[]

  const cancel = () =>
    askConfirm({
      title: `Cancel ${b.ref}?`,
      body: b.status === 'in_progress' ? 'Materials already consumed will be returned to their original lots, and the ledger will show the return.' : 'The draft will be kept as cancelled.',
      confirmLabel: 'Cancel batch',
      tone: 'danger',
      reason: { label: 'Reason', required: true, placeholder: 'e.g. Feedstock too wet; re-plan next week' },
      onConfirm: (reason) => tx((d, ctx) => cancelBatch(d, ctx, b.id, reason), { success: `${b.ref} cancelled` }).ok,
    })

  return (
    <div className="space-y-6">
      <PageHeader
        back={<BackLink to="/production/batches">Batches</BackLink>}
        eyebrow={b.ref}
        title={product?.name ?? 'Production batch'}
        description={`${process?.name ?? ''} · supervised by ${userName(db, b.supervisorId)}`}
        actions={
          <>
            {(b.status === 'draft' || running) && <Button variant="ghost" icon={XCircle} onClick={cancel}>Cancel batch</Button>}
            {b.status === 'draft' && <Button icon={Pencil} onClick={() => openForm('batch', { batchId: b.id })}>Edit draft</Button>}
            {b.status === 'draft' && <Button variant="primary" icon={Play} onClick={() => tx((d, ctx) => startBatch(d, ctx, b.id), { success: `${b.ref} started`, successBody: 'Planned materials have been deducted from raw material stock.' })}>Start production</Button>}
            {running && <Button icon={Plus} onClick={() => openForm('batchInput', { batchId: b.id })}>Add material</Button>}
            {running && <Button variant="primary" icon={PackagePlus} onClick={() => openForm('batchOutput', { batchId: b.id })}>Record output</Button>}
            {b.status === 'awaiting_qc' && <ButtonLink variant="primary" icon={FlaskConical} to={`/production/quality?batch=${b.id}`}>Quality inspection</ButtonLink>}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge map={BATCH_STATUS} value={b.status} />
        {b.startedAt && <span className="text-sm text-muted">Started {fmtDateTime(b.startedAt)}</span>}
        {b.completedAt && <span className="text-sm text-muted">· output recorded {fmtDateTime(b.completedAt)}</span>}
      </div>
      {b.status === 'draft' && <Notice title="Draft — no stock has moved yet">Starting production deducts the planned lots from raw material stock in one step.</Notice>}
      {b.status === 'awaiting_qc' && <Notice tone="warning" title="Outputs are quarantined">The product lots exist but cannot be sold or distributed until quality control approves them.</Notice>}
      {b.status === 'cancelled' && <Notice tone="danger" title="Cancelled">{b.cancelReason}</Notice>}

      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <Stat label="Raw material in" value={fmtQty(metrics.inputKg || b.plannedInputs.reduce((s, i) => s + i.quantity, 0), 'kg')} sub={b.status === 'draft' ? 'planned' : `${upstream.length} lot${upstream.length === 1 ? '' : 's'} consumed`} />
        <Stat label="Output recorded" value={b.outputs.length ? [metrics.outputKg ? fmtQty(metrics.outputKg, 'kg') : '', metrics.outputL ? fmtQty(metrics.outputL, 'L') : ''].filter(Boolean).join(' + ') : '—'} sub={b.plannedOutputQty ? `planned ${fmtNumber(b.plannedOutputQty)} ${product?.unit}` : "no planned target"} />
        <Stat label="Recorded losses" value={fmtQty(b.lossesKg, 'kg')} sub={b.lossNotes || 'moisture, residue, sorting'} tone="neutral" />
        <Stat label="Mass yield" value={metrics.massYieldPct === null ? '—' : `${fmtNumber(metrics.massYieldPct, 1)}%`} sub={metrics.massYieldPct === null ? (metrics.outputL ? 'liquid output — measured in litres' : 'after output is recorded') : 'output kg ÷ input kg'} tone="neutral" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Traceability" description="From waste source to the people who received the product" />
            <div className="grid gap-2 px-5 pb-5 lg:grid-cols-[1fr_auto_1fr_auto_1fr] lg:items-stretch">
              <TraceColumn title="Came from">
                {sources.map((s) => <Link key={s.id} to={`/waste/sources/${s.id}`} className={cn(linkCls, 'block text-sm')}>{s.name}</Link>)}
                {suppliers.map((s) => <span key={s} className="block text-sm text-ink-2">{s} (purchased)</span>)}
                {!sources.length && !suppliers.length && <span className="text-sm text-muted">{b.status === 'draft' ? 'Not started' : '—'}</span>}
              </TraceColumn>
              <TraceArrow />
              <TraceColumn title="This batch" highlight>
                <p className="font-mono text-sm">{b.ref}</p>
                <p className="text-xs text-muted">{upstream.length} input lot{upstream.length === 1 ? '' : 's'} → {b.outputs.length} output lot{b.outputs.length === 1 ? '' : 's'}</p>
                {b.outputs.map((o) => (
                  <p key={o.id} className="text-xs">
                    <LotLink db={db} id={o.lotId} /> <span className="text-muted">· {OUTPUT_QC[o.qcStatus].label}</span>
                  </p>
                ))}
              </TraceColumn>
              <TraceArrow />
              <TraceColumn title="Went to">
                {downstream.length === 0 && <span className="text-sm text-muted">Not yet sold or distributed</span>}
                {downstream.slice(0, 8).map((x) => (
                  <p key={x.id} className="text-sm">
                    {x.to ? <Link to={x.to} className={linkCls}>{x.label.split(' · ')[0]}</Link> : x.label}{' '}
                    <span className="text-xs text-muted">
                      {fmtQty(x.qty, db.items.find((i) => i.id === x.itemId)?.unit ?? '')} · {x.kind === 'sale' ? 'sold' : 'distributed'}
                    </span>
                  </p>
                ))}
                {downstream.length > 8 && <p className="text-xs text-muted">and {downstream.length - 8} more</p>}
              </TraceColumn>
            </div>
          </Card>

          <Card>
            <CardHeader title={b.status === 'draft' ? 'Planned inputs' : 'Inputs consumed'} description="Each lot is deducted from stock and recorded in the ledger" />
            <div className="px-5 pb-5">
              {b.status === 'draft' ? (
                <MiniTable columns={['Lot', 'Material', 'From', 'Planned']} rows={b.plannedInputs.map((p) => {
                  const lot = db.lots.find((l) => l.id === p.lotId)
                  return [<LotLink key={p.lotId} db={db} id={p.lotId} />, itemName(db, lot?.itemId), lotOriginLabel(db, p.lotId), fmtQty(p.quantity, db.items.find((i) => i.id === lot?.itemId)?.unit ?? 'kg')]
                })} />
              ) : (
                <MiniTable columns={['Lot', 'Material', 'From', 'Quantity', 'Added']} rows={b.inputs.map((i) => [
                  <span key={i.id} className={cn(i.returned && 'line-through opacity-60')}><LotLink db={db} id={i.lotId} /></span>,
                  itemName(db, i.itemId),
                  lotOriginLabel(db, i.lotId),
                  `${fmtQty(i.quantity, db.items.find((x) => x.id === i.itemId)?.unit ?? 'kg')}${i.returned ? ' (returned)' : ''}`,
                  fmtDate(i.at),
                ])} />
              )}
              {b.otherMaterials && <p className="mt-3 text-xs text-muted">Other materials: {b.otherMaterials}</p>}
            </div>
          </Card>

          <Card>
            <CardHeader title="Outputs" description="Measured quantities, each in its own quarantined lot until inspected" />
            <div className="px-5 pb-5">
              {b.outputs.length === 0 ? (
                <p className="text-sm text-muted">{running ? 'Record the measured output when production is finished.' : 'No output recorded.'}</p>
              ) : (
                <ul className="divide-y divide-line">
                  {b.outputs.map((o) => {
                    const item = db.items.find((i) => i.id === o.itemId)
                    const insp = inspections.find((i) => i.outputId === o.id)
                    return (
                      <li key={o.id} className="flex flex-wrap items-center gap-3 py-3">
                        <ProductThumb item={item} />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">{item?.name}</p>
                          <p className="text-xs text-muted">
                            <LotLink db={db} id={o.lotId} /> · {o.packaging || 'unpackaged'}{insp ? ` · ${insp.ref}` : ''}
                          </p>
                        </div>
                        <span className="font-medium tabular">{fmtQty(o.quantity, o.unit)}</span>
                        <Badge tone={OUTPUT_QC[o.qcStatus].tone}>{OUTPUT_QC[o.qcStatus].label}</Badge>
                        {insp && (insp.decision === 'awaiting' || insp.decision === 'quarantined') && <Button size="sm" variant="subtle" onClick={() => openForm('inspection', { inspectionId: insp.id })}>Inspect</Button>}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </Card>

          {b.outputs.length > 0 && (
            <Card>
              <CardHeader title="How yield is calculated" />
              <div className="space-y-2 px-5 pb-5 text-sm leading-6">
                {metrics.massYieldPct !== null ? (
                  <p>
                    <strong>Mass yield</strong> = total output (kg) ÷ total input (kg) × 100 = {fmtNumber(metrics.outputKg)} ÷ {fmtNumber(metrics.inputKg)} × 100 = <strong>{fmtNumber(metrics.massYieldPct, 1)}%</strong>
                  </p>
                ) : (
                  <p>Yield is not calculated as a percentage because the output is measured in litres and the input in kilograms. Compare {fmtQty(metrics.outputL, 'L')} produced with {fmtQty(metrics.inputKg, 'kg')} of material used.</p>
                )}
                {metrics.massYieldPct !== null && (
                  <p className="text-muted">
                    Unexplained difference = input − output − recorded losses = {fmtNumber(metrics.inputKg)} − {fmtNumber(metrics.outputKg)} − {fmtNumber(metrics.lossesKg)} = <strong className="text-ink">{fmtQty(metrics.unexplainedKg, 'kg')}</strong>
                    {Math.abs(metrics.unexplainedKg) > 0.5 ? ' (typically moisture lost during processing — record it as a loss if measured)' : ''}
                  </p>
                )}
                <p className="text-xs text-muted">Figures come only from the quantities entered for this batch. No conversion ratios are assumed.</p>
              </div>
            </Card>
          )}
        </div>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Production stages" description={canStage ? 'Tick each stage as it is completed' : undefined} />
            <ol className="space-y-1 px-3 pb-4">
              {b.stages.map((s, i) => (
                <li key={s.name}>
                  <button
                    type="button"
                    disabled={!canStage}
                    onClick={() => tx((d, ctx) => toggleStage(d, ctx, b.id, i))}
                    className={cn('flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-sm', canStage && 'hover:bg-sunken', !canStage && 'cursor-default')}
                    aria-pressed={s.done}
                  >
                    <span className={cn('grid size-6 shrink-0 place-items-center rounded-full border', s.done ? 'border-brand-700 bg-brand-700 text-white' : 'border-line-strong text-transparent')}>
                      <Check className="size-3.5" strokeWidth={3} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block', s.done && 'text-ink-2')}>{s.name}</span>
                      {s.done && s.at && <span className="block text-xs text-muted">{fmtDateTime(s.at)} · {userName(db, s.by)}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </Card>
          <Card>
            <CardHeader title="Batch details" />
            <div className="px-5 pb-5">
              <KeyValue
                columns={1}
                items={[
                  { label: 'Process', value: process?.name },
                  { label: 'Planned start', value: fmtDate(b.startDate) },
                  { label: 'Planned output', value: fmtQty(b.plannedOutputQty, product?.unit ?? 'kg') },
                  { label: 'Estimated cost (illustrative)', value: b.costEstimateKes ? fmtKes(b.costEstimateKes) : '—' },
                  { label: 'Notes', value: b.notes || '—' },
                ]}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title="History" />
            <div className="px-5 pb-5">
              <Timeline
                items={[...b.history].reverse().map((h, i) => ({
                  id: `${h.at}-${i}`,
                  title: BATCH_STATUS[h.status].label,
                  meta: `${fmtDateTime(h.at)} · ${userName(db, h.by)}`,
                  body: h.note,
                  icon: h.status === 'approved' ? <CheckCircle2 className="size-3.5" /> : undefined,
                  tone: h.status === 'approved' ? 'green' : h.status === 'rejected' || h.status === 'cancelled' ? 'red' : h.status === 'awaiting_qc' ? 'amber' : 'neutral',
                }))}
              />
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

function TraceColumn({ title, children, highlight }: { title: string; children: ReactNode; highlight?: boolean }) {
  return (
    <div className={cn('min-w-0 space-y-1 rounded-xl border p-3', highlight ? 'border-brand-200 bg-brand-50/60' : 'border-line')}>
      <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">{title}</p>
      {children}
    </div>
  )
}

function TraceArrow() {
  return (
    <div className="flex items-center justify-center text-subtle" aria-hidden>
      <ArrowDown className="size-4 lg:hidden" />
      <ArrowRight className="hidden size-4 lg:block" />
    </div>
  )
}
