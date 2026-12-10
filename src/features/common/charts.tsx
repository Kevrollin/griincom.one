import { useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, CardHeader } from '@/components/ui/Card'
import { Segmented } from '@/components/ui/Layout'
import { cn } from '@/utils/cn'
import { fmtNumber } from '@/utils/format'
import { fmtShortDate } from '@/utils/dates'
import type { Granularity } from '@/services/analytics'

/** Validated categorical order (CVD-checked against the light surface). Assigned in fixed order, never cycled. */
export const SERIES = ['#147a35', '#e9a13b', '#a8475f'] as const

export interface SeriesDef {
  key: string
  label: string
  color: string
}

export function Legend({ series, className }: { series: SeriesDef[]; className?: string }) {
  if (series.length < 2) return null
  return (
    <ul className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2', className)} aria-label="Legend">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} aria-hidden />
          {s.label}
        </li>
      ))}
    </ul>
  )
}

export function periodLabel(key: string, g: Granularity): string {
  if (g === 'month') return new Intl.DateTimeFormat('en-KE', { month: 'short', year: '2-digit' }).format(new Date(`${key}T12:00:00+03:00`))
  if (g === 'week') return `w/c ${fmtShortDate(key)}`
  return fmtShortDate(key)
}

interface TipProps {
  active?: boolean
  payload?: ReadonlyArray<{ name?: unknown; value?: unknown; color?: string; dataKey?: unknown }>
  label?: unknown
}

function ChartTooltip({ active, payload, label, unit, series, g }: TipProps & { unit: string; series: SeriesDef[]; g: Granularity }) {
  if (!active || !payload?.length) return null
  const total = payload.reduce((s, p) => s + (Number(p.value) || 0), 0)
  return (
    <div className="min-w-44 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="mb-1.5 font-semibold text-ink">{periodLabel(String(label), g)}</p>
      <ul className="space-y-1">
        {series.map((s) => {
          const p = payload.find((x) => x.dataKey === s.key)
          return (
            <li key={s.key} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-ink-2">
                <span className="size-2 rounded-[2px]" style={{ background: s.color }} aria-hidden />
                {s.label}
              </span>
              <span className="font-medium text-ink tabular">
                {fmtNumber(Number(p?.value) || 0)} {unit}
              </span>
            </li>
          )
        })}
      </ul>
      {series.length > 1 && (
        <p className="mt-1.5 flex justify-between border-t border-line pt-1.5 text-muted">
          <span>Total</span>
          <span className="tabular">
            {fmtNumber(total)} {unit}
          </span>
        </p>
      )}
    </div>
  )
}

/** Time series as stacked columns. One axis, thin bars, 2px surface gap between segments. */
export function StackedTrend({ data, series, unit, g, height = 240 }: { data: Record<string, number | string>[]; series: SeriesDef[]; unit: string; g: Granularity; height?: number }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -8 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} />
          <XAxis dataKey="period" tickLine={false} axisLine={false} tickFormatter={(k: string) => periodLabel(k, g)} minTickGap={18} />
          <YAxis tickLine={false} axisLine={false} width={52} tickFormatter={(v: number) => fmtNumber(v, 0)} />
          <Tooltip cursor={{ fill: 'rgb(20 122 53 / 0.06)' }} content={(p: TipProps) => <ChartTooltip {...p} unit={unit} series={series} g={g} />} />
          {series.map((s, i) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} stackId="a" fill={s.color} stroke="#fff" strokeWidth={2} maxBarSize={28} radius={i === series.length - 1 ? [4, 4, 0, 0] : 0} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** A card that shows a chart with its legend and an accessible table view of the same numbers. */
export function ChartCard({
  title,
  description,
  series,
  chart,
  table,
  actions,
  className,
}: {
  title: string
  description?: ReactNode
  series?: SeriesDef[]
  chart: ReactNode
  table: { columns: string[]; rows: (string | number)[][] }
  actions?: ReactNode
  className?: string
}) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  return (
    <Card className={className}>
      <CardHeader
        title={title}
        description={description}
        actions={
          <div className="flex items-center gap-2 no-print">
            {actions}
            <Segmented
              label={`${title} view`}
              value={view}
              onChange={setView}
              items={[
                { key: 'chart', label: 'Chart' },
                { key: 'table', label: 'Table' },
              ]}
            />
          </div>
        }
      />
      <div className="px-4 pt-2 pb-4 sm:px-5">
        {series && <Legend series={series} className="mb-3" />}
        {view === 'chart' ? (
          <div role="img" aria-label={`${title} chart. Switch to the table view for exact figures.`}>
            {chart}
          </div>
        ) : (
          <MiniTable columns={table.columns} rows={table.rows} />
        )}
      </div>
    </Card>
  )
}

export function MiniTable({ columns, rows, className }: { columns: string[]; rows: (string | number | ReactNode)[][]; className?: string }) {
  return (
    <div className={cn('max-h-80 overflow-auto scrollbar-thin', className)}>
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-surface">
          <tr className="border-b border-line text-left text-xs text-muted">
            {columns.map((c, i) => (
              <th key={c} scope="col" className={cn('py-2 pr-3 font-medium', i > 0 && 'text-right')}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className="border-b border-line/70 last:border-0">
              {r.map((cell, ci) => (
                <td key={ci} className={cn('py-1.5 pr-3', ci > 0 && 'text-right tabular')}>
                  {typeof cell === 'number' ? fmtNumber(cell) : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Ranked horizontal bars in plain HTML — one series, so no legend; values are always labelled. */
export function RankBars({ rows, unit, emptyText = 'No data in this period.', color = SERIES[0] }: { rows: { key: string; label: ReactNode; value: number; sub?: ReactNode }[]; unit: string; emptyText?: string; color?: string }) {
  const max = Math.max(0, ...rows.map((r) => r.value))
  if (!rows.length || max === 0) return <p className="py-6 text-center text-sm text-muted">{emptyText}</p>
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{r.label}</span>
            <span className="shrink-0 font-medium tabular">
              {fmtNumber(r.value)} {unit}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-sunken">
            <div className="h-2 rounded-full" style={{ width: `${Math.max(1.5, (r.value / max) * 100)}%`, background: color }} />
          </div>
          {r.sub && <p className="mt-1 text-xs text-muted">{r.sub}</p>}
        </li>
      ))}
    </ul>
  )
}

/** Small multiples: one row per product with its own unit, three measures side by side. */
export function GroupedRows({ rows, series }: { rows: { key: string; label: ReactNode; unit: string; values: Record<string, number> }[]; series: SeriesDef[] }) {
  return (
    <div className="space-y-4">
      {rows.map((r) => {
        const max = Math.max(0, ...series.map((s) => r.values[s.key] ?? 0))
        return (
          <div key={r.key}>
            <p className="mb-1.5 text-sm font-medium">{r.label}</p>
            <div className="space-y-1">
              {series.map((s) => {
                const v = r.values[s.key] ?? 0
                return (
                  <div key={s.key} className="group flex items-center gap-2" title={`${s.label}: ${fmtNumber(v)} ${r.unit}`}>
                    <span className="w-20 shrink-0 text-xs text-muted">{s.label}</span>
                    <div className="h-2.5 flex-1 rounded-r-[4px]">
                      <div className="h-2.5 rounded-r-[4px] transition-opacity group-hover:opacity-80" style={{ width: max ? `${Math.max(v > 0 ? 1.5 : 0, (v / max) * 100)}%` : 0, background: s.color }} />
                    </div>
                    <span className="w-24 shrink-0 text-right text-xs font-medium tabular">
                      {fmtNumber(v)} {r.unit}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
