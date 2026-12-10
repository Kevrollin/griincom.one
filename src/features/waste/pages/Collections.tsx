import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CalendarPlus, ClipboardCheck, ClipboardList, Play, Scale, UserCheck, XCircle } from 'lucide-react'
import type { Collection } from '@/types'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button, type ButtonSize } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/Badge'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState, KeyValue, PageHeader, Tabs, Toolbar } from '@/components/ui/Layout'
import { SearchInput } from '@/components/ui/SearchInput'
import { Timeline } from '@/components/ui/Timeline'
import { Notice } from '@/components/ui/Field'
import { BackLink } from '@/components/layout/ModuleLayout'
import { useDatabase, useTx } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { cancelCollection, startCollection } from '@/services/waste'
import { NotFound } from '@/features/common/NotFound'
import { SourceLink, itemName, linkCls, userName } from '@/features/common/entities'
import { COLLECTION_STATUS } from '@/data/labels'
import { fmtDate, fmtDateTime, nairobiDateKey } from '@/utils/dates'
import { fmtNumber, fmtWeight } from '@/utils/format'
import { matchesQuery } from '@/utils/text'
import { downloadCsv } from '@/utils/csv'

/** The single next step for a collection, wherever it is listed. */
export function CollectionAction({ collection: c, size = 'sm' }: { collection: Collection; size?: ButtonSize }) {
  const openForm = useUi((s) => s.openForm)
  const tx = useTx()
  switch (c.status) {
    case 'scheduled':
      return <Button size={size} icon={UserCheck} onClick={() => openForm('collection', { collectionId: c.id })}>Assign</Button>
    case 'assigned':
      return <Button size={size} icon={Play} onClick={() => tx((d, ctx) => startCollection(d, ctx, c.id), { success: `${c.ref} is on the way` })}>Start</Button>
    case 'in_progress':
      return <Button size={size} variant="subtle" icon={ClipboardCheck} onClick={() => openForm('collectionRecord', { collectionId: c.id })}>Record</Button>
    case 'collected':
      return <Button size={size} variant="primary" icon={Scale} onClick={() => openForm('reception', { collectionId: c.id })}>Receive</Button>
    default:
      return null
  }
}

type View = 'open' | 'today' | 'awaiting' | 'received' | 'cancelled' | 'all'

function viewFilters(today: string): Record<View, (c: Collection) => boolean> {
  return {
    open: (c) => ['scheduled', 'assigned', 'in_progress'].includes(c.status),
    today: (c) => c.plannedDate === today || c.actualDate === today,
    awaiting: (c) => c.status === 'collected',
    received: (c) => c.status === 'received',
    cancelled: (c) => c.status === 'cancelled',
    all: () => true,
  }
}

