import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/utils/cn'

export function PageHeader({ title, description, actions, eyebrow, back }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode; back?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {back}
        {eyebrow && <p className="mb-1 text-xs font-semibold tracking-wider text-brand-700 uppercase">{eyebrow}</p>}
        <h1 className="text-[22px] font-semibold leading-tight sm:text-2xl">{title}</h1>
        {description && <p className="mt-1.5 max-w-3xl text-sm leading-6 text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 no-print">{actions}</div>}
    </div>
  )
}

export interface TabItem {
  to: string
  label: string
  icon?: LucideIcon
  end?: boolean
  count?: number
}

/** Section navigation — scrolls horizontally on phones instead of wrapping. */
export function NavTabs({ items }: { items: TabItem[] }) {
  return (
    <nav aria-label="Section" className="-mx-4 mb-5 border-b border-line px-4 sm:mx-0 sm:px-0 no-print">
      <ul className="no-scrollbar -mb-px flex gap-1 overflow-x-auto">
        {items.map((t) => (
          <li key={t.to} className="shrink-0">
            <NavLink
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                cn(
                  'flex h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors',
                  isActive ? 'border-brand-600 text-brand-800' : 'border-transparent text-muted hover:border-line-strong hover:text-ink',
                )
              }
            >
              {t.icon && <t.icon className="size-4" aria-hidden />}
              {t.label}
              {t.count !== undefined && t.count > 0 && <span className="rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800 tabular">{t.count}</span>}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export function Tabs<K extends string>({ value, onChange, items, className }: { value: K; onChange: (k: K) => void; items: { key: K; label: string; count?: number }[]; className?: string }) {
  return (
    <div role="tablist" className={cn('no-scrollbar -mb-px flex gap-1 overflow-x-auto border-b border-line', className)}>
      {items.map((t) => (
        <button
          key={t.key}
          role="tab"
          type="button"
          aria-selected={value === t.key}
          onClick={() => onChange(t.key)}
          className={cn(
            'flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap',
            value === t.key ? 'border-brand-600 text-brand-800' : 'border-transparent text-muted hover:text-ink',
          )}
        >
          {t.label}
          {t.count !== undefined && <span className="rounded-full bg-sunken px-1.5 text-[11px] font-semibold text-ink-2 tabular">{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

/** `short` is shown on phones (e.g. "30d" for "30 days"); the full label stays the accessible name. */
export function Segmented<K extends string>({ value, onChange, items, label }: { value: K; onChange: (k: K) => void; items: { key: K; label: string; short?: string }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-lg border border-line-strong bg-surface p-0.5 scrollbar-thin">
      {items.map((i) => (
        <button
          key={i.key}
          type="button"
          role="radio"
          aria-checked={value === i.key}
          aria-label={i.short ? i.label : undefined}
          onClick={() => onChange(i.key)}
          className={cn('h-9 shrink-0 rounded-md px-3 text-sm font-medium whitespace-nowrap', value === i.key ? 'bg-brand-700 text-white shadow-sm' : 'text-muted hover:text-ink')}
        >
          {i.short ? (
            <>
              <span className="sm:hidden" aria-hidden>{i.short}</span>
              <span className="hidden sm:inline" aria-hidden>{i.label}</span>
            </>
          ) : (
            i.label
          )}
        </button>
      ))}
    </div>
  )
}

export function Stat({ label, value, sub, icon: Icon, tone = 'green', to, className }: { label: string; value: ReactNode; sub?: ReactNode; icon?: LucideIcon; tone?: 'green' | 'amber' | 'neutral' | 'red'; to?: string; className?: string }) {
  const toneCls = { green: 'bg-brand-50 text-brand-700', amber: 'bg-amber-50 text-amber-700', neutral: 'bg-sunken text-ink-2', red: 'bg-danger-50 text-danger-600' }[tone]
  const inner = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        {Icon && (
          <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', toneCls)}>
            <Icon className="size-4" aria-hidden />
          </span>
        )}
      </div>
      <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink tabular">{value}</p>
      {sub && <p className="mt-1 text-xs leading-5 text-muted">{sub}</p>}
    </>
  )
  const cls = cn('card block p-4 transition-colors', to && 'hover:border-brand-200 hover:bg-brand-50/30', className)
  return to ? (
    <NavLink to={to} className={cls}>
      {inner}
    </NavLink>
  ) : (
    <div className={cls}>{inner}</div>
  )
}

export function EmptyState({ icon: Icon, title, children, action, compact }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode; compact?: boolean }) {
  return (
    <div className={cn('flex flex-col items-center text-center', compact ? 'px-4 py-8' : 'px-6 py-14')}>
      <span className="grid size-12 place-items-center rounded-full bg-brand-50 text-brand-700">
        <Icon className="size-6" aria-hidden />
      </span>
      <p className="mt-3 font-display text-base font-semibold">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm leading-6 text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function KeyValue({ items, columns = 2 }: { items: { label: string; value: ReactNode; full?: boolean }[]; columns?: 1 | 2 | 3 }) {
  const cols = { 1: 'sm:grid-cols-1', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3' }[columns]
  return (
    <dl className={cn('grid grid-cols-1 gap-x-6 gap-y-3.5', cols)}>
      {items.map((i) => (
        <div key={i.label} className={cn('min-w-0', i.full && 'sm:col-span-full')}>
          <dt className="text-xs font-medium text-muted">{i.label}</dt>
          <dd className="mt-0.5 text-sm text-ink break-words">{i.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-col gap-2 border-b border-line px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:px-5', className)}>{children}</div>
}

export function Progress({ value, max, tone = 'green', label }: { value: number; max: number; tone?: 'green' | 'amber' | 'red'; label?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  const bar = { green: 'bg-brand-600', amber: 'bg-amber-500', red: 'bg-danger-600' }[tone]
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={cn('h-full rounded-full transition-[width]', bar)} style={{ width: `${pct}%` }} />
    </div>
  )
}
