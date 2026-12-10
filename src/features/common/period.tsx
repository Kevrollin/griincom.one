import { useMemo, useState } from 'react'
import { Segmented } from '@/components/ui/Layout'
import { Input } from '@/components/ui/Field'
import type { Granularity } from '@/services/analytics'
import { addDaysKey, daysBetween, fmtDate, nairobiDateKey } from '@/utils/dates'

export type PeriodKey = '7d' | '30d' | '90d' | '12m' | 'custom'

export const PERIODS: { key: PeriodKey; label: string; short: string; days: number }[] = [
  { key: '7d', label: '7 days', short: '7d', days: 7 },
  { key: '30d', label: '30 days', short: '30d', days: 30 },
  { key: '90d', label: '90 days', short: '90d', days: 90 },
  { key: '12m', label: '12 months', short: '12m', days: 365 },
]

export interface Period {
  key: PeriodKey
  from: string
  to: string
  granularity: Granularity
  label: string
}

function granularityFor(days: number): Granularity {
  return days <= 31 ? 'day' : days <= 120 ? 'week' : 'month'
}

/** Date-range state shared by dashboards and reports. Ranges are inclusive Nairobi calendar dates. */
export function usePeriod(initial: PeriodKey = '30d') {
  const today = nairobiDateKey(new Date())
  const [key, setKey] = useState<PeriodKey>(initial)
  const [custom, setCustom] = useState({ from: addDaysKey(today, -29), to: today })
  const period = useMemo<Period>(() => {
    if (key === 'custom') {
      const from = custom.from <= custom.to ? custom.from : custom.to
      const to = custom.from <= custom.to ? custom.to : custom.from
      return { key, from, to, granularity: granularityFor(daysBetween(from, to) + 1), label: `${fmtDate(from)} – ${fmtDate(to)}` }
    }
    const p = PERIODS.find((x) => x.key === key)!
    return { key, from: addDaysKey(today, -(p.days - 1)), to: today, granularity: granularityFor(p.days), label: `Last ${p.label}` }
  }, [key, custom, today])
  return { period, setKey, custom, setCustom }
}

export function PeriodControl({ state, allowCustom }: { state: ReturnType<typeof usePeriod>; allowCustom?: boolean }) {
  const { period, setKey, custom, setCustom } = state
  const items = [...PERIODS.map((p) => ({ key: p.key, label: p.label, short: p.short })), ...(allowCustom ? [{ key: 'custom' as PeriodKey, label: 'Custom' }] : [])]
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="max-w-full overflow-x-auto no-scrollbar">
        <Segmented label="Period" value={period.key} onChange={setKey} items={items} />
      </div>
      {period.key === 'custom' && (
        <div className="flex items-center gap-2">
          <Input type="date" aria-label="From date" className="h-9 w-40" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} />
          <span className="text-sm text-muted">to</span>
          <Input type="date" aria-label="To date" className="h-9 w-40" value={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} />
        </div>
      )}
    </div>
  )
}
