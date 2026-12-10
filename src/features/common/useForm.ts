import { useCallback, useState } from 'react'

/** Minimal controlled-form state with per-field errors from the service layer. */
export function useForm<T extends object>(initial: T | (() => T)) {
  const [values, setValues] = useState<T>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = useCallback(<K extends keyof T>(key: K, value: T[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => {
      if (!e[key as string] && !e.balance) return e
      const next = { ...e }
      delete next[key as string]
      return next
    })
  }, [])
  const patch = useCallback((p: Partial<T>) => setValues((v) => ({ ...v, ...p })), [])
  return { values, set, patch, setValues, errors, setErrors }
}
