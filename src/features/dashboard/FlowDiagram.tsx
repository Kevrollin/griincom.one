import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Factory, HandHeart, Recycle, Scale, ShoppingCart, Sprout, Warehouse, type LucideIcon } from 'lucide-react'
import { useDatabase } from '@/store/hooks'
import { flowReport, type DateRange } from '@/services/analytics'
import { fmtWeight, fmtNumber } from '@/utils/format'
import { cn } from '@/utils/cn'
import { nairobiDateKey } from '@/utils/dates'

interface Node {
  icon: LucideIcon
  label: string
  value: string
  sub: string
  to: string
  tone: 'waste' | 'make' | 'serve'
}

function mixed(kg: number, l: number) {
  if (kg && l) return `${fmtWeight(kg)} · ${fmtNumber(l)} L`
  if (l) return `${fmtNumber(l)} L`
  return fmtWeight(kg)
}

/**
 * The circular-economy lifecycle with live figures:
 * waste → reception → raw stock → production → quality → stock → customers & beneficiaries.
 */
export function FlowDiagram({ range, compact }: { range?: DateRange; compact?: boolean }) {
  const db = useDatabase()
  const r = useMemo(() => ({ from: range?.from ?? '2000-01-01', to: range?.to ?? nairobiDateKey(new Date()) }), [range?.from, range?.to])
  const f = useMemo(() => flowReport(db, r), [db, r])
  const served = useMemo(() => {
    const ids = new Set<string>()
    for (const o of db.orders) if (o.customer.kind === 'person' && ['dispatched', 'completed', 'partially_dispatched'].includes(o.status) && o.orderDate >= r.from && o.orderDate <= r.to) ids.add(o.customer.id)
    for (const d of db.distributions) if (d.date >= r.from && d.date <= r.to) ids.add(d.personId)
    return ids.size
  }, [db, r])

  const nodes: Node[] = [
    { icon: Recycle, label: 'Waste weighed', value: fmtWeight(f.waste.netKg), sub: `${f.waste.receptions} loads received`, to: '/waste/receive', tone: 'waste' },
    { icon: Scale, label: 'Accepted as raw material', value: fmtWeight(f.waste.acceptedKg), sub: `${fmtWeight(f.waste.rejectedKg)} rejected`, to: '/waste/raw-stock', tone: 'waste' },
    { icon: Factory, label: 'Used in production', value: fmtWeight(f.waste.consumedKg), sub: `${fmtWeight(f.waste.rawAvailableKg)} still available`, to: '/production/batches', tone: 'make' },
    { icon: Sprout, label: 'Products approved', value: mixed(f.totals.approvedKg, f.totals.approvedL), sub: 'measured output, quality released', to: '/production/quality', tone: 'make' },
    { icon: Warehouse, label: 'Available to sell', value: mixed(f.totals.availableNowKg, f.totals.availableNowL), sub: 'finished stock right now', to: '/inventory/items', tone: 'make' },
    { icon: ShoppingCart, label: 'Sold & dispatched', value: mixed(f.totals.soldKg, f.totals.soldL), sub: `KSh ${fmtNumber(f.totals.salesValue)} value`, to: '/inventory/orders', tone: 'serve' },
    { icon: HandHeart, label: 'Distributed', value: mixed(f.totals.distributedKg, f.totals.distributedL), sub: `${served} farmers & groups served`, to: '/inventory/distributions', tone: 'serve' },
  ]

  const toneCls = {
    waste: 'bg-amber-50 text-amber-700 ring-amber-200',
    make: 'bg-brand-50 text-brand-700 ring-brand-200',
    serve: 'bg-teal-50 text-teal-700 ring-teal-100',
  }

  return (
    <ol className={cn('relative grid gap-2', compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7')}>
      {nodes.map((n, i) => (
        <li key={n.label} className="relative">
          <Link to={n.to} className="group flex h-full items-start gap-3 rounded-xl border border-line bg-surface p-3 transition-colors hover:border-brand-300 hover:bg-brand-50/30 xl:flex-col xl:gap-2">
            <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg ring-1 ring-inset', toneCls[n.tone])}>
              <n.icon className="size-[18px]" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs leading-4 font-medium text-muted">
                <span className="mr-1 text-subtle tabular">{i + 1}.</span>
                {n.label}
              </span>
              <span className="mt-1 block font-display text-lg leading-6 font-semibold text-ink tabular">{n.value}</span>
              <span className="mt-0.5 block text-[11px] leading-4 text-muted">{n.sub}</span>
            </span>
          </Link>
          {i < nodes.length - 1 && !compact && (
            <ArrowRight className="absolute top-1/2 -right-[11px] z-[1] hidden size-3.5 -translate-y-1/2 rounded-full bg-canvas text-stone xl:block" aria-hidden />
          )}
        </li>
      ))}
    </ol>
  )
}
