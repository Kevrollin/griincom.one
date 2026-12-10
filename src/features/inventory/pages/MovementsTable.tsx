import { Link } from 'react-router-dom'
import { BookOpen } from 'lucide-react'
import type { Database, StockMovement } from '@/types'
import { Badge } from '@/components/ui/Badge'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/Layout'
import { linkCls, userName } from '@/features/common/entities'
import { MOVEMENT_LABELS } from '@/data/labels'
import { fmtDateTime } from '@/utils/dates'
import { fmtNumber } from '@/utils/format'
import { cn } from '@/utils/cn'

/** Where the business record behind a movement lives. */
export function relatedRecord(db: Database, m: StockMovement): { label: string; to?: string } {
  switch (m.relatedType) {
    case 'reception': {
      const r = db.receptions.find((x) => x.id === m.relatedId)
      return { label: r?.ref ?? 'Reception', to: r ? `/waste/receptions/${r.id}` : undefined }
    }
    case 'batch': {
      const b = db.batches.find((x) => x.id === m.relatedId)
      return { label: b?.ref ?? 'Batch', to: b ? `/production/batches/${b.id}` : undefined }
    }
    case 'order': {
      const o = db.orders.find((x) => x.id === m.relatedId)
      return { label: o?.ref ?? 'Order', to: o ? `/inventory/orders/${o.id}` : undefined }
    }
    case 'distribution': {
      const d = db.distributions.find((x) => x.id === m.relatedId)
      return { label: d?.ref ?? 'Distribution', to: d ? `/people/${d.personId}` : undefined }
    }
    case 'adjustment':
    case 'writeoff': {
      const a = db.adjustments.find((x) => x.id === m.relatedId)
      return { label: a?.ref ?? 'Adjustment', to: '/inventory/stocktake' }
    }
    case 'transfer':
      return { label: m.notes.split(' ')[0] || 'Transfer' }
    case 'purchase':
      return { label: m.notes.split(' ')[0] || 'Purchase' }
  }
}

export function MovementsTable({ db, rows, showItem = true, balances }: { db: Database; rows: StockMovement[]; showItem?: boolean; balances?: Map<string, number> }) {
  return (
    <DataTable<StockMovement>
      rows={rows}
      rowKey={(m) => m.id}
      initialSort={{ key: 'at', dir: 'desc' }}
      pageSize={30}
      empty={<EmptyState compact icon={BookOpen} title="No movements" />}
      columns={[
        { key: 'at', header: 'Date', cell: (m) => <><span className="whitespace-nowrap">{fmtDateTime(m.at)}</span><span className="block font-mono text-xs text-muted">{m.ref}</span></>, sortValue: (m) => m.at },
        {
          key: 'type',
          header: 'Movement',
          cell: (m) => {
            const r = relatedRecord(db, m)
            return (
              <>
                <Badge tone={MOVEMENT_LABELS[m.type].tone}>{MOVEMENT_LABELS[m.type].label}</Badge>
                {/* The Record column is hidden below lg — keep the reference visible on tablets. */}
                <span className="mt-1 block font-mono text-xs lg:hidden">{r.to ? <Link to={r.to} className={linkCls}>{r.label}</Link> : r.label}</span>
              </>
            )
          },
          sortValue: (m) => m.type,
        },
        ...(showItem
          ? [{ key: 'item', header: 'Item / lot', cell: (m: StockMovement) => <><span>{db.items.find((i) => i.id === m.itemId)?.name}</span><Link to={`/inventory/lots/${m.lotId}`} className={cn(linkCls, 'block font-mono text-xs')}>{db.lots.find((l) => l.id === m.lotId)?.code}</Link></>, sortValue: (m: StockMovement) => db.items.find((i) => i.id === m.itemId)?.name }]
          : []),
        { key: 'qty', header: 'Quantity', align: 'right' as const, cell: (m) => <span className={cn('font-medium tabular whitespace-nowrap', m.quantity > 0 ? 'text-brand-800' : 'text-ink')}>{m.quantity > 0 ? '+' : '−'}{fmtNumber(Math.abs(m.quantity))} {db.items.find((i) => i.id === m.itemId)?.unit}</span>, sortValue: (m) => m.quantity },
        ...(balances ? [{ key: 'bal', header: 'Balance', align: 'right' as const, cell: (m: StockMovement) => <span className="tabular text-ink-2">{fmtNumber(balances.get(m.id) ?? 0)}</span> }] : []),
        { key: 'loc', header: 'Location', cell: (m) => db.locations.find((l) => l.id === (m.quantity > 0 ? m.toLocationId : m.fromLocationId))?.name ?? '—', hideBelow: 'xl' as const },
        { key: 'related', header: 'Record', cell: (m) => { const r = relatedRecord(db, m); return <>{r.to ? <Link to={r.to} className={cn(linkCls, 'font-mono text-xs')}>{r.label}</Link> : <span className="font-mono text-xs">{r.label}</span>}{m.counterparty && <span className="block max-w-56 truncate text-xs text-muted" title={m.counterparty}>{m.counterparty}</span>}</> }, hideBelow: 'lg' as const },
        { key: 'by', header: 'By', cell: (m) => userName(db, m.userId), hideBelow: 'xl' as const },
      ]}
      mobileCard={(m) => (
        <div>
          <div className="flex items-start justify-between gap-2">
            <span className="text-sm font-medium">{MOVEMENT_LABELS[m.type].label}</span>
            <span className={cn('text-sm font-medium tabular', m.quantity > 0 ? 'text-brand-800' : '')}>{m.quantity > 0 ? '+' : '−'}{fmtNumber(Math.abs(m.quantity))} {db.items.find((i) => i.id === m.itemId)?.unit}</span>
          </div>
          <p className="text-xs text-muted">{fmtDateTime(m.at)} · {showItem ? `${db.items.find((i) => i.id === m.itemId)?.name} · ` : ''}{relatedRecord(db, m).label}</p>
          {m.counterparty && <p className="truncate text-xs text-muted">{m.counterparty}</p>}
        </div>
      )}
    />
  )
}
