import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Package, Leaf, Recycle, FlaskConical, Box } from 'lucide-react'
import type { CustomerRef, Database, ID, Item } from '@/types'
import { cn } from '@/utils/cn'
import { fmtQty } from '@/utils/format'
import { fmtPhone } from '@/utils/text'
import { fmtDate } from '@/utils/dates'
import type { ComboOption } from '@/components/ui/Combobox'
import { allLotViews, rootOrigin, type LotView } from '@/services/stock'
import { ITEM_CATEGORY_LABELS, LOT_STATUS } from '@/data/labels'

export const linkCls = 'font-medium text-brand-800 underline-offset-2 hover:underline'

export function ProductThumb({ item, size = 'md', className }: { item?: Item; size?: 'sm' | 'md' | 'lg' | 'xl'; className?: string }) {
  const sz = { sm: 'size-8', md: 'size-10', lg: 'size-14', xl: 'size-24' }[size]
  const img = item?.product?.image
  if (img) {
    return <img src={img} alt="" loading="lazy" decoding="async" className={cn(sz, 'shrink-0 rounded-lg border border-line bg-sunken object-cover', className)} />
  }
  const Icon = !item ? Box : item.category === 'raw_waste' ? Recycle : item.category === 'raw_material' ? FlaskConical : item.category === 'finished' ? Leaf : Package
  const tone = item?.category === 'raw_waste' ? 'bg-amber-50 text-amber-700' : item?.category === 'finished' ? 'bg-brand-50 text-brand-700' : 'bg-sunken text-muted'
  return (
    <span className={cn(sz, 'grid shrink-0 place-items-center rounded-lg', tone, className)} aria-hidden>
      <Icon className={size === 'sm' ? 'size-4' : 'size-5'} />
    </span>
  )
}

export function userName(db: Database, id?: ID): string {
  return db.users.find((u) => u.id === id)?.name ?? '—'
}

export function itemName(db: Database, id?: ID): string {
  return db.items.find((i) => i.id === id)?.name ?? '—'
}

export function PersonLink({ db, id, children }: { db: Database; id: ID; children?: ReactNode }) {
  const p = db.people.find((x) => x.id === id)
  if (!p) return <span>—</span>
  return (
    <Link to={`/people/${p.id}`} className={linkCls}>
      {children ?? p.fullName}
    </Link>
  )
}

export function CustomerLink({ db, customer }: { db: Database; customer: CustomerRef }) {
  if (customer.kind === 'person') return <PersonLink db={db} id={customer.id} />
  const o = db.organisations.find((x) => x.id === customer.id)
  return o ? (
    <Link to={`/people/organisations/${o.id}`} className={linkCls}>
      {o.name}
    </Link>
  ) : (
    <span>—</span>
  )
}

export function SourceLink({ db, id }: { db: Database; id?: ID }) {
  const s = db.wasteSources.find((x) => x.id === id)
  if (!s) return <span>—</span>
  return (
    <Link to={`/waste/sources/${s.id}`} className={linkCls}>
      {s.name}
    </Link>
  )
}

export function LotLink({ db, id }: { db: Database; id?: ID }) {
  const l = db.lots.find((x) => x.id === id)
  if (!l) return <span>—</span>
  return (
    <Link to={`/inventory/lots/${l.id}`} className={cn(linkCls, 'font-mono text-[13px]')}>
      {l.code}
    </Link>
  )
}

export function BatchLink({ db, id }: { db: Database; id?: ID }) {
  const b = db.batches.find((x) => x.id === id)
  if (!b) return <span>—</span>
  return (
    <Link to={`/production/batches/${b.id}`} className={cn(linkCls, 'font-mono text-[13px]')}>
      {b.ref}
    </Link>
  )
}

export function OrderLink({ db, id }: { db: Database; id?: ID }) {
  const o = db.orders.find((x) => x.id === id)
  if (!o) return <span>—</span>
  return (
    <Link to={`/inventory/orders/${o.id}`} className={cn(linkCls, 'font-mono text-[13px]')}>
      {o.ref}
    </Link>
  )
}

export function Ref({ children }: { children: ReactNode }) {
  return <span className="font-mono text-[13px] text-ink-2">{children}</span>
}

export function Qty({ value, unit, className }: { value: number; unit: string; className?: string }) {
  return <span className={cn('tabular whitespace-nowrap', className)}>{fmtQty(value, unit)}</span>
}

/** Where did this lot come from? Human-readable. */
export function lotOriginLabel(db: Database, lotId: ID): string {
  const o = rootOrigin(db, lotId)
  if (o.kind === 'reception') {
    const r = db.receptions.find((x) => x.id === o.receptionId)
    const s = db.wasteSources.find((x) => x.id === o.sourceId)
    return `${s?.name ?? 'Source'} · ${r?.ref ?? ''}`
  }
  if (o.kind === 'production') return `Batch ${db.batches.find((b) => b.id === o.batchId)?.ref ?? ''}`
  if (o.kind === 'purchase') return `${o.supplier}${o.reference ? ` · ${o.reference}` : ''}`
  if (o.kind === 'opening') return o.note
  return 'Transfer'
}

// ─── Option builders for pickers ────────────────────────────────────────────

export function personOptions(db: Database, filter?: (personId: ID) => boolean): ComboOption[] {
  return db.people
    .filter((p) => p.status === 'active' && (!filter || filter(p.id)))
    .sort((a, b) => a.fullName.localeCompare(b.fullName))
    .map((p) => {
      const fp = db.farmerProfiles.find((f) => f.personId === p.id)
      const bp = db.beneficiaryProfiles.find((b) => b.personId === p.id)
      const roles = p.roles.map((r) => r[0].toUpperCase() + r.slice(1)).join(' · ')
      return {
        value: p.id,
        label: p.fullName,
        keywords: `${p.phone} ${p.ref} ${fp?.ref ?? ''} ${bp?.ref ?? ''} ${bp?.groupName ?? ''} ${p.subcounty} ${p.village}`,
        description: `${fmtPhone(p.phone)} · ${p.subcounty || p.county} · ${roles}${bp?.groupName ? ` · ${bp.groupName}` : ''}`,
      }
    })
}

export function lotOptions(db: Database, opts: { categories?: Item['category'][]; itemId?: ID; views?: LotView[]; excludeIds?: ID[] } = {}): ComboOption[] {
  const views = (opts.views ?? allLotViews(db)).filter(
    (v) => v.available > 0 && (!opts.categories || opts.categories.includes(v.item.category)) && (!opts.itemId || v.item.id === opts.itemId) && !opts.excludeIds?.includes(v.lot.id),
  )
  return views
    .sort((a, b) => a.lot.receivedAt.localeCompare(b.lot.receivedAt))
    .map((v) => ({
      value: v.lot.id,
      label: `${v.lot.code} — ${v.item.name}`,
      keywords: `${v.item.name} ${lotOriginLabel(db, v.lot.id)} ${ITEM_CATEGORY_LABELS[v.item.category]}`,
      description: `${fmtQty(v.available, v.item.unit)} available · ${lotOriginLabel(db, v.lot.id)} · received ${fmtDate(v.lot.receivedAt)}${v.lot.status !== 'available' ? ` · ${LOT_STATUS[v.lot.status].label}` : ''}`,
    }))
}
