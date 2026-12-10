import { initials } from '@/utils/format'
import { cn } from '@/utils/cn'

const palette = ['bg-brand-100 text-brand-800', 'bg-amber-100 text-amber-800', 'bg-teal-100 text-teal-700', 'bg-violet-100 text-violet-700', 'bg-info-100 text-info-700']

export function Avatar({ name, size = 'md', className }: { name: string; size?: 'sm' | 'md' | 'lg' | 'xl'; className?: string }) {
  const idx = [...name].reduce((s, c) => s + c.charCodeAt(0), 0) % palette.length
  const sz = { sm: 'size-7 text-[11px]', md: 'size-9 text-xs', lg: 'size-12 text-sm', xl: 'size-16 text-lg' }[size]
  return (
    <span className={cn('inline-grid shrink-0 place-items-center rounded-full font-semibold', palette[idx], sz, className)} aria-hidden>
      {initials(name)}
    </span>
  )
}
