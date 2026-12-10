import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { Building2, Factory, Package, Recycle, Search, ShoppingCart, Truck, User, Boxes, type LucideIcon } from 'lucide-react'
import { useUi } from '@/store/uiStore'
import { useDatabase } from '@/store/hooks'
import { matchesQuery, fmtPhone } from '@/utils/text'
import { customerName } from '@/services/orders'
import { cn } from '@/utils/cn'

interface Result {
  id: string
  group: string
  icon: LucideIcon
  title: string
  sub: string
  to: string
}

export function GlobalSearch() {
  const open = useUi((s) => s.searchOpen)
  const setOpen = useUi((s) => s.setSearchOpen)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setOpen])

  if (!open) return null
  return createPortal(<SearchDialog onClose={() => setOpen(false)} />, document.body)
}

function SearchDialog({ onClose }: { onClose: () => void }) {
  const db = useDatabase()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [])

  const results = useMemo<Result[]>(() => {
    if (q.trim().length < 2) return []
    const out: Result[] = []
    for (const p of db.people) {
      const fp = db.farmerProfiles.find((f) => f.personId === p.id)
      const bp = db.beneficiaryProfiles.find((b) => b.personId === p.id)
      if (matchesQuery(q, p.fullName, p.phone, p.ref, fp?.ref, bp?.ref, bp?.groupName, p.village, p.subcounty))
        out.push({ id: p.id, group: 'People', icon: User, title: p.fullName, sub: `${fp?.ref ?? bp?.ref ?? p.ref} · ${fmtPhone(p.phone)} · ${p.subcounty}`, to: `/people/${p.id}` })
    }
    for (const o of db.organisations)
      if (matchesQuery(q, o.name, o.ref, o.phone, o.location)) out.push({ id: o.id, group: 'Organisations', icon: Building2, title: o.name, sub: `${o.ref} · ${o.location}`, to: `/people/organisations/${o.id}` })
    for (const s of db.wasteSources)
      if (matchesQuery(q, s.name, s.ref, s.contactName, s.contactPhone, s.location)) out.push({ id: s.id, group: 'Waste sources', icon: Recycle, title: s.name, sub: `${s.ref} · ${s.location}`, to: `/waste/sources/${s.id}` })
    for (const c of db.collections) {
      const s = db.wasteSources.find((x) => x.id === c.sourceId)
      if (matchesQuery(q, c.ref, s?.name)) out.push({ id: c.id, group: 'Collections', icon: Truck, title: c.ref, sub: `${s?.name} · ${c.status.replace('_', ' ')}`, to: `/waste/collections/${c.id}` })
    }
    for (const r of db.receptions) if (matchesQuery(q, r.ref, r.vehicleReg)) out.push({ id: r.id, group: 'Receptions', icon: Recycle, title: r.ref, sub: `${r.netKg} kg net · ${db.wasteSources.find((s) => s.id === r.sourceId)?.name}`, to: `/waste/receptions/${r.id}` })
    for (const b of db.batches) {
      const item = db.items.find((i) => i.id === b.primaryItemId)
      if (matchesQuery(q, b.ref, item?.name)) out.push({ id: b.id, group: 'Production batches', icon: Factory, title: b.ref, sub: `${item?.name} · ${b.status.replace('_', ' ')}`, to: `/production/batches/${b.id}` })
    }
    for (const o of db.orders)
      if (matchesQuery(q, o.ref, customerName(db, o.customer))) out.push({ id: o.id, group: 'Orders', icon: ShoppingCart, title: o.ref, sub: `${customerName(db, o.customer)} · ${o.status.replace('_', ' ')}`, to: `/inventory/orders/${o.id}` })
    for (const l of db.lots) {
      const item = db.items.find((i) => i.id === l.itemId)
      if (matchesQuery(q, l.code)) out.push({ id: l.id, group: 'Stock lots', icon: Boxes, title: l.code, sub: item?.name ?? '', to: `/inventory/lots/${l.id}` })
    }
    for (const i of db.items) if (matchesQuery(q, i.name, i.sku)) out.push({ id: i.id, group: 'Products & materials', icon: Package, title: i.name, sub: i.sku, to: `/inventory/items/${i.id}` })
    return out.slice(0, 40)
  }, [q, db])

  const go = (r: Result) => {
    navigate(r.to)
    onClose()
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose()
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => Math.min(a + 1, results.length - 1))
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(a - 1, 0))
    }
    if (e.key === 'Enter' && results[active]) go(results[active])
  }

  let lastGroup = ''
  return (
    <div className="fixed inset-0 z-[60]" onKeyDown={onKey}>
      <div className="absolute inset-0 animate-fade-in bg-brand-950/40" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label="Search" className="absolute inset-x-0 top-0 flex max-h-dvh animate-slide-up flex-col bg-surface pt-[env(safe-area-inset-top)] shadow-[var(--shadow-pop)] sm:inset-x-auto sm:top-[10vh] sm:left-1/2 sm:max-h-[75vh] sm:w-full sm:max-w-xl sm:-translate-x-1/2 sm:rounded-2xl">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-5 text-subtle" aria-hidden />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setActive(0)
            }}
            placeholder="Name, phone, reference (e.g. GRI-PRD), lot code…"
            className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-subtle"
            aria-label="Search everything"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="global-search-results"
          />
          <button type="button" onClick={onClose} className="h-9 rounded-md px-2 text-sm text-muted hover:bg-sunken">
            Close
          </button>
        </div>
        <div id="global-search-results" role="listbox" className="min-h-0 flex-1 overflow-y-auto p-2 scrollbar-thin">
          {q.trim().length < 2 ? (
            <p className="px-3 py-8 text-center text-sm text-muted">Search across every module — people, waste sources, collections, batches, orders and stock lots.</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted">Nothing matches “{q}”.</p>
          ) : (
            results.map((r, i) => {
              const header = r.group !== lastGroup ? r.group : null
              lastGroup = r.group
              return (
                <div key={`${r.group}-${r.id}`}>
                  {header && <p className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-wider text-subtle uppercase">{header}</p>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={i === active}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(r)}
                    className={cn('flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-2 text-left', i === active && 'bg-brand-50')}
                  >
                    <r.icon className="size-4 shrink-0 text-brand-700" aria-hidden />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{r.title}</span>
                      <span className="block truncate text-xs text-muted">{r.sub}</span>
                    </span>
                  </button>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
