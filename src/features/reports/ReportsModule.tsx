import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { ArrowRight, Download, Factory, GitCompareArrows, HandHeart, Printer, Recycle, Scale, ShoppingBag } from 'lucide-react'
import type { Item } from '@/types'
import { NavTabs, PageHeader, Stat } from '@/components/ui/Layout'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { FilterSelect } from '@/components/ui/SearchInput'
import { Notice } from '@/components/ui/Field'
import { DemoLabel } from '@/components/layout/AppShell'
import { useDatabase } from '@/store/hooks'
import { ChartCard, GroupedRows, MiniTable, RankBars, SERIES, StackedTrend, type SeriesDef } from '@/features/common/charts'
import { PeriodControl, usePeriod, type Period } from '@/features/common/period'
import {
  batchReportRows,
  beneficiarySupport,
  consumptionBySource,
  customerPurchases,
  flowReport,
  productionSummary,
  salesVsProduction,
  stockReconciliation,
  wasteByLocation,
  wasteBySource,
  wasteSummary,
  wasteTrend,
} from '@/services/analytics'
import { itemName, userName } from '@/features/common/entities'
import { BATCH_STATUS, ITEM_CATEGORY_LABELS, PAYMENT_METHOD_LABELS } from '@/data/labels'
import { fmtDate, fmtDateTime, inRange, nairobiDateKey } from '@/utils/dates'
import { fmtKes, fmtNumber, fmtPercent, fmtQty, round } from '@/utils/format'
import { downloadCsv } from '@/utils/csv'
import { cn } from '@/utils/cn'

type Tab = 'flow' | 'waste' | 'production' | 'sales' | 'beneficiaries' | 'stock'
const TABS: { key: Tab; label: string; icon: typeof Recycle }[] = [
  { key: 'flow', label: 'Cross-module comparison', icon: GitCompareArrows },
  { key: 'waste', label: 'Waste', icon: Recycle },
  { key: 'production', label: 'Production', icon: Factory },
  { key: 'sales', label: 'Sales & customers', icon: ShoppingBag },
  { key: 'beneficiaries', label: 'Beneficiary support', icon: HandHeart },
  { key: 'stock', label: 'Stock reconciliation', icon: Scale },
]

export function ReportsModule() {
  return (
    <Routes>
      <Route index element={<Navigate to="flow" replace />} />
      <Route path=":tab" element={<ReportsPage />} />
    </Routes>
  )
}

interface ReportProps {
  period: Period
  itemId: string
  setExport: (fn: (() => void) | null) => void
}

function ReportsPage() {
  const { tab = 'flow' } = useParams()
  const db = useDatabase()
  const ps = usePeriod('90d')
  const [itemId, setItemId] = useState('')
  const [exporter, setExporter] = useState<{ fn: (() => void) | null }>({ fn: null })
  const setExport = useCallback((fn: (() => void) | null) => setExporter({ fn }), [])
  const current = TABS.find((t) => t.key === tab) ?? TABS[0]
  const props: ReportProps = { period: ps.period, itemId, setExport }
  const products = db.items.filter((i) => i.category === 'finished')

  return (
    <>
      {/* On paper the branded print header below replaces the page title. */}
      <div className="no-print">
        <PageHeader
          title="Reports"
          description="Management reports calculated live from the same records every module uses. Nothing is typed in twice."
          actions={
            <>
              <Button icon={Printer} onClick={() => window.print()}>Print</Button>
              <Button variant="primary" icon={Download} disabled={!exporter.fn} onClick={() => exporter.fn?.()}>Export CSV</Button>
            </>
          }
        />
      </div>
      <NavTabs items={TABS.map((t) => ({ to: `/reports/${t.key}`, label: t.label, icon: t.icon }))} />
      <div className="mb-5 hidden print:block">
        <img src="assets/griincom/logo-1.png" alt="Griincom" className="h-8" />
        <p className="mt-2 text-lg font-semibold">{current.label} report</p>
        <p className="text-sm">{ps.period.label} ({fmtDate(ps.period.from)} – {fmtDate(ps.period.to)}){itemId ? ` · ${itemName(db, itemId)}` : ''} · printed {fmtDateTime(new Date().toISOString())}</p>
        <DemoLabel />
      </div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center no-print">
        <PeriodControl state={ps} allowCustom />
        {(tab === 'flow' || tab === 'production') && (
          <FilterSelect label="Product" value={itemId} onChange={setItemId} options={[{ value: '', label: 'All products' }, ...products.map((p) => ({ value: p.id, label: p.name }))]} />
        )}
        <p className="text-xs text-muted sm:ml-auto">
          {fmtDate(ps.period.from)} – {fmtDate(ps.period.to)} · Nairobi time
        </p>
      </div>
      {tab === 'flow' && <FlowReport {...props} />}
      {tab === 'waste' && <WasteReport {...props} />}
      {tab === 'production' && <ProductionReport {...props} />}
      {tab === 'sales' && <SalesReport {...props} />}
      {tab === 'beneficiaries' && <BeneficiaryReport {...props} />}
      {tab === 'stock' && <StockReport {...props} />}
      {!TABS.some((t) => t.key === tab) && <Navigate to="/reports/flow" replace />}
      <p className="mt-6 text-xs text-muted">All figures are demonstration data. Sales values use illustrative demo prices; payments are simulated.</p>
    </>
  )
}

