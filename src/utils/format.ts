import type { Unit } from '@/types'

export const TIME_ZONE = 'Africa/Nairobi'
const LOCALE = 'en-KE'

const numberFmt = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 })
const intFmt = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 })
const kesFmt = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 })

/** Round to 3 decimals to avoid floating-point noise in ledger maths. */
export function round(n: number, dp = 3): number {
  const f = 10 ** dp
  return Math.round((n + Number.EPSILON) * f) / f
}

/** Format a number. Pass a number for "at most N decimals", or { decimals } for exactly N. */
export function fmtNumber(n: number | undefined | null, opts?: number | { decimals?: number }): string {
  if (n === undefined || n === null || Number.isNaN(n)) return '—'
  if (typeof opts === 'number') return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: opts }).format(n)
  if (opts?.decimals !== undefined) {
    return new Intl.NumberFormat(LOCALE, {
      minimumFractionDigits: opts.decimals,
      maximumFractionDigits: opts.decimals,
    }).format(n)
  }
  return numberFmt.format(n)
}

export function fmtInt(n: number | undefined | null): string {
  if (n === undefined || n === null || Number.isNaN(n)) return '—'
  return intFmt.format(n)
}

export function unitLabel(unit: Unit): string {
  return unit === 'pcs' ? 'pcs' : unit
}

export function fmtQty(n: number | undefined | null, unit: Unit | string = 'kg'): string {
  if (n === undefined || n === null || Number.isNaN(n)) return '—'
  return `${numberFmt.format(n)} ${unit}`
}

/** Large weights read better in tonnes. */
export function fmtWeight(kg: number): string {
  if (Math.abs(kg) >= 10000) return `${new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 }).format(kg / 1000)} t`
  return `${intFmt.format(kg)} kg`
}

export function fmtKes(n: number | undefined | null): string {
  if (n === undefined || n === null || Number.isNaN(n)) return '—'
  return `KSh ${kesFmt.format(n)}`
}

export function fmtPercent(n: number | undefined | null, decimals = 1): string {
  if (n === undefined || n === null || !Number.isFinite(n)) return '—'
  return `${new Intl.NumberFormat(LOCALE, { maximumFractionDigits: decimals }).format(n)}%`
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function titleCase(s: string): string {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function sentenceCase(s: string): string {
  const t = s.replace(/_/g, ' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export function pluralise(n: number, singular: string, plural = `${singular}s`): string {
  return `${fmtInt(n)} ${n === 1 ? singular : plural}`
}
