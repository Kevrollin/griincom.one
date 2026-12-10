import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/utils/cn'

export interface MenuItem {
  label: string
  description?: string
  icon?: LucideIcon
  onSelect: () => void
  disabled?: boolean
  danger?: boolean
}

/** Accessible dropdown menu (click / Enter to open, arrows to move, Esc to close). */
export function Menu({ trigger, items, align = 'right', header, width = 'w-64' }: { trigger: (props: { open: boolean; toggle: () => void; ref: React.Ref<HTMLButtonElement> }) => ReactNode; items: (MenuItem | 'divider')[]; align?: 'left' | 'right'; header?: ReactNode; width?: string }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        btnRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    setTimeout(() => listRef.current?.querySelector<HTMLElement>('[role=menuitem]:not([disabled])')?.focus(), 10)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const onListKey = (e: React.KeyboardEvent) => {
    const els = [...(listRef.current?.querySelectorAll<HTMLElement>('[role=menuitem]:not([disabled])') ?? [])]
    const i = els.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      els[(i + 1) % els.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      els[(i - 1 + els.length) % els.length]?.focus()
    } else if (e.key === 'Tab') setOpen(false)
  }

  return (
    <div className="relative" ref={rootRef}>
      {trigger({ open, toggle: () => setOpen((o) => !o), ref: btnRef })}
      {open && (
        <div
          ref={listRef}
          role="menu"
          onKeyDown={onListKey}
          className={cn('absolute z-40 mt-2 max-h-[70vh] animate-fade-in overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-[var(--shadow-pop)] scrollbar-thin', width, align === 'right' ? 'right-0' : 'left-0')}
        >
          {header}
          {items.map((it, idx) =>
            it === 'divider' ? (
              <div key={`d${idx}`} className="my-1.5 h-px bg-line" role="separator" />
            ) : (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                disabled={it.disabled}
                onClick={() => {
                  setOpen(false)
                  it.onSelect()
                }}
                className={cn(
                  'flex min-h-11 w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left text-sm outline-none hover:bg-sunken focus-visible:bg-sunken disabled:cursor-not-allowed disabled:opacity-50',
                  it.danger ? 'text-danger-700' : 'text-ink',
                )}
              >
                {it.icon && <it.icon className={cn('mt-0.5 size-4 shrink-0', it.danger ? 'text-danger-600' : 'text-brand-700')} aria-hidden />}
                <span className="min-w-0">
                  <span className="block font-medium">{it.label}</span>
                  {it.description && <span className="mt-0.5 block text-xs leading-4 text-muted">{it.description}</span>}
                </span>
              </button>
            ),
          )}
        </div>
      )}
    </div>
  )
}
