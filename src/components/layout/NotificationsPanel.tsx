import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Bell, CheckCircle2, Info, X } from 'lucide-react'
import { useAppStore } from '@/store/appStore'
import { useAlerts } from '@/features/common/useAlerts'
import { fmtRelative } from '@/utils/dates'
import { cn } from '@/utils/cn'

export function NotificationsPanel({ onClose }: { onClose: () => void }) {
  const notifications = useAppStore((s) => s.db.notifications)
  const markRead = useAppStore((s) => s.markNotificationsRead)
  const { alerts } = useAlerts()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      const t = e.target as HTMLElement
      if (!ref.current?.contains(t) && !t.closest('[aria-label^="Notifications"]')) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const recent = notifications.slice(0, 12)
  const unread = notifications.filter((n) => !n.read).length

  return (
    <div ref={ref} role="dialog" aria-label="Notifications" className="fixed inset-x-2 top-[calc(env(safe-area-inset-top)+4.25rem)] z-40 flex max-h-[min(80vh,640px)] animate-fade-in flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-[var(--shadow-pop)] sm:absolute sm:inset-x-auto sm:top-12 sm:right-0 sm:w-[400px]">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <p className="font-display text-sm font-semibold">Notifications</p>
        <div className="flex items-center gap-1">
          {unread > 0 && (
            <button type="button" onClick={() => markRead()} className="h-8 rounded-md px-2 text-xs font-medium text-brand-700 hover:bg-brand-50">
              Mark all read
            </button>
          )}
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-md text-muted hover:bg-sunken" aria-label="Close notifications">
            <X className="size-4" />
          </button>
        </div>
      </div>
      <div className="overflow-y-auto scrollbar-thin">
        {alerts.length > 0 && (
          <div className="border-b border-line p-2">
            <p className="px-2 pt-1 pb-1.5 text-[11px] font-semibold tracking-wider text-subtle uppercase">Needs attention now</p>
            {alerts.map((a) => (
              <Link key={a.key} to={a.to} onClick={onClose} className="flex gap-3 rounded-lg px-2 py-2 hover:bg-sunken">
                <span className={cn('mt-0.5 grid size-7 shrink-0 place-items-center rounded-full', a.tone === 'red' ? 'bg-danger-50 text-danger-600' : a.tone === 'blue' ? 'bg-info-50 text-info-600' : 'bg-amber-50 text-amber-700')}>
                  <AlertTriangle className="size-3.5" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{a.title}</span>
                  <span className="block text-xs leading-5 text-muted">{a.body}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
        <div className="p-2">
          <p className="px-2 pt-1 pb-1.5 text-[11px] font-semibold tracking-wider text-subtle uppercase">Recent events</p>
          {recent.length === 0 && (
            <p className="flex items-center gap-2 px-2 py-6 text-sm text-muted">
              <Bell className="size-4" /> Nothing yet.
            </p>
          )}
          {recent.map((n) => {
            const Icon = n.kind === 'success' ? CheckCircle2 : n.kind === 'warning' ? AlertTriangle : Info
            const inner = (
              <>
                <Icon className={cn('mt-0.5 size-4 shrink-0', n.kind === 'success' ? 'text-brand-700' : n.kind === 'action' ? 'text-amber-700' : 'text-info-600')} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    {n.title}
                    {!n.read && <span className="size-2 rounded-full bg-amber-500" aria-label="Unread" />}
                  </span>
                  <span className="block text-xs leading-5 text-muted">{n.body}</span>
                  <span className="block text-[11px] text-subtle">{fmtRelative(n.at)}</span>
                </span>
              </>
            )
            return n.link ? (
              <Link key={n.id} to={n.link} onClick={() => { markRead([n.id]); onClose() }} className="flex gap-3 rounded-lg px-2 py-2 hover:bg-sunken">
                {inner}
              </Link>
            ) : (
              <div key={n.id} className="flex gap-3 rounded-lg px-2 py-2">
                {inner}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