export function CollectionsPage() {
  const db = useDatabase()
  const navigate = useNavigate()
  const openForm = useUi((s) => s.openForm)
  const [view, setView] = useState<View>('open')
  const [q, setQ] = useState('')
  const today = nairobiDateKey(new Date())
  const groups = useMemo(() => viewFilters(today), [today])
  const rows = useMemo(
    () =>
      db.collections
        .filter(groups[view])
        .filter((c) => {
          const s = db.wasteSources.find((x) => x.id === c.sourceId)
          return matchesQuery(q, c.ref, s?.name, s?.location, c.team, userName(db, c.assignedTo))
        }),
    [db, view, q, groups],
  )
  const count = (v: View) => db.collections.filter(groups[v]).length
  const exportCsv = () =>
    downloadCsv('griincom-collections', rows, [
      { header: 'Reference', value: (c) => c.ref },
      { header: 'Source', value: (c) => db.wasteSources.find((s) => s.id === c.sourceId)?.name },
      { header: 'Planned date', value: (c) => c.plannedDate },
      { header: 'Collected date', value: (c) => c.actualDate },
      { header: 'Status', value: (c) => COLLECTION_STATUS[c.status].label },
      { header: 'Team', value: (c) => c.team },
      { header: 'Assigned to', value: (c) => userName(db, c.assignedTo) },
      { header: 'Expected kg', value: (c) => c.expectedQtyKg },
      { header: 'Collected kg (field)', value: (c) => c.collectedQtyKg },
      { header: 'Net received kg', value: (c) => db.receptions.find((r) => r.id === c.receptionId)?.netKg },
    ])

  return (
    <Card>
      <Tabs
        className="px-2 sm:px-3"
        value={view}
        onChange={setView}
        items={[
          { key: 'open', label: 'Open', count: count('open') },
          { key: 'today', label: 'Today', count: count('today') },
          { key: 'awaiting', label: 'Awaiting reception', count: count('awaiting') },
          { key: 'received', label: 'Received', count: count('received') },
          { key: 'cancelled', label: 'Cancelled', count: count('cancelled') },
          { key: 'all', label: 'All', count: count('all') },
        ]}
      />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search reference, source, team…" className="sm:w-80" />
        <div className="flex gap-2 sm:ml-auto">
          <Button size="sm" onClick={exportCsv}>Export CSV</Button>
          <Button size="sm" variant="primary" icon={CalendarPlus} onClick={() => openForm('collection')}>Schedule</Button>
        </div>
      </Toolbar>
      <DataTable
        rows={rows}
        rowKey={(c) => c.id}
        onRowClick={(c) => navigate(`/waste/collections/${c.id}`)}
        initialSort={{ key: 'date', dir: view === 'received' || view === 'all' ? 'desc' : 'asc' }}
        empty={<EmptyState compact icon={ClipboardList} title="No collections here">Schedule a collection or choose another tab.</EmptyState>}
        columns={[
          { key: 'ref', header: 'Reference', cell: (c) => <span className="font-mono text-[13px]">{c.ref}</span>, sortValue: (c) => c.ref },
          { key: 'source', header: 'Source', cell: (c) => <span className="font-medium">{db.wasteSources.find((s) => s.id === c.sourceId)?.name}</span>, sortValue: (c) => db.wasteSources.find((s) => s.id === c.sourceId)?.name },
          { key: 'date', header: 'Date', cell: (c) => <span className={c.plannedDate < today && ['scheduled', 'assigned'].includes(c.status) ? 'font-medium text-danger-700' : ''}>{fmtDate(c.actualDate ?? c.plannedDate)}</span>, sortValue: (c) => c.actualDate ?? c.plannedDate },
          { key: 'team', header: 'Team', cell: (c) => <span className="text-ink-2">{c.team || '—'}{c.assignedTo ? <span className="block text-xs text-muted">{userName(db, c.assignedTo)}</span> : null}</span>, hideBelow: 'lg' },
          { key: 'qty', header: 'Quantity', align: 'right', cell: (c) => {
            const r = db.receptions.find((x) => x.id === c.receptionId)
            return r ? <span className="tabular">{fmtNumber(r.netKg)} kg <span className="block text-xs text-muted">net weighed</span></span> : <span className="tabular text-ink-2">{fmtNumber(c.collectedQtyKg ?? c.expectedQtyKg)} kg <span className="block text-xs text-muted">{c.collectedQtyKg ? 'field estimate' : 'expected'}</span></span>
          }, sortValue: (c) => c.collectedQtyKg ?? c.expectedQtyKg },
          { key: 'status', header: 'Status', cell: (c) => <StatusBadge map={COLLECTION_STATUS} value={c.status} />, sortValue: (c) => c.status },
          { key: 'action', header: <span className="sr-only">Next step</span>, align: 'right', cell: (c) => <span onClick={(e) => e.stopPropagation()}><CollectionAction collection={c} /></span> },
        ]}
        mobileCard={(c) => (
          <div className="space-y-1">
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium">{db.wasteSources.find((s) => s.id === c.sourceId)?.name}</p>
              <StatusBadge map={COLLECTION_STATUS} value={c.status} />
            </div>
            <p className="text-xs text-muted">{c.ref} · {fmtDate(c.actualDate ?? c.plannedDate)} · {fmtNumber(c.collectedQtyKg ?? c.expectedQtyKg)} kg · {c.team || 'No team'}</p>
          </div>
        )}
      />
    </Card>
  )
}