/** Registers this report's CSV export with the page header button. */
function useExport(setExport: ReportProps['setExport'], fn: () => void, deps: unknown[]) {
  useEffect(() => {
    setExport(fn)
    // Re-register only when the report's data changes; deps are supplied by the caller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setExport, ...deps])
}

function FlowStep({ label, value, sub, last, tone = 'default' }: { label: string; value: ReactNode; sub?: ReactNode; last?: boolean; tone?: 'default' | 'money' }) {
  return (
    <li className="flex min-w-0 items-stretch gap-2">
      <div className={cn('min-w-0 flex-1 rounded-xl border p-3', tone === 'money' ? 'border-amber-200 bg-amber-50/50' : 'border-line bg-surface')}>
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className="mt-0.5 font-display text-lg font-semibold tabular">{value}</p>
        {sub && <p className="text-xs text-muted">{sub}</p>}
      </div>
      {!last && <ArrowRight className="hidden size-4 shrink-0 self-center text-subtle 2xl:block" aria-hidden />}
    </li>
  )
}

const FLOW_SERIES: SeriesDef[] = [
  { key: 'produced', label: 'Produced', color: SERIES[0] },
  { key: 'sold', label: 'Sold', color: SERIES[1] },
  { key: 'distributed', label: 'Distributed', color: SERIES[2] },
]

function both(kg: number, l: number) {
  const parts = [kg || !l ? `${fmtNumber(kg, 0)} kg` : '', l ? `${fmtNumber(l, 0)} L` : ''].filter(Boolean)
  return parts.join(' + ')
}

function FlowReport({ period, itemId, setExport }: ReportProps) {
  const db = useDatabase()
  const range = useMemo(() => ({ from: period.from, to: period.to }), [period.from, period.to])
  const f = useMemo(() => flowReport(db, range, itemId || undefined), [db, range, itemId])
  const svp = useMemo(() => salesVsProduction(db, range).filter((r) => !itemId || r.item.id === itemId), [db, range, itemId])
  const t = f.totals
  useExport(setExport, () =>
    downloadCsv('griincom-flow-comparison', f.finished, [
      { header: 'Product', value: (r) => r.item.name },
      { header: 'Unit', value: (r) => r.item.unit },
      { header: 'Opening stock', value: (r) => r.opening },
      { header: 'Produced', value: (r) => r.receivedOrProduced },
      { header: 'Sold (dispatched)', value: (r) => r.sold },
      { header: 'Distributed', value: (r) => r.distributed },
      { header: 'Written off', value: (r) => r.writeOffs },
      { header: 'Adjustments', value: (r) => r.adjustments },
      { header: 'Closing stock', value: (r) => r.closing },
      { header: 'Check (should be 0)', value: (r) => r.check },
      { header: 'Period from', value: () => period.from },
      { header: 'Period to', value: () => period.to },
    ]), [f, period.from, period.to])

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="From waste to farmers" description={`${period.label}${itemId ? ` · ${itemName(db, itemId)}` : ' · all products'}. Each figure is a sum of recorded transactions.`} />
        <ol className="grid gap-2 px-4 pb-5 sm:grid-cols-2 sm:px-5 lg:grid-cols-4 2xl:grid-cols-8">
          <FlowStep label="Waste accepted" value={`${fmtNumber(f.waste.acceptedKg, 0)} kg`} sub={`${fmtNumber(f.waste.rejectedKg, 0)} kg rejected`} />
          <FlowStep label="Used in production" value={`${fmtNumber(f.waste.consumedKg, 0)} kg`} sub="organic waste consumed" />
          <FlowStep label="Products made" value={both(t.producedKg, t.producedL)} sub="output recorded" />
          <FlowStep label="Approved by QC" value={both(t.approvedKg, t.approvedL)} sub="released to stock" />
          <FlowStep label="Sold & dispatched" value={both(t.soldKg, t.soldL)} sub="to customers" />
          <FlowStep label="Distributed" value={both(t.distributedKg, t.distributedL)} sub="to beneficiaries, no revenue" />
          <FlowStep label="Closing stock" value={both(t.closingKg, t.closingL)} sub={`${both(t.availableNowKg, t.availableNowL)} available now`} />
          <FlowStep label="Sales value" value={fmtKes(t.salesValue)} sub={`${fmtKes(t.paymentsVerified)} verified`} tone="money" last />
        </ol>
        <p className="px-5 pb-5 text-xs leading-5 text-muted">
          Waste is measured in kilograms; liquid products in litres. The report never converts one into the other or applies assumed ratios — compare the recorded quantities side by side.
        </p>
      </Card>
      <ChartCard
        title="Sales compared with production"
        description="Per product, in its own unit"
        series={FLOW_SERIES}
        chart={<GroupedRows series={FLOW_SERIES} rows={svp.map((r) => ({ key: r.item.id, label: r.item.name, unit: r.item.unit, values: { produced: r.produced, sold: r.sold, distributed: r.distributed } }))} />}
        table={{ columns: ['Product', 'Produced', 'Sold', 'Distributed', 'Sales value (KSh)', 'Closing'], rows: svp.map((r) => [`${r.item.name} (${r.item.unit})`, r.produced, r.sold, r.distributed, r.salesValue, r.closing]) }}
      />
      <Card>
        <CardHeader title="Finished product reconciliation" description="Opening + produced + adjustments − sold − distributed − written off = closing. The check column should be zero." />
        <div className="px-5 pb-5">
          <MiniTable
            columns={['Product', 'Opening', 'Produced', 'Sold', 'Distributed', 'Write-offs', 'Adjust.', 'Closing', 'Check']}
            rows={f.finished.map((r) => [`${r.item.name} (${r.item.unit})`, r.opening, r.receivedOrProduced, r.sold, r.distributed, r.writeOffs, r.adjustments, r.closing, r.check === 0 ? '✓ 0' : String(r.check)])}
          />
        </div>
      </Card>
    </div>
  )
}

const WASTE_SERIES: SeriesDef[] = [
  { key: 'accepted', label: 'Accepted', color: SERIES[0] },
  { key: 'rejected', label: 'Rejected', color: SERIES[1] },
]

function WasteReport({ period, setExport }: ReportProps) {
  const db = useDatabase()
  const range = useMemo(() => ({ from: period.from, to: period.to }), [period.from, period.to])
  const d = useMemo(() => ({ s: wasteSummary(db, range), trend: wasteTrend(db, range, period.granularity), bySource: wasteBySource(db, range), byLoc: wasteByLocation(db, range), use: consumptionBySource(db, range) }), [db, range, period.granularity])
  useExport(setExport, () =>
    downloadCsv('griincom-waste-by-source', d.bySource, [
      { header: 'Source', value: (r) => r.source.name },
      { header: 'Reference', value: (r) => r.source.ref },
      { header: 'Location', value: (r) => r.source.location },
      { header: 'Collections', value: (r) => r.collections },
      { header: 'Loads received', value: (r) => r.receptions },
      { header: 'Net kg', value: (r) => r.netKg },
      { header: 'Accepted kg', value: (r) => r.acceptedKg },
      { header: 'Rejected kg', value: (r) => r.rejectedKg },
      { header: 'Contamination %', value: (r) => r.contaminationPct },
      { header: 'Period from', value: () => period.from },
      { header: 'Period to', value: () => period.to },
    ]), [d, period.from, period.to])
  const s = d.s
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Net weighed" value={`${fmtNumber(s.netKg, 0)} kg`} sub={`${s.receptions} loads`} />
        <Stat label="Accepted" value={`${fmtNumber(s.acceptedKg, 0)} kg`} />
        <Stat label="Rejected" value={fmtPercent(s.contaminationPct)} sub={`${fmtNumber(s.rejectedKg, 0)} kg`} tone="amber" />
        <Stat label="Collections completed" value={s.completionPct === null ? '—' : `${s.completionPct}%`} sub="received vs cancelled" tone="neutral" />
        <Stat label="On time" value={s.onTimePct === null ? '—' : `${s.onTimePct}%`} sub="collected on planned date" tone="neutral" />
      </div>
      <ChartCard title="Received over time" series={WASTE_SERIES} chart={<StackedTrend data={d.trend} series={WASTE_SERIES} unit="kg" g={period.granularity} />} table={{ columns: ['Period', 'Accepted (kg)', 'Rejected (kg)', 'Loads'], rows: d.trend.filter((x) => x.receptions).map((x) => [fmtDate(String(x.period)), x.accepted, x.rejected, x.receptions]) }} />
      <Card>
        <CardHeader title="By source" />
        <div className="px-5 pb-5">
          <MiniTable columns={['Source', 'Collections', 'Loads', 'Net (kg)', 'Accepted (kg)', 'Rejected (kg)', 'Rejected %']} rows={d.bySource.filter((r) => r.netKg || r.collections).map((r) => [r.source.name, r.collections, r.receptions, r.netKg, r.acceptedKg, r.rejectedKg, fmtPercent(r.contaminationPct)])} />
        </div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="By area" />
          <div className="px-5 pb-5">
            <MiniTable columns={['Area', 'Sources', 'Net (kg)', 'Accepted (kg)', 'Rejected (kg)']} rows={d.byLoc.filter((r) => r.netKg).map((r) => [r.location, r.sources, r.netKg, r.acceptedKg, r.rejectedKg])} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Raw material consumed by source" description="Production inputs traced back to origin" />
          <div className="px-4 pb-5 sm:px-5">
            <RankBars unit="kg" rows={d.use.map((u) => ({ key: u.key, label: u.label, value: u.consumedKg, sub: `${u.batches} batch${u.batches === 1 ? '' : 'es'}` }))} />
          </div>
        </Card>
      </div>
    </div>
  )
}

