import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Factory, Layers, Scale, Truck } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState, KeyValue, PageHeader, Stat, Toolbar } from '@/components/ui/Layout'
import { FilterSelect, SearchInput } from '@/components/ui/SearchInput'
import { Notice } from '@/components/ui/Field'
import { BackLink } from '@/components/layout/ModuleLayout'
import { useDatabase } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { allLotViews, rootOrigin } from '@/services/stock'
import { NotFound } from '@/features/common/NotFound'
import { MiniTable, RankBars } from '@/features/common/charts'
import { BatchLink, SourceLink, itemName, linkCls, userName } from '@/features/common/entities'
import { CONTAMINATION, LOT_STATUS, MOVEMENT_LABELS } from '@/data/labels'
import { daysBetween, fmtDate, fmtDateTime, nairobiDateKey } from '@/utils/dates'
import { fmtNumber, fmtPercent, fmtQty, fmtWeight } from '@/utils/format'
import { matchesQuery } from '@/utils/text'
import { downloadCsv } from '@/utils/csv'

export function ReceivePage() {
  const db = useDatabase()
  const navigate = useNavigate()
  const openForm = useUi((s) => s.openForm)
  const [params, setParams] = useSearchParams()
  const handled = useRef<string | null>(null)
  const [q, setQ] = useState('')
  const waiting = db.collections.filter((c) => c.status === 'collected').sort((a, b) => (a.actualDate ?? '').localeCompare(b.actualDate ?? ''))

  // Deep link from a notification or the walkthrough: /waste/receive?collection=<id>
  useEffect(() => {
    const cid = params.get('collection')
    if (!cid || handled.current === cid) return
    handled.current = cid
    const c = db.collections.find((x) => x.id === cid)
    if (c?.status === 'collected') openForm('reception', { collectionId: cid })
    setParams({}, { replace: true })
  }, [params, db.collections, openForm, setParams])

  const rows = db.receptions.filter((r) => matchesQuery(q, r.ref, db.wasteSources.find((s) => s.id === r.sourceId)?.name, r.vehicleReg))
  const exportCsv = () =>
    downloadCsv('griincom-receptions', rows, [
      { header: 'Reference', value: (r) => r.ref },
      { header: 'Received at', value: (r) => r.receivedAt },
      { header: 'Source', value: (r) => db.wasteSources.find((s) => s.id === r.sourceId)?.name },
      { header: 'Collection', value: (r) => db.collections.find((c) => c.id === r.collectionId)?.ref ?? 'Direct delivery' },
      { header: 'Waste category', value: (r) => itemName(db, r.wasteItemId) },
      { header: 'Vehicle', value: (r) => r.vehicleReg },
      { header: 'Gross kg', value: (r) => r.grossKg },
      { header: 'Tare kg', value: (r) => r.tareKg },
      { header: 'Net kg', value: (r) => r.netKg },
      { header: 'Accepted kg', value: (r) => r.acceptedKg },
      { header: 'Rejected kg', value: (r) => r.rejectedKg },
      { header: 'Contamination', value: (r) => CONTAMINATION[r.contamination].label },
      { header: 'Rejection reason', value: (r) => r.rejectionReason },
      { header: 'Lot', value: (r) => db.lots.find((l) => l.id === r.lotId)?.code },
      { header: 'Received by', value: (r) => userName(db, r.receivedBy) },
    ])

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Collected loads waiting to be weighed" description="Weigh each load and record how much is accepted. Only accepted weight becomes raw material stock." icon={<Truck className="size-4" />} />
        {waiting.length === 0 ? (
          <div className="flex flex-col gap-3 border-t border-line px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted">No collected loads are waiting. Direct deliveries can still be received.</p>
            <Button icon={Scale} onClick={() => openForm('reception')}>Receive a direct delivery</Button>
          </div>
        ) : (
          <ul className="grid gap-3 border-t border-line p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
            {waiting.map((c) => {
              const src = db.wasteSources.find((s) => s.id === c.sourceId)
              return (
                <li key={c.id} className="flex flex-col rounded-xl border border-amber-200 bg-amber-50/50 p-4">
                  <p className="font-medium">{src?.name}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {c.ref} · collected {c.actualDate ? fmtDate(c.actualDate) : '—'} · {c.team}
                  </p>
                  <p className="mt-2 text-sm">
                    {itemName(db, c.wasteItemId)} · {c.collectedQtyKg ? `about ${fmtNumber(c.collectedQtyKg)} kg (field estimate)` : 'not weighed in the field'}
                  </p>
                  <div className="mt-3 flex gap-2 pt-1">
                    <Button size="sm" variant="primary" icon={Scale} onClick={() => openForm('reception', { collectionId: c.id })}>Weigh & receive</Button>
                    <Button size="sm" variant="ghost" onClick={() => navigate(`/waste/collections/${c.id}`)}>Details</Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title="Reception register" description="Every weighbridge record, newest first" />
        <Toolbar>
          <SearchInput value={q} onChange={setQ} placeholder="Search reference, source, vehicle…" className="sm:w-80" />
          <div className="flex gap-2 sm:ml-auto">
            <Button size="sm" onClick={exportCsv}>Export CSV</Button>
            <Button size="sm" icon={Scale} onClick={() => openForm('reception')}>Direct delivery</Button>
          </div>
        </Toolbar>
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          onRowClick={(r) => navigate(`/waste/receptions/${r.id}`)}
          initialSort={{ key: 'at', dir: 'desc' }}
          empty={<EmptyState compact icon={Scale} title="No receptions found" />}
          columns={[
            { key: 'at', header: 'Received', cell: (r) => <><span>{fmtDate(r.receivedAt)}</span><span className="block font-mono text-xs text-muted">{r.ref}</span></>, sortValue: (r) => r.receivedAt },
            { key: 'src', header: 'Source', cell: (r) => <span className="font-medium">{db.wasteSources.find((s) => s.id === r.sourceId)?.name}</span>, sortValue: (r) => db.wasteSources.find((s) => s.id === r.sourceId)?.name },
            { key: 'net', header: 'Net', align: 'right', cell: (r) => <span className="tabular">{fmtNumber(r.netKg)} kg</span>, sortValue: (r) => r.netKg },
            { key: 'acc', header: 'Accepted', align: 'right', cell: (r) => <span className="font-medium tabular text-brand-800">{fmtNumber(r.acceptedKg)} kg</span>, sortValue: (r) => r.acceptedKg },
            { key: 'rej', header: 'Rejected', align: 'right', cell: (r) => <span className="tabular">{fmtNumber(r.rejectedKg)} kg</span>, sortValue: (r) => r.rejectedKg, hideBelow: 'lg' },
            { key: 'cont', header: 'Contamination', cell: (r) => <StatusBadge map={CONTAMINATION} value={r.contamination} />, sortValue: (r) => ['none', 'low', 'moderate', 'high'].indexOf(r.contamination), hideBelow: 'lg' },
            { key: 'lot', header: 'Lot created', cell: (r) => (r.lotId ? <span className="font-mono text-[13px]">{db.lots.find((l) => l.id === r.lotId)?.code}</span> : <span className="text-muted">None</span>), hideBelow: 'xl' },
          ]}
          mobileCard={(r) => (
            <div>
              <div className="flex justify-between gap-2">
                <p className="font-medium">{db.wasteSources.find((s) => s.id === r.sourceId)?.name}</p>
                <span className="text-sm font-medium tabular">{fmtNumber(r.acceptedKg)} kg</span>
              </div>
              <p className="text-xs text-muted">{r.ref} · {fmtDate(r.receivedAt)} · {fmtNumber(r.rejectedKg)} kg rejected</p>
            </div>
          )}
        />
      </Card>
    </div>
  )
}

export function ReceptionDetail() {
  const { id } = useParams()
  const db = useDatabase()
  const navigate = useNavigate()
  const openForm = useUi((s) => s.openForm)
  const r = db.receptions.find((x) => x.id === id)
  const lotView = useMemo(() => (r?.lotId ? allLotViews(db).find((v) => v.lot.id === r.lotId) : undefined), [db, r])
  if (!r) return <NotFound what="reception" />
  const collection = db.collections.find((c) => c.id === r.collectionId)
  const lot = db.lots.find((l) => l.id === r.lotId)
  const movements = db.movements.filter((m) => m.lotId === r.lotId || db.lots.some((l) => l.origin.kind === 'transfer' && l.origin.parentLotId === r.lotId && l.id === m.lotId)).sort((a, b) => a.at.localeCompare(b.at))
  const usedIn = [...new Set(movements.filter((m) => m.relatedType === 'batch').map((m) => m.relatedId))]

  return (
    <div className="space-y-6">
      <PageHeader
        back={<BackLink to="/waste/receive">Receive waste</BackLink>}
        eyebrow={r.ref}
        title={`${fmtWeight(r.acceptedKg)} accepted from ${db.wasteSources.find((s) => s.id === r.sourceId)?.name}`}
        description={`Weighed ${fmtDateTime(r.receivedAt)} by ${userName(db, r.receivedBy)}`}
        actions={lotView && lotView.available > 0 ? <Button variant="primary" icon={Factory} onClick={() => openForm('batch', { prefillLotId: lotView.lot.id })}>Use in production</Button> : undefined}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Net weight" value={fmtWeight(r.netKg)} sub={`${fmtNumber(r.grossKg)} gross − ${fmtNumber(r.tareKg)} tare`} />
        <Stat label="Accepted" value={fmtWeight(r.acceptedKg)} sub="became raw material stock" />
        <Stat label="Rejected" value={fmtWeight(r.rejectedKg)} sub={`${fmtPercent(r.netKg ? (r.rejectedKg / r.netKg) * 100 : 0)} of net`} tone={r.rejectedKg ? 'amber' : 'green'} />
        <Stat label="Still available" value={lotView ? fmtQty(lotView.available, 'kg') : '—'} sub={lot ? `in lot ${lot.code}` : 'no lot created'} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Weighbridge record" />
          <div className="px-5 pb-5">
            <KeyValue
              items={[
                { label: 'Source', value: <SourceLink db={db} id={r.sourceId} /> },
                { label: 'Collection', value: collection ? <Link className={linkCls} to={`/waste/collections/${collection.id}`}>{collection.ref}</Link> : 'Direct delivery' },
                { label: 'Waste category', value: itemName(db, r.wasteItemId) },
                { label: 'Vehicle', value: r.vehicleReg || '—' },
                { label: 'Contamination', value: <StatusBadge map={CONTAMINATION} value={r.contamination} /> },
                { label: 'Stored at', value: db.locations.find((l) => l.id === r.locationId)?.name },
                { label: 'Rejection reason', value: r.rejectionReason || '—', full: true },
                { label: 'Notes', value: r.notes || '—', full: true },
              ]}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Where this material went" description="Every ledger movement for the lot created from this load" />
          <div className="px-5 pb-5">
            {lot ? (
              <>
                <p className="mb-3 text-sm">
                  Lot <Link className={linkCls} to={`/inventory/lots/${lot.id}`}>{lot.code}</Link> <Badge tone={LOT_STATUS[lot.status].tone}>{LOT_STATUS[lot.status].label}</Badge>
                </p>
                <MiniTable
                  columns={['Date', 'Movement', 'Quantity (kg)', 'Related']}
                  rows={movements.map((m) => [fmtDate(m.at), MOVEMENT_LABELS[m.type].label, m.quantity, m.relatedType === 'batch' ? <BatchLink key={m.id} db={db} id={m.relatedId} /> : m.counterparty ?? '—'])}
                />
                {usedIn.length > 0 && <p className="mt-3 text-xs text-muted">Used in {usedIn.length} production batch{usedIn.length > 1 ? 'es' : ''}. Open a batch to follow the products made from it.</p>}
              </>
            ) : (
              <Notice tone="warning">The whole load was rejected, so no raw material lot was created.</Notice>
            )}
          </div>
        </Card>
      </div>
      <div className="no-print">
        <Button variant="ghost" onClick={() => navigate(-1)}>Back</Button>
      </div>
    </div>
  )
}

export function RawStockPage() {
  const db = useDatabase()
  const navigate = useNavigate()
  const openForm = useUi((s) => s.openForm)
  const [itemId, setItemId] = useState('')
  const [q, setQ] = useState('')
  const today = nairobiDateKey(new Date())
  const views = useMemo(() => allLotViews(db).filter((v) => (v.item.category === 'raw_waste' || v.item.category === 'raw_material') && v.onHand > 0), [db])
  const rows = views.filter((v) => (!itemId || v.item.id === itemId) && matchesQuery(q, v.lot.code, v.item.name, originName(v.lot.id)))
  function originName(lotId: string) {
    const o = rootOrigin(db, lotId)
    if (o.kind === 'reception') return db.wasteSources.find((s) => s.id === o.sourceId)?.name ?? ''
    if (o.kind === 'purchase') return o.supplier
    return ''
  }
  const byItem = useMemo(() => {
    const m = new Map<string, { name: string; qty: number; lots: number }>()
    for (const v of views) {
      if (v.item.unit !== 'kg') continue
      const e = m.get(v.item.id) ?? { name: v.item.name, qty: 0, lots: 0 }
      e.qty += v.available
      e.lots++
      m.set(v.item.id, e)
    }
    return [...m.entries()].sort((a, b) => b[1].qty - a[1].qty)
  }, [views])
  const totalWaste = views.filter((v) => v.item.category === 'raw_waste').reduce((s, v) => s + v.available, 0)
  const oldest = views.filter((v) => v.item.category === 'raw_waste').sort((a, b) => a.lot.receivedAt.localeCompare(b.lot.receivedAt))[0]

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
        <Stat label="Organic waste available" icon={Layers} value={fmtWeight(totalWaste)} sub={`${views.filter((v) => v.item.category === 'raw_waste').length} lots ready for production`} />
        <Stat label="Other raw materials" value={fmtWeight(views.filter((v) => v.item.category === 'raw_material' && v.item.unit === 'kg').reduce((s, v) => s + v.available, 0))} sub="bulking agents and additives (kg)" tone="neutral" />
        <Stat label="Oldest waste lot" value={oldest ? `${daysBetween(nairobiDateKey(oldest.lot.receivedAt), today)} days` : '—'} sub={oldest ? `${oldest.lot.code} · use first` : 'No waste in stock'} tone={oldest && daysBetween(nairobiDateKey(oldest.lot.receivedAt), today) > 7 ? 'amber' : 'green'} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="min-w-0">
          <Toolbar>
            <SearchInput value={q} onChange={setQ} placeholder="Search lot, material, source…" className="sm:w-72" />
            <FilterSelect label="Material" value={itemId} onChange={setItemId} options={[{ value: '', label: 'All materials' }, ...db.items.filter((i) => i.category === 'raw_waste' || i.category === 'raw_material').map((i) => ({ value: i.id, label: i.name }))]} />
            <Button size="sm" variant="primary" icon={Factory} className="sm:ml-auto" onClick={() => openForm('batch')}>Start a batch</Button>
          </Toolbar>
          <DataTable
            rows={rows}
            rowKey={(v) => v.lot.id}
            onRowClick={(v) => navigate(`/inventory/lots/${v.lot.id}`)}
            initialSort={{ key: 'age', dir: 'desc' }}
            empty={<EmptyState compact icon={Layers} title="No raw material in stock">Receive waste to create raw material lots.</EmptyState>}
            columns={[
              { key: 'lot', header: 'Lot', cell: (v) => <><span className="font-mono text-[13px]">{v.lot.code}</span><span className="block text-xs text-muted">{v.item.name}</span></>, sortValue: (v) => v.lot.code },
              { key: 'from', header: 'From', cell: (v) => originName(v.lot.id) || '—', sortValue: (v) => originName(v.lot.id) },
              { key: 'age', header: 'Age', cell: (v) => `${daysBetween(nairobiDateKey(v.lot.receivedAt), today)} d`, sortValue: (v) => daysBetween(nairobiDateKey(v.lot.receivedAt), today), hideBelow: 'lg' },
              { key: 'loc', header: 'Location', cell: (v) => db.locations.find((l) => l.id === v.lot.locationId)?.name, hideBelow: 'xl' },
              { key: 'avail', header: 'Available', align: 'right', cell: (v) => <span className="font-medium tabular">{fmtQty(v.available, v.item.unit)}</span>, sortValue: (v) => v.available },
              { key: 'use', header: <span className="sr-only">Use</span>, align: 'right', cell: (v) => (v.item.category === 'raw_waste' && v.available > 0 ? <span onClick={(e) => e.stopPropagation()}><Button size="sm" variant="ghost" onClick={() => openForm('batch', { prefillLotId: v.lot.id })}>Use</Button></span> : null) },
            ]}
            mobileCard={(v) => (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-[13px]">{v.lot.code}</p>
                  <p className="truncate text-xs text-muted">{v.item.name} · {originName(v.lot.id)} · {daysBetween(nairobiDateKey(v.lot.receivedAt), today)} days old</p>
                </div>
                <span className="shrink-0 font-medium tabular">{fmtQty(v.available, v.item.unit)}</span>
              </div>
            )}
          />
        </Card>
        <Card>
          <CardHeader title="Available by material" />
          <div className="px-4 pb-5 sm:px-5">
            <RankBars unit="kg" rows={byItem.map(([key, e]) => ({ key, label: e.name, value: Math.round(e.qty), sub: `${e.lots} lot${e.lots > 1 ? 's' : ''}` }))} />
          </div>
        </Card>
      </div>
    </div>
  )
}
