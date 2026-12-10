import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Package, Plus } from 'lucide-react'
import type { ItemStock } from '@/services/stock'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState, Toolbar } from '@/components/ui/Layout'
import { FilterSelect, SearchInput } from '@/components/ui/SearchInput'
import { useDatabase } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { itemStockSummary } from '@/services/stock'
import { ProductThumb } from '@/features/common/entities'
import { ITEM_CATEGORY_LABELS } from '@/data/labels'
import { fmtQty } from '@/utils/format'
import { matchesQuery } from '@/utils/text'
import { downloadCsv } from '@/utils/csv'

export function ItemsPage() {
  const db = useDatabase()
  const navigate = useNavigate()
  const openForm = useUi((s) => s.openForm)
  const [params, setParams] = useSearchParams()
  const lowOnly = params.get('filter') === 'low'
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const all = useMemo(() => [...itemStockSummary(db).values()], [db])
  const rows = all.filter((s) => (!lowOnly || s.belowMin) && (!category || s.item.category === category) && matchesQuery(q, s.item.name, s.item.sku))
  const exportCsv = () =>
    downloadCsv('griincom-stock-levels', rows, [
      { header: 'SKU', value: (s) => s.item.sku },
      { header: 'Item', value: (s) => s.item.name },
      { header: 'Category', value: (s) => ITEM_CATEGORY_LABELS[s.item.category] },
      { header: 'Unit', value: (s) => s.item.unit },
      { header: 'On hand', value: (s) => s.onHand },
      { header: 'Reserved', value: (s) => s.reserved },
      { header: 'In quarantine', value: (s) => s.quarantined },
      { header: 'Rejected (held)', value: (s) => s.rejected },
      { header: 'Available', value: (s) => s.available },
      { header: 'Minimum', value: (s) => s.item.minStock },
      { header: 'Below minimum', value: (s) => (s.belowMin ? 'Yes' : 'No') },
    ])

  return (
    <Card>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search item or SKU…" className="sm:w-64" />
        <FilterSelect label="Category" value={category} onChange={setCategory} options={[{ value: '', label: 'All categories' }, ...Object.entries(ITEM_CATEGORY_LABELS).map(([value, label]) => ({ value, label }))]} />
        <FilterSelect label="Show" value={lowOnly ? 'low' : ''} onChange={(v) => setParams(v ? { filter: v } : {}, { replace: true })} options={[{ value: '', label: 'All stock levels' }, { value: 'low', label: 'Below minimum only' }]} />
        <div className="flex gap-2 sm:ml-auto">
          <Button size="sm" onClick={exportCsv}>Export CSV</Button>
          <Button size="sm" icon={Plus} onClick={() => openForm('item', { category: 'packaging' })}>Add item</Button>
        </div>
      </Toolbar>
      <DataTable<ItemStock>
        rows={rows}
        rowKey={(s) => s.item.id}
        onRowClick={(s) => navigate(`/inventory/items/${s.item.id}`)}
        initialSort={{ key: 'cat', dir: 'asc' }}
        empty={<EmptyState compact icon={Package} title={lowOnly ? 'Nothing is below its minimum' : 'No items match'} />}
        columns={[
          { key: 'name', header: 'Item', cell: (s) => <span className="flex items-center gap-3"><ProductThumb item={s.item} size="sm" /><span><span className="block font-medium">{s.item.name}</span><span className="block font-mono text-xs text-muted">{s.item.sku}</span></span></span>, sortValue: (s) => s.item.name },
          { key: 'cat', header: 'Category', cell: (s) => ITEM_CATEGORY_LABELS[s.item.category], sortValue: (s) => ['finished', 'raw_waste', 'raw_material', 'wip', 'packaging', 'supply'].indexOf(s.item.category), hideBelow: 'lg' },
          { key: 'onhand', header: 'On hand', align: 'right', cell: (s) => <span className="tabular">{fmtQty(s.onHand, s.item.unit)}</span>, sortValue: (s) => s.onHand, hideBelow: 'lg' },
          { key: 'res', header: 'Reserved', align: 'right', cell: (s) => <span className="tabular text-ink-2">{s.reserved ? fmtQty(s.reserved, s.item.unit) : '—'}</span>, sortValue: (s) => s.reserved, hideBelow: 'xl' },
          { key: 'qc', header: 'In QC', align: 'right', cell: (s) => <span className="tabular text-ink-2">{s.quarantined ? fmtQty(s.quarantined, s.item.unit) : '—'}</span>, sortValue: (s) => s.quarantined, hideBelow: 'xl' },
          { key: 'avail', header: 'Available', align: 'right', cell: (s) => <span className={s.belowMin ? 'font-semibold text-danger-700 tabular' : 'font-semibold tabular'}>{fmtQty(s.available, s.item.unit)}</span>, sortValue: (s) => s.available },
          { key: 'min', header: 'Minimum', align: 'right', cell: (s) => <span className="tabular text-muted">{s.item.minStock ? fmtQty(s.item.minStock, s.item.unit) : '—'}</span>, hideBelow: 'lg' },
          { key: 'flag', header: <span className="sr-only">Alert</span>, cell: (s) => (s.belowMin ? <Badge tone="red">Low</Badge> : null) },
        ]}
        mobileCard={(s) => (
          <div className="flex items-center gap-3">
            <ProductThumb item={s.item} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{s.item.name}</p>
              <p className="text-xs text-muted">{ITEM_CATEGORY_LABELS[s.item.category]}{s.reserved ? ` · ${fmtQty(s.reserved, s.item.unit)} reserved` : ''}</p>
            </div>
            <span className="text-right">
              <span className={s.belowMin ? 'block font-semibold text-danger-700 tabular' : 'block font-semibold tabular'}>{fmtQty(s.available, s.item.unit)}</span>
              {s.belowMin && <span className="text-xs text-danger-700">below minimum</span>}
            </span>
          </div>
        )}
      />
    </Card>
  )
}