function ProductionReport({ period, itemId, setExport }: ReportProps) {
  const db = useDatabase()
  const range = useMemo(() => ({ from: period.from, to: period.to }), [period.from, period.to])
  const rows = useMemo(() => batchReportRows(db, range, itemId || undefined), [db, range, itemId])
  const summary = useMemo(() => productionSummary(db, range), [db, range])
  useExport(setExport, () =>
    downloadCsv('griincom-production-batches', rows, [
      { header: 'Batch', value: (r) => r.batch.ref },
      { header: 'Product', value: (r) => itemName(db, r.batch.primaryItemId) },
      { header: 'Status', value: (r) => BATCH_STATUS[r.batch.status].label },
      { header: 'Started', value: (r) => r.batch.startedAt ?? '' },
      { header: 'Duration (days)', value: (r) => r.metrics.durationDays ?? '' },
      { header: 'Input kg', value: (r) => r.metrics.inputKg },
      { header: 'Output kg', value: (r) => r.metrics.outputKg },
      { header: 'Output L', value: (r) => r.metrics.outputL },
      { header: 'Approved kg', value: (r) => r.metrics.approvedKg },
      { header: 'Approved L', value: (r) => r.metrics.approvedL },
      { header: 'Recorded losses kg', value: (r) => r.metrics.lossesKg },
      { header: 'Mass yield % (output kg / input kg x 100)', value: (r) => r.metrics.massYieldPct ?? '' },
      { header: 'Supervisor', value: (r) => userName(db, r.batch.supervisorId) },
    ]), [rows])
  const outputs = summary.outputs.filter((o) => o.recorded && (!itemId || o.item.id === itemId))
  return (
    <div className="space-y-6">
      <Notice title="How yield is calculated">Mass yield = total output (kg) ÷ total input (kg) × 100, using only the quantities recorded on each batch. Liquid outputs (litres) are reported separately and never converted.</Notice>
      <Card>
        <CardHeader title="Batches started in the period" />
        <div className="px-5 pb-5">
          <MiniTable
            columns={['Batch', 'Product', 'Status', 'Days', 'Input (kg)', 'Output', 'Losses (kg)', 'Yield']}
            rows={rows.map((r) => [r.batch.ref, itemName(db, r.batch.primaryItemId), BATCH_STATUS[r.batch.status].label, r.metrics.durationDays ?? '—', r.metrics.inputKg, both(r.metrics.outputKg, r.metrics.outputL), r.metrics.lossesKg, r.metrics.massYieldPct === null ? '—' : fmtPercent(r.metrics.massYieldPct)])}
          />
        </div>
      </Card>
      <Card>
        <CardHeader title="Output by product (completed in period)" />
        <div className="px-5 pb-5">
          <MiniTable columns={['Product', 'Recorded', 'Approved', 'Awaiting QC', 'Rejected', 'Approval rate']} rows={outputs.map((o) => [`${o.item.name} (${o.item.unit})`, o.recorded, o.approved, o.pending, o.rejected, o.recorded ? fmtPercent((o.approved / o.recorded) * 100) : '—'])} />
        </div>
      </Card>
    </div>
  )
}

