import { useCallback } from 'react'
import type { Database, TxContext } from '@/types'
import { useAppStore, useCurrentUser } from './appStore'
import { toast, type Toast } from './uiStore'
import { DuplicatePersonError, PermissionError, ValidationError, BusinessRuleError } from '@/services/errors'
import { roleCan, type Permission } from '@/services/permissions'

export const useDatabase = () => useAppStore((s) => s.db)

export function useCan(permission: Permission): boolean {
  const user = useCurrentUser()
  return roleCan(user.role, permission)
}

export interface TxOptions<T> {
  success?: string | ((r: T) => string)
  successBody?: string | ((r: T) => string | undefined)
  successAction?: Toast['action'] | ((r: T) => Toast['action'])
  onFieldErrors?: (fields: Record<string, string>) => void
  onDuplicate?: (e: DuplicatePersonError) => void
  /** Suppress the error toast (e.g. when errors are shown inline). */
  quietValidation?: boolean
}

export type TxResult<T> = { ok: true; result: T } | { ok: false; error: unknown }

/** Run a transaction and translate errors into friendly feedback. */
export function useTx() {
  const transact = useAppStore((s) => s.transact)
  return useCallback(
    <T,>(fn: (db: Database, ctx: TxContext) => T, opts: TxOptions<T> = {}): TxResult<T> => {
      try {
        const result = transact(fn)
        opts.onFieldErrors?.({})
        if (opts.success) {
          const title = typeof opts.success === 'function' ? opts.success(result) : opts.success
          const body = typeof opts.successBody === 'function' ? opts.successBody(result) : opts.successBody
          const action = typeof opts.successAction === 'function' ? opts.successAction(result) : opts.successAction
          toast.success(title, body, action)
        }
        return { ok: true, result }
      } catch (e) {
        if (e instanceof DuplicatePersonError && opts.onDuplicate) {
          opts.onDuplicate(e)
        } else if (e instanceof ValidationError) {
          opts.onFieldErrors?.(e.fields)
          if (!opts.quietValidation || !opts.onFieldErrors) toast.error(e.message, Object.values(e.fields)[0])
        } else if (e instanceof PermissionError) {
          toast.warning('Not allowed for this role', e.message)
        } else if (e instanceof BusinessRuleError) {
          toast.error('Action not completed', e.message)
        } else {
          console.error(e)
          toast.error('Something went wrong', e instanceof Error ? e.message : undefined)
        }
        return { ok: false, error: e }
      }
    },
    [transact],
  )
}
