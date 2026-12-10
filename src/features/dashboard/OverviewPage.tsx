import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, Banknote, CheckCircle2, Compass, Factory, Leaf, Recycle, Users, Warehouse } from 'lucide-react'
import { PageHeader, Stat } from '@/components/ui/Layout'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button, ButtonLink } from '@/components/ui/Button'
import { useDatabase } from '@/store/hooks'
import { useCurrentUser } from '@/store/appStore'
import { useStartTour } from '@/features/tour/TourPanel'
import { useAlerts } from '@/features/common/useAlerts'
import { ActivityFeed } from '@/features/common/ActivityFeed'
import { ChartCard, GroupedRows, SERIES, StackedTrend, type SeriesDef } from '@/features/common/charts'
import { PeriodControl, usePeriod } from '@/features/common/period'
import { FlowDiagram } from './FlowDiagram'
import { flowReport, peopleSummary, productionSummary, salesVsProduction, wasteSummary, wasteTrend } from '@/services/analytics'
import { itemStockSummary } from '@/services/stock'
import { fmtLongDate, greeting } from '@/utils/dates'
import { fmtKes, fmtNumber, fmtWeight } from '@/utils/format'
import { cn } from '@/utils/cn'

const WASTE_SERIES: SeriesDef[] = [
  { key: 'accepted', label: 'Accepted', color: SERIES[0] },
  { key: 'rejected', label: 'Rejected', color: SERIES[1] },
]
const FLOW_SERIES: SeriesDef[] = [
  { key: 'produced', label: 'Produced', color: SERIES[0] },
  { key: 'sold', label: 'Sold', color: SERIES[1] },
  { key: 'distributed', label: 'Distributed', color: SERIES[2] },
]

const toneDot = { amber: 'bg-amber-500', red: 'bg-danger-600', green: 'bg-brand-600', blue: 'bg-info-600' }

export function OverviewPage() {
  const db = useDatabase()
  const user = useCurrentUser()
  const startTour = useStartTour()
  const { alerts } = useAlerts()
  const periodState = usePeriod('30d')
  const { period } = periodState
  const range = useMemo(() => ({ from: period.from, to: period.to }), [period.from, period.to])

  const data = useMemo(() => {
    const waste = wasteSummary(db, range)
    const prod = productionSummary(db, range)
    const flow = flowReport(db, range)
    const people = peopleSummary(db)
    const stock = itemStockSummary(db)
    const finished = [...stock.values()].filter((s) => s.item.category === 'finished')
    return {
      waste,
      prod,
      flow,
      people,
      finishedKg: finished.filter((s) => s.item.unit === 'kg').reduce((a, s) => a + s.available, 0),
      finishedL: finished.filter((s) => s.item.unit === 'L').reduce((a, s) => a + s.available, 0),
      trend: wasteTrend(db, range, period.granularity),
      products: salesVsProduction(db, range).filter((r) => r.produced || r.sold || r.distributed || r.item.product?.isCoreGriincom),
    }
  }, [db, range, period.granularity])

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={fmtLongDate()}
        title={`${greeting()}, ${user.name.split(' ')[0]}`}
        description="How Griincom’s operations connect — from organic waste received to products in farmers’ hands."
        actions={
          <Button variant="primary" icon={Compass} onClick={startTour}>
            Explore the Griincom ONE workflow
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PeriodControl state={periodState} />
        <p className="text-xs text-muted">Figures for {period.label.toLowerCase()} · stock levels are as of now</p>
      </div>

      <FlowDiagram range={range} />

      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <Stat label="Waste accepted" icon={Recycle} value={fmtWeight(data.waste.acceptedKg)} sub={`${data.waste.receptions} loads · ${fmtNumber(data.waste.contaminationPct, 1)}% rejected`} to="/waste" />
        <Stat label="Raw material available" icon={Leaf} value={fmtWeight(data.waste.rawAvailableKg)} sub={data.waste.awaitingReception ? `${data.waste.awaitingReception} collected load${data.waste.awaitingReception > 1 ? 's' : ''} not yet received` : 'All collected loads received'} tone={data.waste.awaitingReception ? 'amber' : 'green'} to="/waste/raw-stock" />
        <Stat label="Production" icon={Factory} value={`${data.prod.active} in progress`} sub={`${data.prod.awaitingQc} awaiting quality check · ${data.prod.drafts} draft`} tone={data.prod.awaitingQc ? 'amber' : 'green'} to="/production" />
        <Stat label="Finished stock available" icon={Warehouse} value={`${fmtNumber(data.finishedKg, 0)} kg`} sub={`plus ${fmtNumber(data.finishedL, 0)} L of liquid products`} to="/inventory" />
        <Stat label="Sales dispatched" icon={Banknote} value={fmtKes(data.flow.totals.salesValue)} sub={`${fmtKes(data.flow.totals.paymentsVerified)} payments verified (simulated)`} to="/reports/sales" />
        <Stat label="Farmers registered" icon={Users} value={fmtNumber(data.people.farmers, 0)} sub={`${data.people.beneficiaries} beneficiaries · ${data.people.newLast30} new this month`} to="/people" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <ChartCard
            title="Waste received"
            description="Accepted and rejected weight at the facility weighbridge."
            series={WASTE_SERIES}
            chart={<StackedTrend data={data.trend} series={WASTE_SERIES} unit="kg" g={period.granularity} />}
            table={{ columns: ['Period', 'Accepted (kg)', 'Rejected (kg)', 'Loads'], rows: data.trend.filter((t) => t.receptions).map((t) => [String(t.period), t.accepted, t.rejected, t.receptions]) }}
            actions={<ButtonLink to="/reports/waste" size="sm" variant="ghost" iconRight={ArrowRight}>Report</ButtonLink>}
          />
          <ChartCard
            title="Product flow"
            description="Produced, sold and distributed in the period, per product in its own unit."
            series={FLOW_SERIES}
            chart={<GroupedRows series={FLOW_SERIES} rows={data.products.map((r) => ({ key: r.item.id, label: r.item.name, unit: r.item.unit, values: { produced: r.produced, sold: r.sold, distributed: r.distributed } }))} />}
            table={{ columns: ['Product', 'Produced', 'Sold', 'Distributed', 'Closing stock'], rows: data.products.map((r) => [`${r.item.name} (${r.item.unit})`, r.produced, r.sold, r.distributed, r.closing]) }}
            actions={<ButtonLink to="/reports/flow" size="sm" variant="ghost" iconRight={ArrowRight}>Comparison</ButtonLink>}
          />
        </div>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Needs attention" icon={<AlertTriangle className="size-4" />} description={alerts.length ? 'Live from current records.' : undefined} />
            {alerts.length === 0 ? (
              <p className="flex items-center gap-2 px-5 pb-5 text-sm text-muted">
                <CheckCircle2 className="size-4 text-brand-600" aria-hidden /> Nothing waiting. Operations are up to date.
              </p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {alerts.map((a) => (
                  <li key={a.key}>
                    <Link to={a.to} className="flex items-start gap-3 px-4 py-3 hover:bg-sunken/60 sm:px-5">
                      <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', toneDot[a.tone])} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{a.title}</span>
                        <span className="block text-xs leading-5 text-muted">{a.body}</span>
                      </span>
                      <ArrowRight className="mt-1 size-4 shrink-0 text-subtle" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Recent activity" actions={<ButtonLink to="/admin/activity" size="sm" variant="ghost">View all</ButtonLink>} />
            <div className="border-t border-line">
              <ActivityFeed db={db} items={db.activity.slice(0, 8)} />
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