function SalesReport({ period, setExport }: ReportProps) {
  const db = useDatabase()
  const range = useMemo(() => ({ from: period.from, to: period.to }), [period.from, period.to])
  const buyers = useMemo(() => customerPurchases(db, range), [db, range])
  const svp = useMemo(() => salesVsProduction(db, range), [db, range])
  const payments = db.payments.filter((p) => inRange(nairobiDateKey(p.at), period.from, period.to))
  useExport(setExport, () =>
    downloadCsv('griincom-customer-purchases', buyers, [
      { header: 'Customer', value: (b) => b.name },
      { header: 'Type', value: (b) => (b.kind === 'organisation' ? 'Organisation' : b.isFarmer ? 'Farmer' : 'Individual') },
      { header: 'Orders', value: (b) => b.orders },
      { header: 'Order value KSh', value: (b) => b.value },
      { header: 'Paid KSh', value: (b) => b.paid },
      { header: 'Last order', value: (b) => b.lastOrder },
    ]), [buyers])
  const farmerValue = buyers.filter((b) => b.isFarmer).reduce((s, b) => s + b.value, 0)
  const total = buyers.reduce((s, b) => s + b.value, 0)
  const byMethod = (['mpesa', 'cash', 'bank_transfer'] as const).map((m) => ({ m, verified: payments.filter((p) => p.method === m && p.status === 'verified').reduce((s, p) => s + p.amountKes, 0), pending: payments.filter((p) => p.method === m && p.status === 'pending').reduce((s, p) => s + p.amountKes, 0), count: payments.filter((p) => p.method === m).length }))
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Orders placed (value)" value={fmtKes(total)} sub={`${buyers.reduce((s, b) => s + b.orders, 0)} orders · demo prices`} />
        <Stat label="From farmers" value={total ? fmtPercent((farmerValue / total) * 100, 0) : '—'} sub={fmtKes(farmerValue)} />
        <Stat label="Dispatched value" value={fmtKes(svp.reduce((s, r) => s + r.salesValue, 0))} sub="products that left the store" tone="neutral" />
        <Stat label="Payments verified" value={fmtKes(byMethod.reduce((s, x) => s + x.verified, 0))} sub={`${fmtKes(byMethod.reduce((s, x) => s + x.pending, 0))} pending`} tone="neutral" />
      </div>
      <Card>
        <CardHeader title="Customer purchases" description="Farmers and organisations, from the shared directory" />
        <div className="px-5 pb-5">
          <MiniTable columns={['Customer', 'Type', 'Orders', 'Value (KSh)', 'Paid (KSh)', 'Last order']} rows={buyers.map((b) => [b.name, b.kind === 'organisation' ? 'Organisation' : b.isFarmer ? 'Farmer' : 'Individual', b.orders, b.value, b.paid, fmtDate(b.lastOrder)])} />
        </div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Sales by product" />
          <div className="px-5 pb-5">
            <MiniTable columns={['Product', 'Sold', 'Value (KSh)']} rows={svp.filter((r) => r.sold).map((r) => [r.item.name, fmtQty(r.sold, r.item.unit), r.salesValue])} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Payments by method" description="Simulated payments" />
          <div className="px-5 pb-5">
            <MiniTable columns={['Method', 'Records', 'Verified (KSh)', 'Pending (KSh)']} rows={byMethod.map((x) => [PAYMENT_METHOD_LABELS[x.m], x.count, round(x.verified), round(x.pending)])} />
          </div>
        </Card>
      </div>
    </div>
  )
}

