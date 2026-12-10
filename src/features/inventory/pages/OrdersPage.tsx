import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ShoppingCart } from 'lucide-react'
import type { CustomerOrder } from '@/types'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/Badge'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState, Tabs, Toolbar } from '@/components/ui/Layout'
import { SearchInput } from '@/components/ui/SearchInput'
import { useDatabase } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { customerName, orderPaid, orderPending, orderTotal } from '@/services/orders'
import { itemName } from '@/features/common/entities'
import { ORDER_STATUS } from '@/data/labels'
import { fmtDate } from '@/utils/dates'
import { fmtKes } from '@/utils/format'
import { matchesQuery } from '@/utils/text'
import { downloadCsv } from '@/utils/csv'

type View = 'all' | 'draft' | 'confirmed' | 'open' | 'unpaid' | 'completed' | 'cancelled'
const VIEW_LABELS: Record<View, string> = { all: 'All', draft: 'Drafts', confirmed: 'Need reserving', open: 'To dispatch', unpaid: 'Unpaid', completed: 'Completed', cancelled: 'Cancelled' }

export function OrdersPage() {
  const db = useDatabase()
  const navigate = useNavigate()
  const openForm = useUi((s) => s.openForm)
  const [params, setParams] = useSearchParams()
  const view = (params.get('status') as View) || 'all'
  const [q, setQ] = useState('')
  const filters = useMemo<Record<View, (o: CustomerOrder) => boolean>>(
    () => ({
      all: () => true,
      draft: (o) => o.status === 'draft',
      confirmed: (o) => o.status === 'confirmed',
      open: (o) => o.status === 'reserved' || o.status === 'partially_dispatched',
      unpaid: (o) => !['draft', 'cancelled'].includes(o.status) && orderPaid(db, o.id) < orderTotal(o) - 0.5,
      completed: (o) => o.status === 'completed' || o.status === 'dispatched',
      cancelled: (o) => o.status === 'cancelled',
    }),
    [db],
  )
  const rows = db.orders.filter((o) => (filters[view] ?? filters.all)(o) && matchesQuery(q, o.ref, customerName(db, o.customer), ...o.lines.map((l) => itemName(db, l.itemId))))
  const exportCsv = () =>
    downloadCsv('griincom-orders', rows, [
      { header: 'Order', value: (o) => o.ref },
      { header: 'Date', value: (o) => o.orderDate },
      { header: 'Customer', value: (o) => customerName(db, o.customer) },
      { header: 'Customer type', value: (o) => o.customer.kind },
      { header: 'Products', value: (o) => o.lines.map((l) => `${l.quantity} ${db.items.find((i) => i.id === l.itemId)?.unit} ${itemName(db, l.itemId)}`).join('; ') },
      { header: 'Status', value: (o) => ORDER_STATUS[o.status].label },
      { header: 'Total KSh (demo prices)', value: (o) => orderTotal(o) },
      { header: 'Paid (verified) KSh', value: (o) => orderPaid(db, o.id) },
      { header: 'Pending KSh', value: (o) => orderPending(db, o.id) },
    ])

  return (
    <Card>
      <Tabs
        className="px-2 sm:px-3"
        value={view}
        onChange={(v) => setParams(v === 'all' ? {} : { status: v }, { replace: true })}
        items={(Object.keys(VIEW_LABELS) as View[]).map((k) => ({ key: k, label: VIEW_LABELS[k], count: db.orders.filter(filters[k]).length }))}
      />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search order, customer, product…" className="sm:w-80" />
        <div className="flex gap-2 sm:ml-auto">
          <Button size="sm" onClick={exportCsv}>Export CSV</Button>
          <Button size="sm" variant="primary" icon={ShoppingCart} onClick={() => openForm('order')}>New order</Button>
        </div>
      </Toolbar>
      <DataTable<CustomerOrder>
        rows={rows}
        rowKey={(o) => o.id}
        onRowClick={(o) => navigate(`/inventory/orders/${o.id}`)}
        initialSort={{ key: 'ref', dir: 'desc' }}
        empty={<EmptyState compact icon={ShoppingCart} title="No orders here" />}
        columns={[
          { key: 'ref', header: 'Order', cell: (o) => <><span className="font-mono text-[13px]">{o.ref}</span><span className="block text-xs text-muted">{fmtDate(o.orderDate)}</span></>, sortValue: (o) => o.ref },
          { key: 'cust', header: 'Customer', cell: (o) => <span className="font-medium">{customerName(db, o.customer)}</span>, sortValue: (o) => customerName(db, o.customer) },
          { key: 'items', header: 'Products', cell: (o) => <span className="text-ink-2">{o.lines.map((l) => `${l.quantity} ${db.items.find((i) => i.id === l.itemId)?.unit} ${itemName(db, l.itemId)}`).join(', ')}</span>, hideBelow: 'xl' },
          { key: 'total', header: 'Total', align: 'right', cell: (o) => <span className="tabular">{fmtKes(orderTotal(o))}</span>, sortValue: (o) => orderTotal(o) },
          { key: 'paid', header: 'Paid', align: 'right', cell: (o) => { const p = orderPaid(db, o.id); const t = orderTotal(o); return <span className={p >= t - 0.5 ? 'tabular text-brand-800' : 'tabular text-ink-2'}>{fmtKes(p)}</span> }, sortValue: (o) => orderPaid(db, o.id), hideBelow: 'lg' },
          { key: 'status', header: 'Status', cell: (o) => <StatusBadge map={ORDER_STATUS} value={o.status} />, sortValue: (o) => o.status },
        ]}
        mobileCard={(o) => (
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium">{customerName(db, o.customer)}</p>
              <StatusBadge map={ORDER_STATUS} value={o.status} />
            </div>
            <p className="text-xs text-muted">{o.ref} · {fmtDate(o.orderDate)} · {fmtKes(orderTotal(o))} · paid {fmtKes(orderPaid(db, o.id))}</p>
          </div>
        )}
      />
    </Card>
  )
}
