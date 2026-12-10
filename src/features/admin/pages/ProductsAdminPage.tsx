import { Pencil, Plus } from 'lucide-react'
import type { Item } from '@/types'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { DataTable } from '@/components/ui/DataTable'
import { Notice } from '@/components/ui/Field'
import { Toolbar } from '@/components/ui/Layout'
import { useDatabase } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { ProductThumb } from '@/features/common/entities'
import { PermissionNote } from '@/features/common/PermissionNote'
import { ITEM_CATEGORY_LABELS } from '@/data/labels'
import { fmtKes, fmtQty } from '@/utils/format'

export function ProductsAdminPage() {
  const db = useDatabase()
  const openForm = useUi((s) => s.openForm)
  return (
    <div className="space-y-4">
      <PermissionNote permission="settings.manage" />
      <Notice title="Illustrative prices">Demo prices are placeholders for the prototype, not Griincom’s commercial prices. Change them here; new orders use the updated price.</Notice>
      <Card>
        <Toolbar>
          <p className="text-sm text-muted">{db.items.length} items in the catalogue</p>
          <div className="flex gap-2 sm:ml-auto">
            <Button size="sm" icon={Plus} onClick={() => openForm('item', { category: 'raw_material' })}>Add material</Button>
            <Button size="sm" variant="primary" icon={Plus} onClick={() => openForm('item', { category: 'finished' })}>Add product</Button>
          </div>
        </Toolbar>
        <DataTable<Item>
          rows={db.items}
          rowKey={(i) => i.id}
          onRowClick={(i) => openForm('item', { itemId: i.id })}
          initialSort={{ key: 'cat', dir: 'asc' }}
          pageSize={50}
          columns={[
            { key: 'name', header: 'Item', cell: (i) => <span className="flex items-center gap-3"><ProductThumb item={i} size="sm" /><span><span className="block font-medium">{i.name}</span><span className="block font-mono text-xs text-muted">{i.sku}</span></span></span>, sortValue: (i) => i.name },
            { key: 'cat', header: 'Category', cell: (i) => ITEM_CATEGORY_LABELS[i.category], sortValue: (i) => ['finished', 'raw_waste', 'raw_material', 'wip', 'packaging', 'supply'].indexOf(i.category) },
            { key: 'unit', header: 'Unit', cell: (i) => i.unit, hideBelow: 'lg' },
            { key: 'min', header: 'Minimum', align: 'right', cell: (i) => (i.minStock ? fmtQty(i.minStock, i.unit) : '—'), hideBelow: 'lg' },
            { key: 'price', header: 'Demo price', align: 'right', cell: (i) => (i.product ? `${fmtKes(i.product.demoPriceKes)}/${i.unit}` : '—'), sortValue: (i) => i.product?.demoPriceKes ?? -1 },
            { key: 'status', header: 'Status', cell: (i) => (i.product ? <Badge tone={i.product.status === 'active' ? 'green' : 'neutral'}>{i.product.status === 'active' ? 'Active' : 'Discontinued'}</Badge> : null), hideBelow: 'md' },
            { key: 'edit', header: <span className="sr-only">Edit</span>, align: 'right', cell: (i) => <Pencil className="ml-auto size-4 text-subtle" aria-label={`Edit ${i.name}`} /> },
          ]}
          mobileCard={(i) => (
            <div className="flex items-center gap-3">
              <ProductThumb item={i} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{i.name}</p>
                <p className="text-xs text-muted">{ITEM_CATEGORY_LABELS[i.category]}{i.product ? ` · ${fmtKes(i.product.demoPriceKes)}/${i.unit}` : ''}</p>
              </div>
            </div>
          )}
        />
      </Card>
    </div>
  )
}
