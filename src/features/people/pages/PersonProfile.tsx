import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { HandHeart, MessageSquarePlus, Pencil, Phone, Plus, ShoppingCart, Sprout } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { KeyValue, Stat, Tabs } from '@/components/ui/Layout'
import { Textarea } from '@/components/ui/Field'
import { Timeline } from '@/components/ui/Timeline'
import { Menu } from '@/components/ui/Menu'
import { BackLink } from '@/components/layout/ModuleLayout'
import { useDatabase, useTx } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { addFieldNote } from '@/services/people'
import { personHistory } from '@/services/analytics'
import { orderPaid, orderTotal } from '@/services/orders'
import { NotFound } from '@/features/common/NotFound'
import { MiniTable } from '@/features/common/charts'
import { activityLink } from '@/features/common/ActivityFeed'
import { LotLink, OrderLink, itemName, linkCls, userName } from '@/features/common/entities'
import { ACK_METHOD_LABELS, BENEFICIARY_CATEGORY_LABELS, ELIGIBILITY, GENDER_LABELS, ORDER_STATUS, PAYMENT_METHOD_LABELS, PAYMENT_STATUS } from '@/data/labels'
import { fmtDate, fmtDateTime, fmtRelative } from '@/utils/dates'
import { fmtKes, fmtQty, round } from '@/utils/format'
import { fmtPhone } from '@/utils/text'
import { RoleBadges } from './DirectoryPage'

type Tab = 'overview' | 'orders' | 'received' | 'notes' | 'activity'

