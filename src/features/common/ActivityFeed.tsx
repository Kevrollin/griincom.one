import { Link } from 'react-router-dom'
import type { ActivityLog, Database } from '@/types'
import { fmtDateTime, fmtRelative } from '@/utils/dates'
import { Avatar } from '@/components/ui/Avatar'

/** Where a log entry should open. */
export function activityLink(db: Database, a: ActivityLog): string | undefined {
  switch (a.entityType) {
    case 'person':
      return db.people.some((p) => p.id === a.entityId) ? `/people/${a.entityId}` : undefined
    case 'organisation':
      return `/people/organisations/${a.entityId}`
    case 'source':
      return `/waste/sources/${a.entityId}`
    case 'collection':
      return `/waste/collections/${a.entityId}`
    case 'reception':
      return `/waste/receptions/${a.entityId}`
    case 'lot':
      return `/inventory/lots/${a.entityId}`
    case 'item':
      return db.items.some((i) => i.id === a.entityId) ? `/inventory/items/${a.entityId}` : undefined
    case 'batch':
      return `/production/batches/${a.entityId}`
    case 'inspection': {
      const i = db.inspections.find((x) => x.id === a.entityId)
      return i ? `/production/batches/${i.batchId}` : '/production/quality'
    }
    case 'order':
      return `/inventory/orders/${a.entityId}`
    case 'payment': {
      const p = db.payments.find((x) => x.id === a.entityId)
      return p ? `/inventory/orders/${p.orderId}` : undefined
    }
    case 'distribution':
      return '/inventory/distributions'
    case 'adjustment':
      return '/inventory/stocktake'
    case 'programme':
      return '/people/programmes'
    default:
      return undefined
  }
}

export function ActivityFeed({ db, items, empty = 'No activity yet.', showUser = true }: { db: Database; items: ActivityLog[]; empty?: string; showUser?: boolean }) {
  if (!items.length) return <p className="px-5 py-8 text-center text-sm text-muted">{empty}</p>
  return (
    <ul className="divide-y divide-line">
      {items.map((a) => {
        const user = db.users.find((u) => u.id === a.userId)
        const to = activityLink(db, a)
        const body = (
          <>
            {showUser && <Avatar name={user?.name ?? 'System'} size="sm" className="mt-0.5" />}
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-5 text-ink">{a.summary}</p>
              <p className="mt-0.5 text-xs text-muted">
                {showUser && <>{user?.name ?? 'System'} · </>}
                <time dateTime={a.at} title={fmtDateTime(a.at)}>
                  {fmtRelative(a.at)}
                </time>
              </p>
            </div>
          </>
        )
        return (
          <li key={a.id}>
            {to ? (
              <Link to={to} className="flex gap-3 px-4 py-3 hover:bg-sunken/60 sm:px-5">
                {body}
              </Link>
            ) : (
              <div className="flex gap-3 px-4 py-3 sm:px-5">{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
