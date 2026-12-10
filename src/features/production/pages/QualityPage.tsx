import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, FlaskConical, ShieldCheck, X } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState, Stat } from '@/components/ui/Layout'
import { Notice } from '@/components/ui/Field'
import { useDatabase } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { PermissionNote } from '@/features/common/PermissionNote'
import { BatchLink, LotLink, ProductThumb, itemName, linkCls, userName } from '@/features/common/entities'
import { QC_DECISION } from '@/data/labels'
import { daysBetween, fmtDate, fmtRelative, nairobiDateKey } from '@/utils/dates'
import { fmtQty } from '@/utils/format'

export function QualityPage() {
  const db = useDatabase()
  const openForm = useUi((s) => s.openForm)
  const [params, setParams] = useSearchParams()
  const batchFilter = params.get('batch')
  const today = nairobiDateKey(new Date())
  const filtered = useMemo(() => db.inspections.filter((i) => !batchFilter || i.batchId === batchFilter), [db.inspections, batchFilter])
  const queue = filtered.filter((i) => i.decision === 'awaiting' || i.decision === 'quarantined').sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const decided = filtered.filter((i) => i.decision === 'approved' || i.decision === 'rejected')
  const all = db.inspections.filter((i) => i.decision === 'approved' || i.decision === 'rejected')
  const approvalRate = all.length ? Math.round((all.filter((i) => i.decision === 'approved').length / all.length) * 100) : null
  const filterBatch = db.batches.find((b) => b.id === batchFilter)

  return (
    <div className="space-y-6">
      <PermissionNote permission="quality.decide" />
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
        <Stat label="Waiting for inspection" icon={FlaskConical} value={db.inspections.filter((i) => i.decision === 'awaiting').length} tone="amber" sub="product lots in quarantine" />
        <Stat label="On hold" value={db.inspections.filter((i) => i.decision === 'quarantined').length} sub="held for re-testing" tone="neutral" />
        <Stat label="Approval rate" icon={ShieldCheck} value={approvalRate === null ? '—' : `${approvalRate}%`} sub={`${all.length} decisions recorded`} />
      </div>
      {filterBatch && (
        <Notice title={`Showing inspections for ${filterBatch.ref}`}>
          <button type="button" className="inline-flex items-center gap-1 font-medium underline" onClick={() => setParams({})}>
            <X className="size-3.5" /> Show all batches
          </button>
        </Notice>
      )}
      <Card>
        <CardHeader title="Inspection queue" description="Products cannot be sold or distributed until approved. Oldest first." />
        {queue.length === 0 ? (
          <EmptyState compact icon={CheckCircle2} title="Nothing waiting for inspection">New batch outputs will appear here automatically.</EmptyState>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {queue.map((i) => {
              const item = db.items.find((x) => x.id === i.itemId)
              const out = db.batches.find((b) => b.id === i.batchId)?.outputs.find((o) => o.id === i.outputId)
              const age = daysBetween(nairobiDateKey(i.createdAt), today)
              return (
                <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:px-5">
                  <ProductThumb item={item} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{item?.name} · {fmtQty(out?.quantity ?? 0, out?.unit ?? 'kg')}</p>
                    <p className="text-xs text-muted">
                      {i.ref} · batch <BatchLink db={db} id={i.batchId} /> · lot <LotLink db={db} id={i.lotId} /> · waiting {age === 0 ? 'since today' : `${age} day${age === 1 ? '' : 's'}`}
                    </p>
                  </div>
                  <StatusBadge map={QC_DECISION} value={i.decision} />
                  <Button size="sm" variant="primary" icon={FlaskConical} onClick={() => openForm('inspection', { inspectionId: i.id })}>Inspect</Button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader title="Decisions" />
        <DataTable
          rows={decided}
          rowKey={(i) => i.id}
          initialSort={{ key: 'date', dir: 'desc' }}
          empty={<p className="px-5 pb-5 text-sm text-muted">No decisions yet.</p>}
          columns={[
            { key: 'ref', header: 'Inspection', cell: (i) => <span className="font-mono text-[13px]">{i.ref}</span>, sortValue: (i) => i.ref },
            { key: 'product', header: 'Product', cell: (i) => itemName(db, i.itemId), sortValue: (i) => itemName(db, i.itemId) },
            { key: 'batch', header: 'Batch', cell: (i) => <BatchLink db={db} id={i.batchId} />, hideBelow: 'lg' },
            { key: 'date', header: 'Decided', cell: (i) => (i.decidedAt ? fmtDate(i.decidedAt) : '—'), sortValue: (i) => i.decidedAt },
            { key: 'by', header: 'Inspector', cell: (i) => userName(db, i.inspectorId), hideBelow: 'xl' },
            { key: 'results', header: 'Checks', cell: (i) => (i.results.length ? `${i.results.filter((r) => r.pass).length}/${i.results.length} passed` : '—'), hideBelow: 'lg' },
            { key: 'decision', header: 'Decision', cell: (i) => <><StatusBadge map={QC_DECISION} value={i.decision} />{i.reason && <span className="mt-0.5 block max-w-64 truncate text-xs text-muted" title={i.reason}>{i.reason}</span>}</> },
          ]}
          mobileCard={(i) => (
            <div>
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium">{itemName(db, i.itemId)}</p>
                <Badge tone={QC_DECISION[i.decision].tone}>{QC_DECISION[i.decision].label}</Badge>
              </div>
              <p className="text-xs text-muted">{i.ref} · {i.decidedAt ? fmtRelative(i.decidedAt) : ''} · {userName(db, i.inspectorId)}</p>
              {i.reason && <p className="mt-1 text-xs">{i.reason}</p>}
            </div>
          )}
        />
        <p className="px-5 pt-2 pb-4 text-xs text-muted">
          Quality parameters and targets are demonstration templates. Replace them with Griincom’s own specifications. <Link to="/production/products" className={linkCls}>Products</Link>
        </p>
      </Card>
    </div>
  )
}
