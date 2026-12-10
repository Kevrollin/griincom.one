import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Building2, Pencil, Plus, ShoppingCart } from 'lucide-react'
import type { Organisation, OrganisationRelationship } from '@/types'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState, KeyValue, PageHeader, Stat, Toolbar } from '@/components/ui/Layout'
import { FilterSelect, SearchInput } from '@/components/ui/SearchInput'
import { BackLink } from '@/components/layout/ModuleLayout'
import { useDatabase } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { orderPaid, orderTotal } from '@/services/orders'
import { NotFound } from '@/features/common/NotFound'
import { MiniTable } from '@/features/common/charts'
import { OrderLink, itemName, linkCls } from '@/features/common/entities'
import { ORDER_STATUS, ORG_TYPE_LABELS } from '@/data/labels'
import { fmtDate } from '@/utils/dates'
import { fmtKes, fmtWeight } from '@/utils/format'
import { fmtPhone, matchesQuery } from '@/utils/text'

export const RELATIONSHIP_LABELS: Record<OrganisationRelationship, string> = {
  waste_supplier: 'Waste supplier',
  customer: 'Customer',
  partner: 'Partner',
  beneficiary_group: 'Beneficiary group',
}
const relTone = { waste_supplier: 'amber', customer: 'blue', partner: 'teal', beneficiary_group: 'violet' } as const

function Relationships({ org }: { org: Organisation }) {
  return (
    <span className="flex flex-wrap gap-1">
      {org.relationships.map((r) => <Badge key={r} dot={false} tone={relTone[r]}>{RELATIONSHIP_LABELS[r]}</Badge>)}
    </span>
  )
}

export function OrganisationsPage() {
  const db = useDatabase()
  const navigate = useNavigate()
  const openForm = useUi((s) => s.openForm)
  const [q, setQ] = useState('')
  const [rel, setRel] = useState('')
  const rows = db.organisations.filter((o) => (!rel || o.relationships.includes(rel as OrganisationRelationship)) && matchesQuery(q, o.name, o.ref, o.location, o.phone))
  return (
    <Card>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search organisations…" className="sm:w-72" />
        <FilterSelect label="Relationship" value={rel} onChange={setRel} options={[{ value: '', label: 'All relationships' }, ...Object.entries(RELATIONSHIP_LABELS).map(([value, label]) => ({ value, label }))]} />
        <Button size="sm" variant="primary" icon={Plus} className="sm:ml-auto" onClick={() => openForm('organisation')}>Add organisation</Button>
      </Toolbar>
      <p className="px-4 pt-3 text-xs text-muted sm:px-5">Organisations are shared: a hotel that supplies waste and also buys fertilizer is one record.</p>
      <DataTable<Organisation>
        rows={rows}
        rowKey={(o) => o.id}
        onRowClick={(o) => navigate(`/people/organisations/${o.id}`)}
        initialSort={{ key: 'name', dir: 'asc' }}
        empty={<EmptyState compact icon={Building2} title="No organisations match" />}
        columns={[
          { key: 'name', header: 'Organisation', cell: (o) => <><span className="font-medium">{o.name}</span><span className="block font-mono text-xs text-muted">{o.ref}</span></>, sortValue: (o) => o.name },
          { key: 'type', header: 'Type', cell: (o) => ORG_TYPE_LABELS[o.type], sortValue: (o) => o.type, hideBelow: 'lg' },
          { key: 'loc', header: 'Location', cell: (o) => o.location, sortValue: (o) => o.location },
          { key: 'rel', header: 'Relationship', cell: (o) => <Relationships org={o} /> },
          { key: 'status', header: 'Status', cell: (o) => <Badge tone={o.status === 'active' ? 'green' : 'neutral'}>{o.status === 'active' ? 'Active' : 'Inactive'}</Badge>, hideBelow: 'xl' },
        ]}
        mobileCard={(o) => (
          <div>
            <p className="font-medium">{o.name}</p>
            <p className="text-xs text-muted">{ORG_TYPE_LABELS[o.type]} · {o.location}</p>
            <div className="mt-1"><Relationships org={o} /></div>
          </div>
        )}
      />
    </Card>
  )
}

export function OrganisationDetail() {
  const { id } = useParams()
  const db = useDatabase()
  const openForm = useUi((s) => s.openForm)
  const o = db.organisations.find((x) => x.id === id)
  if (!o) return <NotFound what="organisation" />
  const sources = db.wasteSources.filter((s) => s.organisationId === o.id)
  const received = db.receptions.filter((r) => sources.some((s) => s.id === r.sourceId))
  const orders = db.orders.filter((x) => x.customer.kind === 'organisation' && x.customer.id === o.id).sort((a, b) => b.orderDate.localeCompare(a.orderDate))
  const people = db.people.filter((p) => p.organisationId === o.id)
  const value = orders.filter((x) => x.status !== 'cancelled' && x.status !== 'draft').reduce((s, x) => s + orderTotal(x), 0)
  return (
    <div className="space-y-6">
      <PageHeader
        back={<BackLink to="/people/organisations">Organisations</BackLink>}
        eyebrow={o.ref}
        title={o.name}
        description={`${ORG_TYPE_LABELS[o.type]} · ${o.location}${o.county ? `, ${o.county}` : ''}`}
        actions={
          <>
            <Button icon={Pencil} onClick={() => openForm('organisation', { organisationId: o.id })}>Edit</Button>
            <Button variant="primary" icon={ShoppingCart} onClick={() => openForm('order', { organisationId: o.id })}>New order</Button>
          </>
        }
      />
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
        <Stat label="Waste supplied" value={fmtWeight(received.reduce((s, r) => s + r.acceptedKg, 0))} sub={`${received.length} loads from ${sources.length} source${sources.length === 1 ? '' : 's'}`} />
        <Stat label="Purchases" value={fmtKes(value)} sub={`${orders.length} order${orders.length === 1 ? '' : 's'}`} />
        <Stat label="Linked people" value={people.length} sub="contacts and members" tone="neutral" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Details" />
          <div className="px-5 pb-5">
            <KeyValue
              columns={1}
              items={[
                { label: 'Relationship', value: <Relationships org={o} /> },
                { label: 'Phone', value: o.phone ? fmtPhone(o.phone) : '—' },
                { label: 'Email', value: o.email || '—' },
                { label: 'Notes', value: o.notes || '—' },
                { label: 'Linked people', value: people.length ? people.map((p) => <Link key={p.id} to={`/people/${p.id}`} className={`${linkCls} block`}>{p.fullName}</Link>) : '—' },
              ]}
            />
          </div>
        </Card>
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Waste sources" />
            <div className="px-5 pb-5">
              {sources.length ? (
                <MiniTable columns={['Source', 'Location', 'Main waste', 'Accepted']} rows={sources.map((s) => [<Link key={s.id} to={`/waste/sources/${s.id}`} className={linkCls}>{s.name}</Link>, s.location, itemName(db, s.wasteItemId), fmtWeight(received.filter((r) => r.sourceId === s.id).reduce((a, r) => a + r.acceptedKg, 0))])} />
              ) : (
                <p className="text-sm text-muted">Not a waste supplier.</p>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Orders" />
            <div className="px-5 pb-5">
              {orders.length ? (
                <MiniTable columns={['Date', 'Order', 'Status', 'Total', 'Paid']} rows={orders.map((x) => [fmtDate(x.orderDate), <OrderLink key={x.id} db={db} id={x.id} />, ORDER_STATUS[x.status].label, fmtKes(orderTotal(x)), fmtKes(orderPaid(db, x.id))])} />
              ) : (
                <p className="text-sm text-muted">No orders yet.</p>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
