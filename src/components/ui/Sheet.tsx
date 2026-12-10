import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '@/utils/cn'

let openCount = 0

function useBodyLock(open: boolean) {
  useEffect(() => {
    if (!open) return
    openCount++
    document.body.style.overflow = 'hidden'
    return () => {
      openCount--
      if (openCount <= 0) document.body.style.overflow = ''
    }
  }, [open])
}

/** Keeps keyboard focus inside the panel and restores it on close. */
function useFocusTrap(ref: React.RefObject<HTMLElement | null>, open: boolean, onClose: () => void) {
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const el = ref.current
    const focusables = () =>
      el ? [...el.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter((n) => n.offsetParent !== null) : []
    const first = el?.querySelector<HTMLElement>('[data-autofocus]') ?? focusables()[0]
    setTimeout(() => first?.focus({ preventScroll: true }), 30)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        closeRef.current()
      }
      if (e.key === 'Tab') {
        const f = focusables()
        if (!f.length) return
        const idx = f.indexOf(document.activeElement as HTMLElement)
        if (e.shiftKey && (idx <= 0)) {
          e.preventDefault()
          f[f.length - 1].focus()
        } else if (!e.shiftKey && idx === f.length - 1) {
          e.preventDefault()
          f[0].focus()
        }
      }
    }
    el?.addEventListener('keydown', onKey)
    return () => {
      el?.removeEventListener('keydown', onKey)
      previous?.focus?.({ preventScroll: true })
    }
  }, [open, ref])
}

interface SheetProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'md' | 'lg' | 'xl'
  variant?: 'drawer' | 'dialog'
}

/**
 * Forms and record views. A right-hand drawer on larger screens and a
 * full-height sheet on phones, with a sticky header and footer.
 */
export function Sheet({ open, onClose, title, description, children, footer, size = 'md', variant = 'drawer' }: SheetProps) {
  const ref = useRef<HTMLDivElement>(null)
  useBodyLock(open)
  useFocusTrap(ref, open, onClose)
  if (!open) return null
  const width = { md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' }[size]
  return createPortal(
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 animate-fade-in bg-brand-950/40 backdrop-blur-[1px]" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        className={cn(
          'absolute flex flex-col bg-surface shadow-[var(--shadow-pop)]',
          variant === 'drawer'
            ? cn('inset-x-0 bottom-0 top-[max(env(safe-area-inset-top),0.75rem)] animate-slide-up rounded-t-2xl sm:inset-y-0 sm:right-0 sm:left-auto sm:top-0 sm:w-full sm:animate-slide-left sm:rounded-none', width)
            : cn('inset-x-0 bottom-0 max-h-[92dvh] animate-slide-up rounded-t-2xl sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-full sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl', width),
        )}
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong sm:hidden" aria-hidden />
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-4 pt-3 pb-3.5 sm:px-6 sm:pt-5">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold leading-7">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
          <button type="button" onClick={onClose} className="-mr-2 grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink" aria-label="Close">
            <X className="size-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 scrollbar-thin sm:px-6">{children}</div>
        {footer && <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-surface px-4 py-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] sm:px-6">{footer}</footer>}
      </div>
    </div>,
    document.body,
  )
}
