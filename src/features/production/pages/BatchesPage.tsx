import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Factory, ListChecks } from 'lucide-react'
import type { BatchStatus } from '@/types'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/Badge'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState, Tabs, Toolbar } from '@/components/ui/Layout'
import { FilterSelect, SearchInput } from '@/components/ui/SearchInput'
import { useDatabase } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { batchMetrics } from '@/services/production'
import { ProductThumb, itemName, userName } from '@/features/common/entities'
import { BATCH_STATUS } from '@/data/labels'
import { fmtDate } from '@/utils/dates'
import { fmtNumber, fmtPercent } from '@/utils/format'
import { matchesQuery } from '@/utils/text'
import { downloadCsv } from '@/utils/csv'

type View = 'active' | 'qc' | 'closed' | 'all'
const VIEWS: Record<View, BatchStatus[]> = {
  active: ['draft', 'in_progress'],
  qc: ['awaiting_qc'],
  closed: ['approved', 'rejected', 'cancelled'],
  all: ['draft', 'in_progress', 'awaiting_qc', 'approved', 'rejected', 'cancelled'],
}

export function BatchesPage() {
  const db = useDatabase()
  const navigate = useNavigate()
  const openForm = useUi((s) => s.openForm)
  const [view, setView] = useState<View>('all')
  const [q, setQ] = useState('')
  const [product, setProduct] = useState('')
  const rows = useMemo(
    () =>
      db.batches
        .filter((b) => VIEWS[view].includes(b.status) && (!product || b.primaryItemId === product || b.outputs.some((o) => o.itemId === product)))
        .filter((b) => matchesQuery(q, b.ref, itemName(db, b.primaryItemId), db.processes.find((p) => p.id === b.processId)?.name))
        .map((b) => ({ b, m: batchMetrics(db, b) })),
    [db, view, q, product],
  )
  const exportCsv = () =>
    downloadCsv('griincom-production-batches', rows, [
      { header: 'Batch', value: (r) => r.b.ref },
      { header: 'Product', value: (r) => itemName(db, r.b.primaryItemId) },
      { header: 'Process', value: (r) => db.processes.find((p) => p.id === r.b.processId)?.name },
      { header: 'Status', value: (r) => BATCH_STATUS[r.b.status].label },
      { header: 'Started', value: (r) => r.b.startedAt ?? '' },
      { header: 'Completed', value: (r) => r.b.completedAt ?? '' },
      { header: 'Input kg', value: (r) => r.m.inputKg },
      { header: 'Output kg', value: (r) => r.m.outputKg },
      { header: 'Output L', value: (r) => r.m.outputL },
      { header: 'Losses kg', value: (r) => r.m.lossesKg },
      { header: 'Mass yield %', value: (r) => r.m.massYieldPct ?? '' },
      { header: 'Supervisor', value: (r) => userName(db, r.b.supervisorId) },
    ])
  const count = (v: View) => db.batches.filter((b) => VIEWS[v].includes(b.status)).length

  return (
    <Card>
      <Tabs
        className="px-2 sm:px-3"
        value={view}
        onChange={setView}
        items={[
          { key: 'all', label: 'All', count: count('all') },
          { key: 'active', label: 'Draft & running', count: count('active') },
          { key: 'qc', label: 'Awaiting QC', count: count('qc') },
          { key: 'closed', label: 'Closed', count: count('closed') },
        ]}
      />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search batch, product, process…" className="sm:w-72" />
        <FilterSelect label="Product" value={product} onChange={setProduct} options={[{ value: '', label: 'All products' }, ...db.items.filter((i) => i.category === 'finished').map((i) => ({ value: i.id, label: i.name }))]} />
        <div className="flex gap-2 sm:ml-auto">
          <Button size="sm" onClick={exportCsv}>Export CSV</Button>
          <Button size="sm" variant="primary" icon={Factory} onClick={() => openForm('batch')}>New batch</Button>
        </div>
      </Toolbar>
      <DataTable
        rows={rows}
        rowKey={(r) => r.b.id}
        onRowClick={(r) => navigate(`/production/batches/${r.b.id}`)}
        initialSort={{ key: 'ref', dir: 'desc' }}
        empty={<EmptyState compact icon={ListChecks} title="No batches here" />}
        columns={[
          { key: 'ref', header: 'Batch', cell: (r) => <span className="font-mono text-[13px]">{r.b.ref}</span>, sortValue: (r) => r.b.ref },
          { key: 'product', header: 'Product', cell: (r) => <span className="flex items-center gap-2"><ProductThumb item={db.items.find((i) => i.id === r.b.primaryItemId)} size="sm" /><span className="font-medium">{itemName(db, r.b.primaryItemId)}</span></span>, sortValue: (r) => itemName(db, r.b.primaryItemId) },
          { key: 'start', header: 'Started', cell: (r) => fmtDate(r.b.startedAt ?? r.b.startDate), sortValue: (r) => r.b.startedAt ?? r.b.startDate, hideBelow: 'lg' },
          { key: 'in', header: 'Input', align: 'right', cell: (r) => <span className="tabular">{fmtNumber(r.m.inputKg || r.b.plannedInputs.reduce((s, i) => s + i.quantity, 0))} kg</span>, sortValue: (r) => r.m.inputKg },
          { key: 'out', header: 'Output', align: 'right', cell: (r) => <span className="tabular">{r.b.outputs.length ? [r.m.outputKg ? `${fmtNumber(r.m.outputKg)} kg` : '', r.m.outputL ? `${fmtNumber(r.m.outputL)} L` : ''].filter(Boolean).join(' + ') : '—'}</span>, sortValue: (r) => r.m.outputKg + r.m.outputL },
          { key: 'yield', header: 'Yield', align: 'right', cell: (r) => (r.m.massYieldPct === null ? '—' : fmtPercent(r.m.massYieldPct)), sortValue: (r) => r.m.massYieldPct ?? -1, hideBelow: 'xl' },
          { key: 'status', header: 'Status', cell: (r) => <StatusBadge map={BATCH_STATUS} value={r.b.status} />, sortValue: (r) => r.b.status },
        ]}
        mobileCard={(r) => (
          <div className="flex items-center gap-3">
            <ProductThumb item={db.items.find((i) => i.id === r.b.primaryItemId)} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[13px]">{r.b.ref}</span>
                <StatusBadge map={BATCH_STATUS} value={r.b.status} />
              </div>
              <p className="truncate text-sm">{itemName(db, r.b.primaryItemId)}</p>
              <p className="text-xs text-muted">{fmtNumber(r.m.inputKg)} kg in · {r.m.outputKg ? `${fmtNumber(r.m.outputKg)} kg` : r.m.outputL ? `${fmtNumber(r.m.outputL)} L` : 'no output yet'}</p>
            </div>
          </div>
        )}
      />
    </Card>
  )
}
