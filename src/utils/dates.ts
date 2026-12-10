import { addDays, differenceInCalendarDays, format, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import { TIME_ZONE } from './format'

/**
 * Date handling.
 * - Timestamps are stored as full ISO strings (UTC).
 * - Calendar dates are stored as YYYY-MM-DD in Nairobi time.
 * Presentation always uses Africa/Nairobi.
 */

const keyFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Calendar date (YYYY-MM-DD) in Nairobi for a timestamp or date. */
export function nairobiDateKey(input: string | Date): string {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)) return input
  const d = typeof input === 'string' ? new Date(input) : input
  return keyFmt.format(d)
}

export function todayKey(now: Date = new Date()): string {
  return nairobiDateKey(now)
}

/** Convert a Nairobi calendar date + optional time (HH:mm) into an ISO timestamp. */
export function nairobiToIso(dateKey: string, time = '09:00'): string {
  return new Date(`${dateKey}T${time}:00+03:00`).toISOString()
}

/** Current Nairobi wall-clock time as HH:mm. */
export function nairobiTimeNow(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hour12: false }).format(now)
}

export function addDaysKey(dateKey: string, days: number): string {
  return format(addDays(parseISO(dateKey), days), 'yyyy-MM-dd')
}

export function daysBetween(fromKey: string, toKey: string): number {
  return differenceInCalendarDays(parseISO(toKey), parseISO(fromKey))
}

export function weekKey(dateKey: string): string {
  return format(startOfWeek(parseISO(dateKey), { weekStartsOn: 1 }), 'yyyy-MM-dd')
}

export function monthKey(dateKey: string): string {
  return format(startOfMonth(parseISO(dateKey)), 'yyyy-MM-dd')
}

const dateFmt = new Intl.DateTimeFormat('en-KE', { timeZone: TIME_ZONE, day: 'numeric', month: 'short', year: 'numeric' })
const shortDateFmt = new Intl.DateTimeFormat('en-KE', { timeZone: TIME_ZONE, day: 'numeric', month: 'short' })
const dateTimeFmt = new Intl.DateTimeFormat('en-KE', {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})
const longDateFmt = new Intl.DateTimeFormat('en-KE', {
  timeZone: TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

function toDate(input: string): Date {
  // Calendar dates are anchored at Nairobi midday so they never shift a day.
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) return new Date(`${input}T12:00:00+03:00`)
  return new Date(input)
}

export function fmtDate(input?: string): string {
  if (!input) return '—'
  return dateFmt.format(toDate(input))
}

export function fmtShortDate(input?: string): string {
  if (!input) return '—'
  return shortDateFmt.format(toDate(input))
}

export function fmtDateTime(input?: string): string {
  if (!input) return '—'
  return dateTimeFmt.format(toDate(input))
}

export function fmtLongDate(input: Date = new Date()): string {
  return longDateFmt.format(input)
}

export function fmtRelative(input: string, now: Date = new Date()): string {
  const d = toDate(input)
  const diffMs = now.getTime() - d.getTime()
  const mins = Math.round(diffMs / 60000)
  if (Math.abs(mins) < 1) return 'just now'
  if (mins > 0 && mins < 60) return `${mins} min ago`
  const hours = Math.round(mins / 60)
  if (mins > 0 && hours < 24) return `${hours} h ago`
  const days = daysBetween(nairobiDateKey(d), nairobiDateKey(now))
  if (days === 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days > 1 && days < 7) return `${days} days ago`
  if (days === -1) return 'tomorrow'
  if (days < -1 && days > -7) return `in ${-days} days`
  return fmtDate(input)
}

export function greeting(now: Date = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', hour12: false }).format(now))
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function inRange(dateKey: string, from?: string, to?: string): boolean {
  if (from && dateKey < from) return false
  if (to && dateKey > to) return false
  return true
}
