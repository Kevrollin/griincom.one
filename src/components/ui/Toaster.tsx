import { Link } from 'react-router-dom'
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { useUi } from '@/store/uiStore'
import { cn } from '@/utils/cn'

const icons = { success: CheckCircle2, error: AlertCircle, info: Info, warning: AlertTriangle }
const tones = {
  success: 'text-brand-700',
  error: 'text-danger-600',
  info: 'text-info-600',
  warning: 'text-amber-700',
}

export function Toaster() {
  const toasts = useUi((s) => s.toasts)
  const dismiss = useUi((s) => s.dismissToast)
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-[70] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:items-end lg:bottom-6">
      {toasts.map((t) => {
        const Icon = icons[t.tone]
        return (
          <div key={t.id} role={t.tone === 'error' ? 'alert' : 'status'} className="pointer-events-auto flex w-full max-w-sm animate-slide-up items-start gap-3 rounded-xl border border-line bg-surface p-3.5 shadow-[var(--shadow-pop)]">
            <Icon className={cn('mt-0.5 size-5 shrink-0', tones[t.tone])} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">{t.title}</p>
              {t.body && <div className="mt-0.5 text-[13px] leading-5 text-muted">{t.body}</div>}
              {t.action && (
                <Link to={t.action.to} onClick={() => dismiss(t.id)} className="mt-1.5 inline-block text-sm font-medium text-brand-700 hover:underline">
                  {t.action.label} →
                </Link>
              )}
            </div>
            <button type="button" onClick={() => dismiss(t.id)} className="-m-1 grid size-8 shrink-0 place-items-center rounded-md text-subtle hover:bg-sunken hover:text-ink" aria-label="Dismiss">
              <X className="size-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
