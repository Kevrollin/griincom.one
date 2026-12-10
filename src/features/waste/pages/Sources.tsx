import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CalendarPlus, MapPin, Pencil, Plus, Power } from 'lucide-react'
import type { WasteSource } from '@/types'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState, KeyValue, PageHeader, Stat, Toolbar } from '@/components/ui/Layout'
import { FilterSelect, SearchInput } from '@/components/ui/SearchInput'
import { BackLink } from '@/components/layout/ModuleLayout'
import { useDatabase, useTx } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { setSourceStatus } from '@/services/waste'
import { wasteBySource } from '@/services/analytics'
import { rootOrigin } from '@/services/stock'
import { NotFound } from '@/features/common/NotFound'
import { MiniTable } from '@/features/common/charts'
import { BatchLink, itemName, linkCls } from '@/features/common/entities'
import { ARRANGEMENT_LABELS, BATCH_STATUS, COLLECTION_STATUS, CONTAMINATION, WASTE_SOURCE_TYPE_LABELS } from '@/data/labels'
import { fmtDate, fmtRelative } from '@/utils/dates'
import { fmtNumber, fmtPercent, fmtWeight } from '@/utils/format'
import { fmtPhone, matchesQuery } from '@/utils/text'
import { downloadCsv } from '@/utils/csv'

export function SourcesPage() {
  const db = useDatabase()
  const navigate = useNavigate()
  const openForm = useUi((s) => s.openForm)
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [status, setStatus] = useState('active')
  const perf = useMemo(() => new Map(wasteBySource(db).map((r) => [r.source.id, r])), [db])
  const rows = db.wasteSources.filter((s) => (!type || s.type === type) && (!status || s.status === status) && matchesQuery(q, s.name, s.ref, s.location, s.contactName, s.contactPhone))
  const exportCsv = () =>
    downloadCsv('griincom-waste-sources', rows, [
      { header: 'Reference', value: (s) => s.ref },
      { header: 'Name', value: (s) => s.name },
      { header: 'Type', value: (s) => WASTE_SOURCE_TYPE_LABELS[s.type] },
      { header: 'Location', value: (s) => s.location },
      { header: 'County', value: (s) => s.county },
      { header: 'Contact', value: (s) => s.contactName },
      { header: 'Phone', value: (s) => s.contactPhone },
      { header: 'Arrangement', value: (s) => ARRANGEMENT_LABELS[s.arrangement] },
      { header: 'Total net kg', value: (s) => perf.get(s.id)?.netKg },
      { header: 'Accepted kg', value: (s) => perf.get(s.id)?.acceptedKg },
      { header: 'Contamination %', value: (s) => perf.get(s.id)?.contaminationPct },
      { header: 'Status', value: (s) => s.status },
    ])

  return (
    <Card>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search name, area, contact…" className="sm:w-72" />
        <FilterSelect label="Type" value={type} onChange={setType} options={[{ value: '', label: 'All types' }, ...Object.entries(WASTE_SOURCE_TYPE_LABELS).map(([value, label]) => ({ value, label }))]} />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: '', label: 'All' }]} />
        <div className="flex gap-2 sm:ml-auto">
          <Button size="sm" onClick={exportCsv}>Export CSV</Button>
          <Button size="sm" variant="primary" icon={Plus} onClick={() => openForm('source')}>Add source</Button>
        </div>
      </Toolbar>
      <DataTable<WasteSource>
        rows={rows}
        rowKey={(s) => s.id}
        onRowClick={(s) => navigate(`/waste/sources/${s.id}`)}
        initialSort={{ key: 'net', dir: 'desc' }}
        empty={<EmptyState compact icon={MapPin} title="No sources match">Try another filter, or add a new waste source.</EmptyState>}
        columns={[
          { key: 'name', header: 'Source', cell: (s) => <><span className="font-medium">{s.name}</span><span className="block text-xs text-muted">{s.ref} · {s.location}</span></>, sortValue: (s) => s.name },
          { key: 'type', header: 'Type', cell: (s) => WASTE_SOURCE_TYPE_LABELS[s.type], sortValue: (s) => s.type, hideBelow: 'lg' },
          { key: 'arr', header: 'Collection', cell: (s) => ARRANGEMENT_LABELS[s.arrangement], hideBelow: 'xl' },
          { key: 'net', header: 'Received (net)', align: 'right', cell: (s) => <span className="tabular">{fmtWeight(perf.get(s.id)?.netKg ?? 0)}</span>, sortValue: (s) => perf.get(s.id)?.netKg ?? 0 },
          { key: 'cont', header: 'Rejected', align: 'right', cell: (s) => <span className="tabular">{fmtPercent(perf.get(s.id)?.contaminationPct ?? 0)}</span>, sortValue: (s) => perf.get(s.id)?.contaminationPct ?? 0, hideBelow: 'lg' },
          { key: 'last', header: 'Last received', cell: (s) => { const l = perf.get(s.id)?.lastReceived; return l ? fmtRelative(l) : '—' }, sortValue: (s) => perf.get(s.id)?.lastReceived ?? '' },
          { key: 'status', header: 'Status', cell: (s) => <Badge tone={s.status === 'active' ? 'green' : 'neutral'}>{s.status === 'active' ? 'Active' : 'Inactive'}</Badge> },
        ]}
        mobileCard={(s) => (
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium">{s.name}</p>
              {s.status !== 'active' && <Badge>Inactive</Badge>}
            </div>
            <p className="text-xs text-muted">{WASTE_SOURCE_TYPE_LABELS[s.type]} · {s.location} · {fmtWeight(perf.get(s.id)?.netKg ?? 0)} received</p>
          </div>
        )}
      />
    </Card>
  )
}

