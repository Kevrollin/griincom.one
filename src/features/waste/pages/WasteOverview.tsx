import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { AlarmClock, ArrowRight, CalendarCheck, Percent, Recycle, Scale, Truck } from 'lucide-react'
import { Stat } from '@/components/ui/Layout'
import { Card, CardHeader } from '@/components/ui/Card'
import { StatusBadge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { useDatabase } from '@/store/hooks'
import { ChartCard, MiniTable, RankBars, SERIES, StackedTrend, type SeriesDef } from '@/features/common/charts'
import { PeriodControl, usePeriod } from '@/features/common/period'
import { wasteByLocation, wasteBySource, wasteSummary, wasteTrend } from '@/services/analytics'
import { COLLECTION_STATUS } from '@/data/labels'
import { fmtDate, fmtShortDate, nairobiDateKey } from '@/utils/dates'
import { fmtNumber, fmtPercent, fmtWeight } from '@/utils/format'
import { CollectionAction } from './Collections'

const SERIES_DEF: SeriesDef[] = [
  { key: 'accepted', label: 'Accepted', color: SERIES[0] },
  { key: 'rejected', label: 'Rejected', color: SERIES[1] },
]

export function WasteOverview() {
  const db = useDatabase()
  const ps = usePeriod('30d')
  const { period } = ps
  const range = useMemo(() => ({ from: period.from, to: period.to }), [period.from, period.to])
  const today = nairobiDateKey(new Date())
  const d = useMemo(
    () => ({
      summary: wasteSummary(db, range),
      trend: wasteTrend(db, range, period.granularity),
      bySource: wasteBySource(db, range).filter((r) => r.netKg > 0),
      byLocation: wasteByLocation(db, range).filter((r) => r.netKg > 0),
    }),
    [db, range, period.granularity],
  )
  const active = db.collections
    .filter((c) => ['scheduled', 'assigned', 'in_progress', 'collected'].includes(c.status) && c.plannedDate <= today)
    .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))
  const upcoming = db.collections.filter((c) => ['scheduled', 'assigned'].includes(c.status) && c.plannedDate > today).sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))
  const s = d.summary

  return (
    <div className="space-y-6">
      <PeriodControl state={ps} />
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <Stat label="Accepted at facility" icon={Recycle} value={fmtWeight(s.acceptedKg)} sub={`${s.receptions} loads weighed · ${fmtWeight(s.netKg)} net`} />
        <Stat label="Rejected (contamination)" icon={Percent} value={fmtPercent(s.contaminationPct)} sub={`${fmtWeight(s.rejectedKg)} rejected`} tone={s.contaminationPct > 10 ? 'amber' : 'green'} />
        <Stat label="Awaiting reception" icon={Scale} value={s.awaitingReception} sub={s.awaitingReception ? `about ${fmtWeight(s.awaitingReceptionKg)} on the way` : 'Nothing waiting'} tone={s.awaitingReception ? 'amber' : 'green'} to="/waste/receive" />
        <Stat label="Open collections" icon={Truck} value={s.pending} sub={s.overdue ? `${s.overdue} overdue` : 'None overdue'} tone={s.overdue ? 'red' : 'neutral'} to="/waste/collections" />
        <Stat label="Collected on time" icon={CalendarCheck} value={s.onTimePct === null ? '—' : `${s.onTimePct}%`} sub="Received loads collected on the planned date" />
        <Stat label="Raw material available" icon={AlarmClock} value={fmtWeight(s.rawAvailableKg)} sub={`${fmtWeight(s.consumedKg)} used in production this period`} to="/waste/raw-stock" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-6">
          <ChartCard
            title="Waste received over time"
            description={`${period.label}. Accepted weight becomes raw material stock; rejected weight is recorded with its reason.`}
            series={SERIES_DEF}
            chart={<StackedTrend data={d.trend} series={SERIES_DEF} unit="kg" g={period.granularity} />}
            table={{ columns: ['Period', 'Accepted (kg)', 'Rejected (kg)', 'Loads'], rows: d.trend.filter((t) => t.receptions).map((t) => [fmtDate(String(t.period)), t.accepted, t.rejected, t.receptions]) }}
          />
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Top sources" description="Net weight received" actions={<ButtonLink to="/waste/sources" size="sm" variant="ghost">All sources</ButtonLink>} />
              <div className="px-4 pb-5 sm:px-5">
                <RankBars
                  unit="kg"
                  rows={d.bySource.slice(0, 6).map((r) => ({
                    key: r.source.id,
                    label: (
                      <Link to={`/waste/sources/${r.source.id}`} className="hover:underline">
                        {r.source.name}
                      </Link>
                    ),
                    value: r.netKg,
                    sub: `${r.receptions} loads · ${fmtPercent(r.contaminationPct)} rejected`,
                  }))}
                />
              </div>
            </Card>
            <Card>
              <CardHeader title="By area" description="Where the waste comes from" />
              <div className="px-4 pb-5 sm:px-5">
                <MiniTable columns={['Area', 'Sources', 'Net (kg)', 'Accepted (kg)']} rows={d.byLocation.map((r) => [r.location, r.sources, r.netKg, r.acceptedKg])} />
              </div>
            </Card>
          </div>
        </div>
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Today’s field work" description="Due, in progress or waiting to be weighed" />
            {active.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted">No collections due today.</p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {active.map((c) => {
                  const src = db.wasteSources.find((x) => x.id === c.sourceId)
                  return (
                    <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
                      <Link to={`/waste/collections/${c.id}`} className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium hover:underline">{src?.name}</span>
                        <span className="block text-xs text-muted">
                          {c.ref} · {c.plannedDate < today ? `due ${fmtShortDate(c.plannedDate)}` : 'today'} · {fmtNumber(c.collectedQtyKg ?? c.expectedQtyKg, 0)} kg {c.collectedQtyKg ? 'collected' : 'expected'}
                        </span>
                      </Link>
                      <StatusBadge map={COLLECTION_STATUS} value={c.status} />
                      <CollectionAction collection={c} size="sm" />
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Coming up" actions={<ButtonLink to="/waste/collections" size="sm" variant="ghost" iconRight={ArrowRight}>Schedule</ButtonLink>} />
            {upcoming.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted">Nothing scheduled ahead.</p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {upcoming.slice(0, 6).map((c) => (
                  <li key={c.id}>
                    <Link to={`/waste/collections/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunken/60 sm:px-5">
                      <span className="w-14 shrink-0 text-center">
                        <span className="block text-[11px] font-semibold text-muted uppercase">{new Intl.DateTimeFormat('en-KE', { weekday: 'short' }).format(new Date(`${c.plannedDate}T12:00:00+03:00`))}</span>
                        <span className="block text-sm font-semibold">{fmtShortDate(c.plannedDate)}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{db.wasteSources.find((x) => x.id === c.sourceId)?.name}</span>
                        <span className="block text-xs text-muted">{c.team || 'No team yet'} · ~{fmtNumber(c.expectedQtyKg, 0)} kg</span>
                      </span>
                      <StatusBadge map={COLLECTION_STATUS} value={c.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
