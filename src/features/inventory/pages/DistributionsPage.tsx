import { useState } from 'react'
import { Link } from 'react-router-dom'
import { HandHeart } from 'lucide-react'
import type { ProductDistribution } from '@/types'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState, Stat, Toolbar } from '@/components/ui/Layout'
import { FilterSelect, SearchInput } from '@/components/ui/SearchInput'
import { useDatabase } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { LotLink, itemName, linkCls, userName } from '@/features/common/entities'
import { ACK_METHOD_LABELS } from '@/data/labels'
import { fmtDate } from '@/utils/dates'
import { fmtQty } from '@/utils/format'
import { matchesQuery } from '@/utils/text'
import { downloadCsv } from '@/utils/csv'

export function DistributionsPage() {
  const db = useDatabase()
  const openForm = useUi((s) => s.openForm)
  const [q, setQ] = useState('')
  const [programmeId, setProgrammeId] = useState('')
  const person = (d: ProductDistribution) => db.people.find((p) => p.id === d.personId)
  const rows = db.distributions.filter((d) => (!programmeId || d.programmeId === programmeId) && matchesQuery(q, d.ref, person(d)?.fullName, db.beneficiaryProfiles.find((b) => b.personId === d.personId)?.groupName, d.acknowledgement.receivedBy))
  const reached = new Set(db.distributions.map((d) => d.personId)).size
  const lines = (d: ProductDistribution) => d.lines.map((l) => `${fmtQty(l.quantity, db.items.find((i) => i.id === l.itemId)?.unit ?? '')} ${itemName(db, l.itemId)}`).join(', ')
  const exportCsv = () =>
    downloadCsv('griincom-distributions', rows, [
      { header: 'Reference', value: (d) => d.ref },
      { header: 'Date', value: (d) => d.date },
      { header: 'Beneficiary', value: (d) => person(d)?.fullName },
      { header: 'Beneficiary ID', value: (d) => db.beneficiaryProfiles.find((b) => b.personId === d.personId)?.ref },
      { header: 'Programme', value: (d) => db.programmes.find((p) => p.id === d.programmeId)?.name },
      { header: 'Products', value: lines },
      { header: 'Lots', value: (d) => d.lines.map((l) => db.lots.find((x) => x.id === l.lotId)?.code).join('; ') },
      { header: 'Acknowledgement', value: (d) => ACK_METHOD_LABELS[d.acknowledgement.method] },
      { header: 'Received by', value: (d) => d.acknowledgement.receivedBy },
      { header: 'Issued by', value: (d) => userName(db, d.issuedBy) },
    ])

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
        <Stat label="Distributions recorded" icon={HandHeart} value={db.distributions.length} sub="free programme support" />
        <Stat label="Beneficiaries reached" value={reached} sub={`of ${db.beneficiaryProfiles.length} registered`} tone="neutral" />
        <Stat label="Revenue" value="None" sub="distributions are never counted as sales" tone="neutral" />
      </div>
      <Card>
        <Toolbar>
          <SearchInput value={q} onChange={setQ} placeholder="Search beneficiary, group, reference…" className="sm:w-72" />
          <FilterSelect label="Programme" value={programmeId} onChange={setProgrammeId} options={[{ value: '', label: 'All programmes' }, ...db.programmes.map((p) => ({ value: p.id, label: p.name }))]} />
          <div className="flex gap-2 sm:ml-auto">
            <Button size="sm" onClick={exportCsv}>Export CSV</Button>
            <Button size="sm" variant="primary" icon={HandHeart} onClick={() => openForm('distribution', { programmeId: programmeId || undefined })}>Record distribution</Button>
          </div>
        </Toolbar>
        <DataTable<ProductDistribution>
          rows={rows}
          rowKey={(d) => d.id}
          initialSort={{ key: 'date', dir: 'desc' }}
          empty={<EmptyState compact icon={HandHeart} title="No distributions found" />}
          columns={[
            { key: 'date', header: 'Date', cell: (d) => <>{fmtDate(d.date)}<span className="block font-mono text-xs text-muted">{d.ref}</span></>, sortValue: (d) => d.date },
            { key: 'who', header: 'Beneficiary', cell: (d) => <Link to={`/people/${d.personId}`} className={linkCls}>{person(d)?.fullName}</Link>, sortValue: (d) => person(d)?.fullName },
            { key: 'prog', header: 'Programme', cell: (d) => db.programmes.find((p) => p.id === d.programmeId)?.name, hideBelow: 'lg' },
            { key: 'items', header: 'Products', cell: (d) => <>{lines(d)}<span className="block space-x-2 text-xs">{d.lines.map((l) => <LotLink key={l.id} db={db} id={l.lotId} />)}</span></> },
            { key: 'ack', header: 'Acknowledged', cell: (d) => <>{ACK_METHOD_LABELS[d.acknowledgement.method]}<span className="block text-xs text-muted">{d.acknowledgement.receivedBy}</span></>, hideBelow: 'xl' },
          ]}
          mobileCard={(d) => (
            <div>
              <div className="flex justify-between gap-2">
                <Link to={`/people/${d.personId}`} className="font-medium">{person(d)?.fullName}</Link>
                <span className="text-xs text-muted">{fmtDate(d.date)}</span>
              </div>
              <p className="text-xs text-muted">{lines(d)} · {db.programmes.find((p) => p.id === d.programmeId)?.name}</p>
            </div>
          )}
        />
      </Card>
    </div>
  )
}