function BeneficiaryReport({ period, setExport }: ReportProps) {
  const db = useDatabase()
  const range = useMemo(() => ({ from: period.from, to: period.to }), [period.from, period.to])
  const support = useMemo(() => beneficiarySupport(db, range), [db, range])
  const ds = useMemo(() => db.distributions.filter((d) => inRange(d.date, period.from, period.to)).sort((a, b) => b.date.localeCompare(a.date)), [db.distributions, period.from, period.to])
  useExport(setExport, () =>
    downloadCsv('griincom-beneficiary-distributions', ds, [
      { header: 'Reference', value: (d) => d.ref },
      { header: 'Date', value: (d) => d.date },
      { header: 'Beneficiary', value: (d) => db.people.find((p) => p.id === d.personId)?.fullName },
      { header: 'Programme', value: (d) => db.programmes.find((p) => p.id === d.programmeId)?.name },
      { header: 'Products', value: (d) => d.lines.map((l) => `${l.quantity} ${db.items.find((i) => i.id === l.itemId)?.unit} ${itemName(db, l.itemId)}`).join('; ') },
      { header: 'Received by', value: (d) => d.acknowledgement.receivedBy },
    ]), [ds])
  return (
    <div className="space-y-6">
      <Notice>Distributions reduce stock but are not sales. They appear here and in the stock ledger only.</Notice>
      <Card>
        <CardHeader title="By programme" />
        <div className="px-5 pb-5">
          <MiniTable columns={['Programme', 'Enrolled', 'Reached', 'Distributions', 'Products given']} rows={support.map((p) => [p.programme.name, p.enrolled, p.beneficiaries, p.distributions, p.items.map((i) => `${fmtQty(i.qty, i.item.unit)} ${i.item.name}`).join(', ') || '—'])} />
        </div>
      </Card>
      <Card>
        <CardHeader title="Distributions in the period" />
        <div className="px-5 pb-5">
          <MiniTable columns={['Date', 'Reference', 'Beneficiary', 'Programme', 'Products']} rows={ds.map((d) => [fmtDate(d.date), d.ref, db.people.find((p) => p.id === d.personId)?.fullName ?? '—', db.programmes.find((p) => p.id === d.programmeId)?.name ?? '—', d.lines.map((l) => `${fmtQty(l.quantity, db.items.find((i) => i.id === l.itemId)?.unit ?? '')} ${itemName(db, l.itemId)}`).join(', ')])} />
        </div>
      </Card>
    </div>
  )
}

