import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Factory, FlaskConical, Gauge, Recycle } from 'lucide-react'
import { Stat, Progress } from '@/components/ui/Layout'
import { Card, CardHeader } from '@/components/ui/Card'
import { StatusBadge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { useDatabase } from '@/store/hooks'
import { ChartCard, GroupedRows, RankBars, SERIES, type SeriesDef } from '@/features/common/charts'
import { PeriodControl, usePeriod } from '@/features/common/period'
import { batchReportRows, consumptionBySource, productionSummary } from '@/services/analytics'
import { ProductThumb, itemName } from '@/features/common/entities'
import { BATCH_STATUS } from '@/data/labels'
import { fmtRelative } from '@/utils/dates'
import { fmtNumber, fmtPercent, fmtWeight } from '@/utils/format'

const QC_SERIES: SeriesDef[] = [
  { key: 'approved', label: 'Approved', color: SERIES[0] },
  { key: 'pending', label: 'Awaiting QC', color: SERIES[1] },
  { key: 'rejected', label: 'Rejected', color: SERIES[2] },
]

export function ProductionOverview() {
  const db = useDatabase()
  const ps = usePeriod('90d')
  const { period } = ps
  const range = useMemo(() => ({ from: period.from, to: period.to }), [period.from, period.to])
  const d = useMemo(() => {
    const summary = productionSummary(db, range)
    const rows = batchReportRows(db, range)
    const yields = rows.map((r) => r.metrics.massYieldPct).filter((x): x is number => x !== null)
    return {
      summary,
      consumption: consumptionBySource(db, range),
      avgYield: yields.length ? yields.reduce((a, b) => a + b, 0) / yields.length : null,
      yieldCount: yields.length,
    }
  }, [db, range])
  const running = db.batches.filter((b) => ['in_progress', 'awaiting_qc', 'draft'].includes(b.status)).sort((a, b) => (a.startedAt ?? a.startDate).localeCompare(b.startedAt ?? b.startDate))
  const outputs = d.summary.outputs.filter((o) => o.recorded > 0)

  return (
    <div className="space-y-6">
      <PeriodControl state={ps} />
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <Stat label="Batches in progress" icon={Factory} value={d.summary.active} sub={`${d.summary.drafts} draft${d.summary.drafts === 1 ? '' : 's'} planned`} to="/production/batches" />
        <Stat label="Awaiting quality check" icon={FlaskConical} value={d.summary.awaitingQc} sub="outputs held in quarantine" tone={d.summary.awaitingQc ? 'amber' : 'green'} to="/production/quality" />
        <Stat label="Raw material consumed" icon={Recycle} value={fmtWeight(d.summary.rawConsumedKg)} sub={`${period.label.toLowerCase()}`} />
        <Stat label="Average mass yield" icon={Gauge} value={d.avgYield === null ? '—' : fmtPercent(d.avgYield)} sub={`output kg ÷ input kg, across ${d.yieldCount} completed batch${d.yieldCount === 1 ? '' : 'es'}`} tone="neutral" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-6">
          <ChartCard
            title="Output by product"
            description="Quantities recorded at batch completion, by quality decision. Each product in its own unit."
            series={QC_SERIES}
            chart={outputs.length ? <GroupedRows series={QC_SERIES} rows={outputs.map((o) => ({ key: o.item.id, label: o.item.name, unit: o.item.unit, values: { approved: o.approved, pending: o.pending, rejected: o.rejected } }))} /> : <p className="py-8 text-center text-sm text-muted">No outputs recorded in this period.</p>}
            table={{ columns: ['Product', 'Recorded', 'Approved', 'Awaiting QC', 'Rejected'], rows: outputs.map((o) => [`${o.item.name} (${o.item.unit})`, o.recorded, o.approved, o.pending, o.rejected]) }}
          />
          <Card>
            <CardHeader title="Raw material consumed by source" description="Traced from each consumed lot back to where the waste came from" />
            <div className="px-4 pb-5 sm:px-5">
              <RankBars unit="kg" rows={d.consumption.slice(0, 8).map((c) => ({ key: c.key, label: c.label, value: c.consumedKg, sub: `${c.batches} batch${c.batches === 1 ? '' : 'es'}${c.kind === 'purchase' ? ' · purchased input' : ''}` }))} />
            </div>
          </Card>
        </div>
        <Card>
          <CardHeader title="On the production floor" actions={<ButtonLink to="/production/batches" size="sm" variant="ghost">All batches</ButtonLink>} />
          {running.length === 0 ? (
            <p className="flex items-center gap-2 px-5 pb-5 text-sm text-muted"><CheckCircle2 className="size-4 text-brand-600" /> No batches running.</p>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {running.map((b) => {
                const done = b.stages.filter((s) => s.done).length
                const item = db.items.find((i) => i.id === b.primaryItemId)
                return (
                  <li key={b.id}>
                    <Link to={`/production/batches/${b.id}`} className="flex gap-3 px-4 py-3 hover:bg-sunken/60 sm:px-5">
                      <ProductThumb item={item} />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[13px]">{b.ref}</span>
                          <StatusBadge map={BATCH_STATUS} value={b.status} />
                        </div>
                        <p className="truncate text-sm">{itemName(db, b.primaryItemId)}</p>
                        {b.status !== 'draft' && <Progress value={done} max={b.stages.length} label={`${b.ref} stages complete`} tone={b.status === 'awaiting_qc' ? 'amber' : 'green'} />}
                        <p className="text-xs text-muted">
                          {b.status === 'draft' ? `Planned · ${fmtNumber(b.plannedInputs.reduce((s, i) => s + i.quantity, 0))} kg of inputs` : `${done}/${b.stages.length} stages · started ${b.startedAt ? fmtRelative(b.startedAt) : '—'}`}
                        </p>
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
