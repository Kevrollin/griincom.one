import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowRightLeft, PackagePlus, Pencil, Save } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { DataTable } from '@/components/ui/DataTable'
import { PageHeader, Stat } from '@/components/ui/Layout'
import { NumberInput } from '@/components/ui/Field'
import { BackLink } from '@/components/layout/ModuleLayout'
import { useDatabase, useTx } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { itemStockSummary, type LotView } from '@/services/stock'
import { setMinStock } from '@/services/inventory'
import { NotFound } from '@/features/common/NotFound'
import { ProductThumb, lotOriginLabel } from '@/features/common/entities'
import { ITEM_CATEGORY_LABELS, LOT_STATUS } from '@/data/labels'
import { fmtDate } from '@/utils/dates'
import { fmtKes, fmtQty } from '@/utils/format'
import { MovementsTable } from './MovementsTable'

export function ItemDetail() {
  const { id } = useParams()
  return <ItemDetailView key={id} id={id ?? ''} />
}

function ItemDetailView({ id }: { id: string }) {
  const db = useDatabase()
  const tx = useTx()
  const navigate = useNavigate()
  const openForm = useUi((s) => s.openForm)
  const s = useMemo(() => itemStockSummary(db).get(id), [db, id])
  const [min, setMin] = useState<number | ''>(s?.item.minStock ?? 0)
  if (!s) return <NotFound what="stock item" />
  const item = s.item
  const movements = db.movements.filter((m) => m.itemId === item.id)
  const purchasable = ['raw_material', 'packaging', 'supply'].includes(item.category)

  return (
    <div className="space-y-6">
      <PageHeader
        back={<BackLink to="/inventory/items">Stock items</BackLink>}
        eyebrow={`${item.sku} · ${ITEM_CATEGORY_LABELS[item.category]}`}
        title={
          <span className="flex items-center gap-3">
            <ProductThumb item={item} size="lg" />
            {item.name}
          </span>
        }
        description={item.product?.description}
        actions={
          <>
            <Button icon={Pencil} onClick={() => openForm('item', { itemId: item.id })}>Edit item</Button>
            <Button icon={ArrowRightLeft} onClick={() => openForm('transfer')}>Transfer</Button>
            {purchasable && <Button variant="primary" icon={PackagePlus} onClick={() => openForm('purchase', { itemId: item.id })}>Receive stock</Button>}
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Available" value={fmtQty(s.available, item.unit)} sub={s.belowMin ? 'below minimum' : 'free to use or sell'} tone={s.belowMin ? 'red' : 'green'} />
        <Stat label="On hand" value={fmtQty(s.onHand, item.unit)} sub="all lots, all statuses" tone="neutral" />
        <Stat label="Reserved" value={fmtQty(s.reserved, item.unit)} sub="held for confirmed orders" tone="neutral" />
        <Stat label="In quarantine" value={fmtQty(s.quarantined, item.unit)} sub="awaiting quality decision" tone={s.quarantined ? 'amber' : 'neutral'} />
        <Card className="p-4">
          <label htmlFor="min-stock" className="text-[13px] font-medium text-muted">Minimum stock level</label>
          <div className="mt-1.5 flex gap-2">
            <NumberInput id="min-stock" value={min} onChange={setMin} suffix={item.unit} className="flex-1" />
            <Button icon={Save} aria-label="Save minimum stock level" disabled={Number(min) === item.minStock} onClick={() => tx((d, ctx) => setMinStock(d, ctx, item.id, Number(min) || 0), { success: 'Minimum stock updated' })} />
          </div>
          <p className="mt-1 text-xs text-muted">Alerts appear when available stock is below this.</p>
        </Card>
      </div>
      {item.product && (
        <p className="text-sm text-muted">
          Demo price {fmtKes(item.product.demoPriceKes)} per {item.unit} · {item.product.packSizeLabel} · <Badge tone={item.product.status === 'active' ? 'green' : 'neutral'}>{item.product.status === 'active' ? 'Active' : 'Discontinued'}</Badge>
        </p>
      )}
      <Card>
        <CardHeader title="Lots" description="Each lot keeps its own origin, location and quality status. Oldest first." />
        <DataTable<LotView>
          rows={s.lots}
          rowKey={(v) => v.lot.id}
          onRowClick={(v) => navigate(`/inventory/lots/${v.lot.id}`)}
          empty={<p className="px-5 pb-5 text-sm text-muted">No stock on hand.</p>}
          columns={[
            { key: 'code', header: 'Lot', cell: (v) => <span className="font-mono text-[13px]">{v.lot.code}</span>, sortValue: (v) => v.lot.code },
            { key: 'origin', header: 'Origin', cell: (v) => lotOriginLabel(db, v.lot.id), hideBelow: 'lg' },
            { key: 'date', header: 'Received', cell: (v) => fmtDate(v.lot.receivedAt), sortValue: (v) => v.lot.receivedAt, hideBelow: 'lg' },
            { key: 'loc', header: 'Location', cell: (v) => db.locations.find((l) => l.id === v.lot.locationId)?.name, hideBelow: 'xl' },
            { key: 'status', header: 'Status', cell: (v) => <Badge tone={LOT_STATUS[v.lot.status].tone}>{LOT_STATUS[v.lot.status].label}</Badge> },
            { key: 'onhand', header: 'On hand', align: 'right', cell: (v) => <span className="tabular">{fmtQty(v.onHand, item.unit)}</span>, sortValue: (v) => v.onHand },
            { key: 'avail', header: 'Available', align: 'right', cell: (v) => <span className="font-medium tabular">{fmtQty(v.available, item.unit)}</span>, sortValue: (v) => v.available },
          ]}
          mobileCard={(v) => (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-[13px]">{v.lot.code}</p>
                <p className="truncate text-xs text-muted">{lotOriginLabel(db, v.lot.id)} · {LOT_STATUS[v.lot.status].label}</p>
              </div>
              <span className="font-medium tabular">{fmtQty(v.available, item.unit)}</span>
            </div>
          )}
        />
      </Card>
      <Card>
        <CardHeader title="Stock movements" description="Every change to this item’s stock, from the ledger" />
        <MovementsTable db={db} rows={movements} />
      </Card>
    </div>
  )
}
