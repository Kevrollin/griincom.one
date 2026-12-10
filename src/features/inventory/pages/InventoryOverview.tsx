import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Banknote, HandHeart, Leaf, ShieldAlert, Truck } from 'lucide-react'
import { Stat } from '@/components/ui/Layout'
import { Card, CardHeader } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { useDatabase } from '@/store/hooks'
import { allLotViews, itemStockSummary } from '@/services/stock'
import { orderTotal } from '@/services/orders'
import { MiniTable } from '@/features/common/charts'
import { ProductThumb } from '@/features/common/entities'
import { ITEM_CATEGORY_LABELS, MOVEMENT_LABELS } from '@/data/labels'
import { addDaysKey, fmtRelative, nairobiDateKey } from '@/utils/dates'
import { fmtKes, fmtNumber, fmtQty } from '@/utils/format'
import { cn } from '@/utils/cn'

export function InventoryOverview() {
  const db = useDatabase()
  const d = useMemo(() => {
    const views = allLotViews(db)
    const stock = itemStockSummary(db, views)
    const finished = [...stock.values()].filter((s) => s.item.category === 'finished')
    const since = addDaysKey(nairobiDateKey(new Date()), -29)
    const byLocation = db.locations.map((loc) => {
      const vs = views.filter((v) => v.lot.locationId === loc.id && v.onHand > 0)
      return { loc, lots: vs.length, kg: vs.filter((v) => v.item.unit === 'kg').reduce((s, v) => s + v.onHand, 0), l: vs.filter((v) => v.item.unit === 'L').reduce((s, v) => s + v.onHand, 0), pcs: vs.filter((v) => v.item.unit === 'pcs').reduce((s, v) => s + v.onHand, 0) }
    })
    return {
      stock,
      finished,
      byLocation,
      low: [...stock.values()].filter((s) => s.belowMin),
      quarantined: views.filter((v) => v.lot.status === 'quarantined' && v.onHand > 0),
      openOrders: db.orders.filter((o) => ['confirmed', 'reserved', 'partially_dispatched'].includes(o.status)),
      distributed30: db.distributions.filter((x) => x.date >= since).length,
    }
  }, [db])
  const recent = [...db.movements].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8)

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <Stat label="Products ready to sell" icon={Leaf} value={`${fmtNumber(d.finished.filter((s) => s.item.unit === 'kg').reduce((a, s) => a + s.available, 0), 0)} kg`} sub={`and ${fmtNumber(d.finished.filter((s) => s.item.unit === 'L').reduce((a, s) => a + s.available, 0), 0)} L · approved & unreserved`} />
        <Stat label="In quarantine" icon={ShieldAlert} value={d.quarantined.length} sub="lots awaiting quality decision" tone={d.quarantined.length ? 'amber' : 'green'} to="/production/quality" />
        <Stat label="Low stock" icon={AlertTriangle} value={d.low.length} sub={d.low.length ? 'items below minimum' : 'all above minimum'} tone={d.low.length ? 'red' : 'green'} to="/inventory/items?filter=low" />
        <Stat label="Open orders" icon={Truck} value={d.openOrders.length} sub={`${fmtKes(d.openOrders.reduce((s, o) => s + orderTotal(o), 0))} to fulfil · ${d.distributed30} distributions in 30 days`} to="/inventory/orders?status=open" />
      </div>

      <Card>
        <CardHeader title="Finished products" description="Available = approved stock on hand − reserved for orders" actions={<ButtonLink to="/inventory/items" size="sm" variant="ghost">All items</ButtonLink>} />
        <ul className="grid gap-px border-t border-line bg-line sm:grid-cols-2 xl:grid-cols-3">
          {d.finished.map((s) => (
            <li key={s.item.id} className="bg-surface">
              <Link to={`/inventory/items/${s.item.id}`} className="flex items-center gap-3 p-4 hover:bg-sunken/50">
                <ProductThumb item={s.item} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{s.item.name}</p>
                  <p className={cn('font-display text-lg font-semibold tabular', s.belowMin && 'text-danger-700')}>{fmtQty(s.available, s.item.unit)}</p>
                  <p className="text-xs text-muted">
                    {s.reserved > 0 && `${fmtQty(s.reserved, s.item.unit)} reserved · `}
                    {s.quarantined > 0 && `${fmtQty(s.quarantined, s.item.unit)} in QC · `}
                    min {fmtQty(s.item.minStock, s.item.unit)}
                  </p>
                </div>
                {s.belowMin && <Badge tone="red">Low</Badge>}
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Stock by location" description="On hand, including reserved and quarantined lots" />
          <div className="px-5 pb-5">
            <MiniTable columns={['Location', 'Lots', 'Kilograms', 'Litres', 'Pieces']} rows={d.byLocation.map((r) => [r.loc.name + (r.loc.active ? '' : ' (inactive)'), r.lots, Math.round(r.kg), Math.round(r.l), Math.round(r.pcs)])} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Low stock" icon={<AlertTriangle className="size-4" />} />
          {d.low.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-muted">Every item is above its minimum level.</p>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {d.low.map((s) => (
                <li key={s.item.id}>
                  <Link to={`/inventory/items/${s.item.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunken/60 sm:px-5">
                    <ProductThumb item={s.item} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{s.item.name}</span>
                      <span className="block text-xs text-muted">{ITEM_CATEGORY_LABELS[s.item.category]}</span>
                    </span>
                    <span className="text-right text-sm tabular">
                      <span className="block font-medium text-danger-700">{fmtQty(s.available, s.item.unit)}</span>
                      <span className="block text-xs text-muted">min {fmtQty(s.item.minStock, s.item.unit)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="Latest stock movements" actions={<ButtonLink to="/inventory/ledger" size="sm" variant="ghost">Full ledger</ButtonLink>} />
        <ul className="divide-y divide-line border-t border-line">
          {recent.map((m) => {
            const item = db.items.find((i) => i.id === m.itemId)
            return (
              <li key={m.id}>
                <Link to={`/inventory/lots/${m.lotId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunken/60 sm:px-5">
                  <span className={cn('w-20 shrink-0 text-right font-medium tabular', m.quantity > 0 ? 'text-brand-800' : 'text-ink')}>
                    {m.quantity > 0 ? '+' : '−'}
                    {fmtNumber(Math.abs(m.quantity))} {item?.unit}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{item?.name}</span>
                    <span className="block truncate text-xs text-muted">{MOVEMENT_LABELS[m.type].label}{m.counterparty ? ` · ${m.counterparty}` : ''}</span>
                  </span>
                  <span className="hidden text-xs text-muted sm:block">{fmtRelative(m.at)}</span>
                </Link>
              </li>
            )
          })}
        </ul>
        <p className="flex items-center gap-1.5 px-5 py-3 text-xs text-muted">
          <HandHeart className="size-3.5" aria-hidden /> Distributions are stock movements without revenue. <Banknote className="ml-2 size-3.5" aria-hidden /> Sales value uses illustrative demo prices.
        </p>
      </Card>
    </div>
  )
}