export function CollectionDetail() {
  const { id } = useParams()
  const db = useDatabase()
  const tx = useTx()
  const navigate = useNavigate()
  const askConfirm = useUi((s) => s.askConfirm)
  const c = db.collections.find((x) => x.id === id)
  if (!c) return <NotFound what="collection" />
  const source = db.wasteSources.find((s) => s.id === c.sourceId)
  const reception = db.receptions.find((r) => r.id === c.receptionId)
  const vehicle = db.vehicles.find((v) => v.id === c.vehicleId)
  const cancellable = ['scheduled', 'assigned', 'in_progress'].includes(c.status)
  const cancel = () =>
    askConfirm({
      title: `Cancel ${c.ref}?`,
      body: 'The collection stays on record as cancelled with your reason.',
      confirmLabel: 'Cancel collection',
      tone: 'danger',
      reason: { label: 'Reason', placeholder: 'e.g. Source closed for the public holiday', required: true },
      onConfirm: (reason) => tx((d, ctx) => cancelCollection(d, ctx, c.id, reason), { success: `${c.ref} cancelled` }).ok,
    })

  return (
    <div className="space-y-6">
      <PageHeader
        back={<BackLink to="/waste/collections">Collections</BackLink>}
        eyebrow={c.ref}
        title={source?.name ?? 'Collection'}
        description={`${COLLECTION_STATUS[c.status].label} · planned for ${fmtDate(c.plannedDate)}`}
        actions={
          <>
            {cancellable && <Button variant="ghost" icon={XCircle} onClick={cancel}>Cancel</Button>}
            {reception && <Button onClick={() => navigate(`/waste/receptions/${reception.id}`)}>View reception</Button>}
            <CollectionAction collection={c} size="md" />
          </>
        }
      />
      {c.status === 'collected' && <Notice tone="warning" title="Waiting at the facility">This load has been collected but not yet weighed. Receive it to create raw material stock.</Notice>}
      {c.status === 'cancelled' && <Notice tone="danger" title="Cancelled">{c.cancelReason}</Notice>}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Collection details" />
            <div className="px-5 pb-5">
              <KeyValue
                items={[
                  { label: 'Source', value: <SourceLink db={db} id={c.sourceId} /> },
                  { label: 'Status', value: <StatusBadge map={COLLECTION_STATUS} value={c.status} /> },
                  { label: 'Planned date', value: fmtDate(c.plannedDate) },
                  { label: 'Collected on', value: c.actualDate ? fmtDate(c.actualDate) : '—' },
                  { label: 'Team', value: c.team || '—' },
                  { label: 'Assigned to', value: userName(db, c.assignedTo) },
                  { label: 'Vehicle', value: vehicle ? `${vehicle.registration} · ${vehicle.description}` : '—' },
                  { label: 'Waste category', value: itemName(db, c.wasteItemId) },
                  { label: 'Expected', value: `${fmtNumber(c.expectedQtyKg)} kg` },
                  { label: 'Field estimate', value: c.collectedQtyKg ? `${fmtNumber(c.collectedQtyKg)} kg` : '—' },
                  { label: 'Scheduling notes', value: c.notes || '—', full: true },
                  { label: 'Collection notes', value: c.collectionNotes || '—', full: true },
                ]}
              />
            </div>
          </Card>
          {reception && (
            <Card>
              <CardHeader title="Received at the facility" description={`${reception.ref} · ${fmtDateTime(reception.receivedAt)}`} />
              <div className="px-5 pb-5">
                <KeyValue
                  columns={3}
                  items={[
                    { label: 'Net weight', value: fmtWeight(reception.netKg) },
                    { label: 'Accepted', value: fmtWeight(reception.acceptedKg) },
                    { label: 'Rejected', value: fmtWeight(reception.rejectedKg) },
                    { label: 'Raw material lot', value: reception.lotId ? <Link className={linkCls} to={`/inventory/lots/${reception.lotId}`}>{db.lots.find((l) => l.id === reception.lotId)?.code}</Link> : 'None (fully rejected)' },
                  ]}
                />
              </div>
            </Card>
          )}
          {c.photos.length > 0 && (
            <Card>
              <CardHeader title="Photos" />
              <div className="grid grid-cols-2 gap-3 px-5 pb-5 sm:grid-cols-3">
                {c.photos.map((p, i) => (
                  <a key={i} href={p} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-line">
                    <img src={p} alt={`Collection photo ${i + 1}`} className="aspect-[4/3] w-full object-cover" />
                  </a>
                ))}
              </div>
            </Card>
          )}
        </div>
        <Card>
          <CardHeader title="Status history" />
          <div className="px-5 pb-5">
            <Timeline
              items={[...c.history].reverse().map((h, i) => ({
                id: `${h.at}-${i}`,
                title: COLLECTION_STATUS[h.status].label,
                meta: `${fmtDateTime(h.at)} · ${userName(db, h.by)}`,
                body: h.note,
                tone: h.status === 'received' ? 'green' : h.status === 'cancelled' ? 'red' : h.status === 'collected' ? 'amber' : 'neutral',
              }))}
            />
          </div>
        </Card>
      </div>
    </div>
  )
}