function StockReport({ period, setExport }: ReportProps) {
  const db = useDatabase()
  const [category, setCategory] = useState<Item['category'] | ''>('')
  const range = useMemo(() => ({ from: period.from, to: period.to }), [period.from, period.to])
  const rows = useMemo(() => stockReconciliation(db, range, (i) => !category || i.category === category), [db, range, category])
  const visible = useMemo(() => rows.filter((r) => r.opening || r.closing || r.receivedOrProduced || r.consumed || r.sold || r.distributed), [rows])
  const issues = rows.filter((r) => r.check !== 0)
  useExport(setExport, () =>
    downloadCsv('griincom-stock-reconciliation', visible, [
      { header: 'Item', value: (r) => r.item.name },
      { header: 'Category', value: (r) => ITEM_CATEGORY_LABELS[r.item.category] },
      { header: 'Unit', value: (r) => r.item.unit },
      { header: 'Opening', value: (r) => r.opening },
      { header: 'Received / produced', value: (r) => r.receivedOrProduced },
      { header: 'Consumed in production', value: (r) => r.consumed },
      { header: 'Sold', value: (r) => r.sold },
      { header: 'Distributed', value: (r) => r.distributed },
      { header: 'Write-offs', value: (r) => r.writeOffs },
      { header: 'Adjustments', value: (r) => r.adjustments },
      { header: 'Returns', value: (r) => r.returns },
      { header: 'Closing', value: (r) => r.closing },
      { header: 'Check', value: (r) => r.check },
    ]), [visible])
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 no-print">
        <FilterSelect label="Category" value={category} onChange={(v) => setCategory(v as Item['category'] | '')} options={[{ value: '', label: 'All categories' }, ...Object.entries(ITEM_CATEGORY_LABELS).map(([value, label]) => ({ value, label }))]} />
        {issues.length === 0 ? <Badge tone="green">All items reconcile</Badge> : <Badge tone="red">{issues.length} items do not reconcile</Badge>}
      </div>
      <Card>
        <CardHeader title="Stock reconciliation" description="Every figure is a sum of ledger movements. Opening + in − out = closing for each item." />
        <div className="px-5 pb-5">
          <MiniTable
            columns={['Item', 'Opening', 'In', 'Consumed', 'Sold', 'Distributed', 'Write-offs', 'Adjust.', 'Closing', 'Check']}
            rows={visible.map((r) => [`${r.item.name} (${r.item.unit})`, r.opening, r.receivedOrProduced + r.returns, r.consumed, r.sold, r.distributed, r.writeOffs, r.adjustments, r.closing, r.check === 0 ? '✓ 0' : String(r.check)])}
          />
        </div>
      </Card>
    </div>
  )
}