export function PersonProfile() {
  const { id } = useParams()
  const db = useDatabase()
  const tx = useTx()
  const openForm = useUi((s) => s.openForm)
  const [tab, setTab] = useState<Tab>('overview')
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState<string>()
  const p = db.people.find((x) => x.id === id)
  const h = useMemo(() => (p ? personHistory(db, p) : null), [db, p])
  const bought = useMemo(() => {
    if (!h) return []
    const m = new Map<string, number>()
    for (const o of h.orders) for (const d of o.dispatches) for (const l of d.lines) {
      const line = o.lines.find((x) => x.id === l.lineId)
      if (line) m.set(line.itemId, round((m.get(line.itemId) ?? 0) + l.quantity))
    }
    return [...m.entries()]
  }, [h])
  const received = useMemo(() => {
    if (!h) return []
    const m = new Map<string, number>()
    for (const d of h.distributions) for (const l of d.lines) m.set(l.itemId, round((m.get(l.itemId) ?? 0) + l.quantity))
    return [...m.entries()]
  }, [h])
  if (!p || !h) return <NotFound what="person" />
  const fp = db.farmerProfiles.find((f) => f.personId === p.id)
  const bp = db.beneficiaryProfiles.find((b) => b.personId === p.id)
  const org = db.organisations.find((o) => o.id === p.organisationId)
  const openOrders = h.orders.filter((o) => !['completed', 'cancelled', 'draft'].includes(o.status))
  const addNote = () => {
    const r = tx((d, ctx) => addFieldNote(d, ctx, p.id, note), { onFieldErrors: (f) => setNoteError(f.text), success: 'Field note saved' })
    if (r.ok) setNote('')
  }

  return (
    <div className="space-y-6">
      <BackLink to="/people/directory">Directory</BackLink>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <Avatar name={p.fullName} size="xl" />
          <div className="min-w-0">
            <h1 className="text-[22px] font-semibold leading-tight sm:text-2xl">{p.fullName}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              <span className="font-mono">{p.ref}</span>
              {fp && <span className="font-mono">{fp.ref}</span>}
              {bp && <span className="font-mono">{bp.ref}</span>}
              <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1 hover:text-ink">
                <Phone className="size-3.5" aria-hidden /> {fmtPhone(p.phone)}
              </a>
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <RoleBadges person={p} />
              {p.status === 'inactive' && <Badge tone="red">Inactive</Badge>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 no-print">
          <Button icon={Pencil} onClick={() => openForm('editPerson', { personId: p.id })}>Edit</Button>
          {(!fp || !bp) && (
            <Menu
              trigger={({ toggle, ref, open }) => (
                <Button ref={ref} icon={Plus} onClick={toggle} aria-expanded={open} aria-haspopup="menu">Add role</Button>
              )}
              items={[
                ...(!fp ? [{ label: 'Register as farmer', description: 'Farm details on this same record', icon: Sprout, onSelect: () => openForm('addRole', { personId: p.id, role: 'farmer' }) }] : []),
                ...(!bp ? [{ label: 'Add as beneficiary', description: 'Enrol in a support programme', icon: HandHeart, onSelect: () => openForm('addRole', { personId: p.id, role: 'beneficiary' }) }] : []),
              ]}
            />
          )}
          {bp && <Button icon={HandHeart} onClick={() => openForm('distribution', { personId: p.id })}>Record distribution</Button>}
          <Button variant="primary" icon={ShoppingCart} onClick={() => openForm('order', { customerId: p.id })}>New order</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Purchases" value={fmtKes(h.purchaseValue)} sub={`${h.orders.filter((o) => o.status !== 'draft' && o.status !== 'cancelled').length} orders · ${openOrders.length} open`} />
        <Stat label="Paid (verified)" value={fmtKes(h.paidValue)} sub={`${h.payments.length} payment record${h.payments.length === 1 ? '' : 's'}`} />
        <Stat label="Products received" value={h.distributions.length} sub="free programme distributions" tone="neutral" />
        <Stat label="Field notes" value={h.notes.length} sub={h.notes[0] ? `latest ${fmtRelative(h.notes[0].at)}` : 'none yet'} tone="neutral" />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { key: 'overview', label: 'Profile' },
          { key: 'orders', label: 'Orders & payments', count: h.orders.length },
          { key: 'received', label: 'Products received', count: h.distributions.length },
          { key: 'notes', label: 'Field notes', count: h.notes.length },
          { key: 'activity', label: 'Activity', count: h.activity.length },
        ]}
      />

      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Personal details" />
            <div className="px-5 pb-5">
              <KeyValue
                items={[
                  { label: 'Phone', value: fmtPhone(p.phone) },
                  { label: 'Email', value: p.email || '—' },
                  { label: 'Gender', value: GENDER_LABELS[p.gender] },
                  { label: 'County', value: p.county },
                  { label: 'Sub-county', value: p.subcounty || '—' },
                  { label: 'Ward / village', value: [p.ward, p.village].filter(Boolean).join(' · ') || '—' },
                  { label: 'Registered', value: `${fmtDate(p.registrationDate)} · ${p.registrationSource}` },
                  { label: 'Registered by', value: userName(db, p.createdBy) },
                  { label: 'Organisation / group', value: org ? <Link to={`/people/organisations/${org.id}`} className={linkCls}>{org.name}</Link> : '—' },
                  { label: 'Data consent', value: p.consentGiven ? `Given${p.consentDate ? ` on ${fmtDate(p.consentDate)}` : ''}` : <Badge tone="amber">Not recorded</Badge> },
                  { label: 'Notes', value: p.notes || '—', full: true },
                ]}
              />
            </div>
          </Card>
          <div className="space-y-6">
            <Card>
              <CardHeader title="Farmer profile" icon={<Sprout className="size-4" />} />
              <div className="px-5 pb-5">
                {fp ? (
                  <KeyValue
                    items={[
                      { label: 'Farmer ID', value: <span className="font-mono">{fp.ref}</span> },
                      { label: 'Farm size', value: fp.farmSizeAcres ? `${fp.farmSizeAcres} acres` : '—' },
                      { label: 'Crops', value: fp.crops.join(', ') || '—', full: true },
                      { label: 'Livestock', value: fp.livestock.join(', ') || '—' },
                      { label: 'Farmer group', value: fp.farmerGroup || '—' },
                      { label: 'Interested in', value: fp.interests.join(', ') || '—', full: true },
                    ]}
                  />
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-muted">Not registered as a farmer.</p>
                    <Button size="sm" icon={Sprout} onClick={() => openForm('addRole', { personId: p.id, role: 'farmer' })}>Register as farmer</Button>
                  </div>
                )}
              </div>
            </Card>
            <Card>
              <CardHeader title="Beneficiary profile" icon={<HandHeart className="size-4" />} />
              <div className="px-5 pb-5">
                {bp ? (
                  <KeyValue
                    items={[
                      { label: 'Beneficiary ID', value: <span className="font-mono">{bp.ref}</span> },
                      { label: 'Eligibility', value: <StatusBadge map={ELIGIBILITY} value={bp.eligibility} /> },
                      { label: 'Category', value: BENEFICIARY_CATEGORY_LABELS[bp.category] },
                      { label: 'Group', value: bp.groupName ? `${bp.groupName}${bp.groupSize ? ` (${bp.groupSize} members)` : ''}` : '—' },
                      { label: 'Programmes', value: bp.programmeIds.map((pid) => db.programmes.find((x) => x.id === pid)?.name).join(', ') || '—', full: true },
                    ]}
                  />
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-muted">Not enrolled as a beneficiary.</p>
                    <Button size="sm" icon={HandHeart} onClick={() => openForm('addRole', { personId: p.id, role: 'beneficiary' })}>Add as beneficiary</Button>
                  </div>
                )}
              </div>
            </Card>
            <Card>
              <CardHeader title="Products bought & received" />
              <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
                <div>
                  <p className="mb-1.5 text-xs font-medium text-muted">Bought (dispatched)</p>
                  {bought.length ? bought.map(([itemId, q]) => <p key={itemId} className="text-sm">{fmtQty(q, db.items.find((i) => i.id === itemId)?.unit ?? '')} {itemName(db, itemId)}</p>) : <p className="text-sm text-muted">Nothing yet</p>}
                </div>
                <div>
                  <p className="mb-1.5 text-xs font-medium text-muted">Received free (programmes)</p>
                  {received.length ? received.map(([itemId, q]) => <p key={itemId} className="text-sm">{fmtQty(q, db.items.find((i) => i.id === itemId)?.unit ?? '')} {itemName(db, itemId)}</p>) : <p className="text-sm text-muted">Nothing yet</p>}
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-6">
          <Card>
            <CardHeader title="Orders" actions={<Button size="sm" variant="primary" icon={ShoppingCart} onClick={() => openForm('order', { customerId: p.id })}>New order</Button>} />
            <div className="px-5 pb-5">
              {h.orders.length ? (
                <MiniTable
                  columns={['Date', 'Order', 'Products', 'Status', 'Total', 'Paid']}
                  rows={h.orders.map((o) => [fmtDate(o.orderDate), <OrderLink key={o.id} db={db} id={o.id} />, o.lines.map((l) => `${fmtQty(l.quantity, db.items.find((i) => i.id === l.itemId)?.unit ?? '')} ${itemName(db, l.itemId)}`).join(', '), ORDER_STATUS[o.status].label, fmtKes(orderTotal(o)), fmtKes(orderPaid(db, o.id))])}
                />
              ) : (
                <p className="text-sm text-muted">No orders yet.</p>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Payments" description="Simulated — no real money is moved in this prototype" />
            <div className="px-5 pb-5">
              {h.payments.length ? (
                <MiniTable
                  columns={['Date', 'Reference', 'Order', 'Method', 'Status', 'Amount']}
                  rows={h.payments.map((x) => [fmtDate(x.at), <span key={x.id} className="font-mono text-xs">{x.transactionRef}</span>, <OrderLink key={`o${x.id}`} db={db} id={x.orderId} />, PAYMENT_METHOD_LABELS[x.method], PAYMENT_STATUS[x.status].label, fmtKes(x.amountKes)])}
                />
              ) : (
                <p className="text-sm text-muted">No payments recorded.</p>
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === 'received' && (
        <Card>
          <CardHeader title="Products received through programmes" description="Free distributions — no revenue recorded" actions={bp ? <Button size="sm" icon={HandHeart} onClick={() => openForm('distribution', { personId: p.id })}>Record distribution</Button> : undefined} />
          <div className="px-5 pb-5">
            {h.distributions.length ? (
              <MiniTable
                columns={['Date', 'Reference', 'Programme', 'Products', 'Lot', 'Acknowledged']}
                rows={h.distributions.map((d) => [
                  fmtDate(d.date),
                  d.ref,
                  db.programmes.find((x) => x.id === d.programmeId)?.name ?? '—',
                  d.lines.map((l) => `${fmtQty(l.quantity, db.items.find((i) => i.id === l.itemId)?.unit ?? '')} ${itemName(db, l.itemId)}`).join(', '),
                  <span key={d.id} className="space-x-1">{d.lines.map((l) => <LotLink key={l.id} db={db} id={l.lotId} />)}</span>,
                  `${ACK_METHOD_LABELS[d.acknowledgement.method]} · ${d.acknowledgement.receivedBy}`,
                ])}
              />
            ) : (
              <p className="text-sm text-muted">{bp ? 'No distributions yet.' : 'This person is not a beneficiary.'}</p>
            )}
          </div>
        </Card>
      )}

      {tab === 'notes' && (
        <Card>
          <CardHeader title="Field notes" description="Visit notes, advice given, follow-ups" />
          <div className="space-y-4 px-5 pb-5">
            <div className="space-y-2">
              <label htmlFor="field-note" className="text-sm font-medium">Add a note</label>
              <Textarea id="field-note" rows={3} value={note} invalid={!!noteError} onChange={(e) => { setNote(e.target.value); setNoteError(undefined) }} placeholder="e.g. Visited the farm; maize looking healthy after first top-dressing." />
              {noteError && <p className="text-xs font-medium text-danger-700">{noteError}</p>}
              <Button size="sm" variant="primary" icon={MessageSquarePlus} onClick={addNote}>Save note</Button>
            </div>
            <Timeline items={h.notes.map((n) => ({ id: n.id, title: n.text, meta: `${fmtDateTime(n.at)} · ${userName(db, n.by)}`, tone: 'neutral' as const }))} />
            {h.notes.length === 0 && <p className="text-sm text-muted">No notes yet.</p>}
          </div>
        </Card>
      )}

      {tab === 'activity' && (
        <Card>
          <CardHeader title="Activity timeline" description="Everything that has happened with this person, across all modules" />
          <div className="px-5 pb-5">
            {h.activity.length ? (
              <Timeline
                items={h.activity.map((a) => {
                  const to = activityLink(db, a)
                  return {
                    id: a.id,
                    title: to && to !== `/people/${p.id}` ? <Link to={to} className="hover:underline">{a.summary}</Link> : a.summary,
                    meta: `${fmtDateTime(a.at)} · ${userName(db, a.userId)}`,
                    tone: a.action.includes('distribution') ? ('blue' as const) : a.action.includes('order') || a.action.includes('payment') ? ('green' as const) : ('neutral' as const),
                  }
                })}
              />
            ) : (
              <p className="text-sm text-muted">No activity yet.</p>
            )}
          </div>
        </Card>
      )}
    </div>
  )
}
