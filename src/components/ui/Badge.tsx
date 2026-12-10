import type { ReactNode } from 'react'
import type { Tone } from '@/data/labels'
import { cn } from '@/utils/cn'

const tones: Record<Tone, string> = {
  neutral: 'bg-sunken text-ink-2 ring-line-strong',
  green: 'bg-brand-50 text-brand-800 ring-brand-200',
  blue: 'bg-info-50 text-info-700 ring-info-100',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-danger-50 text-danger-700 ring-danger-100',
  violet: 'bg-violet-50 text-violet-700 ring-violet-100',
  teal: 'bg-teal-50 text-teal-700 ring-teal-100',
}

const dots: Record<Tone, string> = {
  neutral: 'bg-subtle',
  green: 'bg-brand-600',
  blue: 'bg-info-600',
  amber: 'bg-amber-600',
  red: 'bg-danger-600',
  violet: 'bg-violet-600',
  teal: 'bg-teal-600',
}

export function Badge({ tone = 'neutral', children, dot = true, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap', tones[tone], className)}>
      {dot && <span className={cn('size-1.5 shrink-0 rounded-full', dots[tone])} aria-hidden />}
      <span className="truncate">{children}</span>
    </span>
  )
}

export function StatusBadge<K extends string>({ map, value }: { map: Record<K, { label: string; tone: Tone }>; value: K }) {
  const s = map[value]
  if (!s) return <Badge>{value}</Badge>
  return <Badge tone={s.tone}>{s.label}</Badge>
}

export function Tag({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center rounded-md bg-sunken px-2 py-0.5 text-xs text-ink-2', className)}>{children}</span>
}
