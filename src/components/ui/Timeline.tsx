import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

export interface TimelineItem {
  id: string
  title: ReactNode
  meta?: ReactNode
  body?: ReactNode
  icon?: ReactNode
  tone?: 'green' | 'amber' | 'neutral' | 'red' | 'blue'
}

export function Timeline({ items }: { items: TimelineItem[] }) {
  const tone = { green: 'bg-brand-50 text-brand-700 ring-brand-100', amber: 'bg-amber-50 text-amber-700 ring-amber-100', neutral: 'bg-sunken text-muted ring-line', red: 'bg-danger-50 text-danger-600 ring-danger-100', blue: 'bg-info-50 text-info-600 ring-info-100' }
  return (
    <ol className="relative">
      {items.map((it, i) => (
        <li key={it.id} className="relative flex gap-3 pb-5 last:pb-0">
          {i < items.length - 1 && <span className="absolute top-8 bottom-0 left-[15px] w-px bg-line" aria-hidden />}
          <span className={cn('relative z-[1] grid size-8 shrink-0 place-items-center rounded-full ring-4 ring-surface', tone[it.tone ?? 'neutral'])}>{it.icon}</span>
          <div className="min-w-0 flex-1 pt-1">
            <div className="text-sm leading-5 text-ink">{it.title}</div>
            {it.meta && <div className="mt-0.5 text-xs text-muted">{it.meta}</div>}
            {it.body && <div className="mt-1.5 text-sm text-ink-2">{it.body}</div>}
          </div>
        </li>
      ))}
    </ol>
  )
}
