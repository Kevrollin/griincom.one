import type { ActivityLog, AppNotification, Database, EntityType, ID, TxContext, User } from '@/types'
import { uid } from '@/utils/id'
import { BusinessRuleError, PermissionError } from './errors'
import { roleCan, type Permission, PERMISSION_LABELS } from './permissions'
import { ROLE_LABELS } from '@/data/labels'
import { nairobiDateKey } from '@/utils/dates'

/** Next human-readable reference, e.g. GRI-COL-2026-0007. Counters are per prefix per year. */
export function nextRef(db: Database, prefix: string, ctx: TxContext, opts: { yearly?: boolean; pad?: number } = {}): string {
  const { yearly = true, pad = 4 } = opts
  const year = nairobiDateKey(ctx.now).slice(0, 4)
  const key = yearly ? `${prefix}:${year}` : prefix
  const n = (db.counters[key] ?? 0) + 1
  db.counters[key] = n
  const num = String(n).padStart(pad, '0')
  return yearly ? `${prefix}-${year}-${num}` : `${prefix}-${num}`
}

export function getUser(db: Database, id: ID | undefined): User | undefined {
  return id ? db.users.find((u) => u.id === id) : undefined
}

export function requirePermission(db: Database, ctx: TxContext, permission: Permission) {
  const user = getUser(db, ctx.userId)
  if (!user) throw new PermissionError('No active user. Choose a role from the top bar.')
  if (!roleCan(user.role, permission)) {
    throw new PermissionError(
      `${ROLE_LABELS[user.role]}s cannot ${PERMISSION_LABELS[permission].toLowerCase()}. Switch role from your profile menu to continue the demo.`,
    )
  }
}

export function must<T>(value: T | undefined | null, what: string): T {
  if (value === undefined || value === null) throw new BusinessRuleError(`${what} could not be found.`)
  return value
}

export function logActivity(
  db: Database,
  ctx: TxContext,
  entry: { action: string; entityType: EntityType; entityId: ID; summary: string; personIds?: ID[] },
) {
  const log: ActivityLog = { id: uid(), at: ctx.now, userId: ctx.userId, ...entry }
  db.activity.unshift(log)
  if (db.activity.length > 1500) db.activity.length = 1500
}

export function notify(db: Database, ctx: TxContext, n: Omit<AppNotification, 'id' | 'at' | 'read'>) {
  db.notifications.unshift({ id: uid(), at: ctx.now, read: false, ...n })
  if (db.notifications.length > 200) db.notifications.length = 200
}