export function SourceDetail() {
  const { id } = useParams()
  const db = useDatabase()
  const tx = useTx()
  const openForm = useUi((s) => s.openForm)
  const askConfirm = useUi((s) => s.askConfirm)
  const s = db.wasteSources.find((x) => x.id === id)
  const perf = useMemo(() => (s ? wasteBySource(db).find((r) => r.source.id === s.id) : undefined), [db, s])
  const batches = useMemo(() => {
    if (!s) return []
    const ids = new Set<string>()
    for (const b of db.batches) if (b.inputs.some((i) => !i.returned && (() => { const o = rootOrigin(db, i.lotId); return o.kind === 'reception' && o.sourceId === s.id })())) ids.add(b.id)
    return db.batches.filter((b) => ids.has(b.id))
  }, [db, s])
  if (!s) return <NotFound what="waste source" />
  const org = db.organisations.find((o) => o.id === s.organisationId)
  const receptions = db.receptions.filter((r) => r.sourceId === s.id).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
  const collections = db.collections.filter((c) => c.sourceId === s.id).sort((a, b) => (b.actualDate ?? b.plannedDate).localeCompare(a.actualDate ?? a.plannedDate))
  const toggle = () =>
    askConfirm({
      title: s.status === 'active' ? `Deactivate ${s.name}?` : `Reactivate ${s.name}?`,
      body: s.status === 'active' ? 'It will no longer appear when scheduling collections. History is kept.' : 'It will be available for scheduling again.',
      confirmLabel: s.status === 'active' ? 'Deactivate' : 'Reactivate',
      tone: s.status === 'active' ? 'danger' : 'primary',
      onConfirm: () => tx((d, ctx) => setSourceStatus(d, ctx, s.id, s.status === 'active' ? 'inactive' : 'active'), { success: 'Source updated' }).ok,
    })

  return (
    <div className="space-y-6">
      <PageHeader
        back={<BackLink to="/waste/sources">Waste sources</BackLink>}
        eyebrow={s.ref}
        title={s.name}
        description={`${WASTE_SOURCE_TYPE_LABELS[s.type]} · ${s.location}, ${s.county}`}
        actions={
          <>
            <Button variant="ghost" icon={Power} onClick={toggle}>{s.status === 'active' ? 'Deactivate' : 'Reactivate'}</Button>
            <Button icon={Pencil} onClick={() => openForm('source', { sourceId: s.id })}>Edit</Button>
            {s.status === 'active' && <Button variant="primary" icon={CalendarPlus} onClick={() => openForm('collection', { sourceId: s.id })}>Schedule collection</Button>}
          </>
        }
      />
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total received (net)" value={fmtWeight(perf?.netKg ?? 0)} sub={`${perf?.receptions ?? 0} loads weighed`} />
        <Stat label="Accepted" value={fmtWeight(perf?.acceptedKg ?? 0)} sub="became raw material" />
        <Stat label="Rejected" value={fmtPercent(perf?.contaminationPct ?? 0)} sub={`${fmtWeight(perf?.rejectedKg ?? 0)} contaminated`} tone={(perf?.contaminationPct ?? 0) > 10 ? 'amber' : 'green'} />
        <Stat label="Used in production" value={batches.length} sub={`batch${batches.length === 1 ? '' : 'es'} traced to this source`} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Details" />
          <div className="px-5 pb-5">
            <KeyValue
              columns={1}
              items={[
                { label: 'Status', value: <Badge tone={s.status === 'active' ? 'green' : 'neutral'}>{s.status === 'active' ? 'Active' : 'Inactive'}</Badge> },
                { label: 'Contact', value: `${s.contactName} · ${fmtPhone(s.contactPhone)}` },
                { label: 'Collection arrangement', value: ARRANGEMENT_LABELS[s.arrangement] },
                { label: 'Main waste category', value: itemName(db, s.wasteItemId) },
                { label: 'Organisation record', value: org ? <Link className={linkCls} to={`/people/organisations/${org.id}`}>{org.name}</Link> : 'Household / individual' },
                { label: 'Notes', value: s.notes || '—' },
              ]}
            />
          </div>
        </Card>
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Receptions" description="Every load weighed at the facility from this source" />
            <div className="px-5 pb-5">
              {receptions.length ? (
                <MiniTable
                  columns={['Date', 'Reference', 'Net (kg)', 'Accepted (kg)', 'Rejected (kg)', 'Contamination']}
                  rows={receptions.map((r) => [
                    fmtDate(r.receivedAt),
                    <Link key={r.id} className={linkCls} to={`/waste/receptions/${r.id}`}>{r.ref}</Link>,
                    r.netKg,
                    r.acceptedKg,
                    r.rejectedKg,
                    CONTAMINATION[r.contamination].label,
                  ])}
                />
              ) : (
                <p className="text-sm text-muted">Nothing received from this source yet.</p>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Collections" />
            <div className="px-5 pb-5">
              {collections.length ? (
                <MiniTable
                  columns={['Date', 'Reference', 'Team', 'Status']}
                  rows={collections.map((c) => [fmtDate(c.actualDate ?? c.plannedDate), <Link key={c.id} className={linkCls} to={`/waste/collections/${c.id}`}>{c.ref}</Link>, c.team || '—', COLLECTION_STATUS[c.status].label])}
                />
              ) : (
                <p className="text-sm text-muted">No collections yet.</p>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Production batches using this waste" description="Forward traceability: where this source’s material went" />
            <div className="px-5 pb-5">
              {batches.length ? (
                <MiniTable
                  columns={['Batch', 'Product', 'Started', 'Status']}
                  rows={batches.map((b) => [<BatchLink key={b.id} db={db} id={b.id} />, itemName(db, b.primaryItemId), fmtDate(b.startedAt ?? b.startDate), BATCH_STATUS[b.status].label])}
                />
              ) : (
                <p className="text-sm text-muted">No production has used material from this source yet.</p>
              )}
            </div>
          </Card>
          <p className="text-xs text-muted">
            Figures are totals of all recorded receptions. {perf?.lastReceived ? `Last load received ${fmtRelative(perf.lastReceived)}.` : ''} Average load {fmtNumber(perf && perf.receptions ? perf.netKg / perf.receptions : 0, 0)} kg.
          </p>
        </div>
      </div>
    </div>
  )
}

