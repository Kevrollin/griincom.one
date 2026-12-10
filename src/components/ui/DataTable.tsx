import { useId, useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from 'lucide-react'
import { cn } from '@/utils/cn'

export interface Column<T> {
  key: string
  header: ReactNode
  cell: (row: T) => ReactNode
  /** Enables sorting on this column. */
  sortValue?: (row: T) => string | number | undefined
  align?: 'left' | 'right' | 'center'
  className?: string
  /** Hide below this breakpoint in table mode. */
  hideBelow?: 'md' | 'lg' | 'xl'
}

interface DataTableProps<T> {
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  /** Card rendering for phones. */
  mobileCard?: (row: T) => ReactNode
  initialSort?: { key: string; dir: 'asc' | 'desc' }
  empty?: ReactNode
  pageSize?: number
  dense?: boolean
  caption?: string
  footer?: ReactNode
}

/**
 * Sortable table that becomes a list of cards on small screens, so nothing
 * overflows horizontally on a phone.
 */
export function DataTable<T>({ rows, columns, rowKey, onRowClick, mobileCard, initialSort, empty, pageSize = 25, dense, caption, footer }: DataTableProps<T>) {
  const sortId = useId()
  const [sort, setSort] = useState(initialSort)
  const [limit, setLimit] = useState(pageSize)
  const sorted = useMemo(() => {
    if (!sort) return rows
    const col = columns.find((c) => c.key === sort.key)
    if (!col?.sortValue) return rows
    const get = col.sortValue
    return [...rows].sort((a, b) => {
      const va = get(a)
      const vb = get(b)
      if (va === vb) return 0
      if (va === undefined) return 1
      if (vb === undefined) return -1
      const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'en', { numeric: true })
      return sort.dir === 'asc' ? r : -r
    })
  }, [rows, sort, columns])

  const visible = sorted.slice(0, limit)
  const sortable = columns.filter((c) => c.sortValue)

  if (rows.length === 0) return <>{empty}</>

  const toggleSort = (key: string) => setSort((s) => (s?.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }))
  const hide = { md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell' }

  return (
    <div>
      {/* Phone: cards */}
      <div className="md:hidden">
        {sortable.length > 1 && (
          <div className="flex items-center justify-end gap-2 px-4 pb-2">
            <label className="text-xs text-muted" htmlFor={sortId}>
              Sort by
            </label>
            <select
              id={sortId}
              className="h-9 rounded-lg border border-line-strong bg-surface px-2 text-sm"
              value={sort ? `${sort.key}:${sort.dir}` : ''}
              onChange={(e) => {
                const [key, dir] = e.target.value.split(':')
                setSort(key ? { key, dir: dir as 'asc' | 'desc' } : undefined)
              }}
            >
              {sortable.flatMap((c) => [
                <option key={`${c.key}:asc`} value={`${c.key}:asc`}>
                  {typeof c.header === 'string' ? c.header : c.key} ↑
                </option>,
                <option key={`${c.key}:desc`} value={`${c.key}:desc`}>
                  {typeof c.header === 'string' ? c.header : c.key} ↓
                </option>,
              ])}
            </select>
          </div>
        )}
        <ul className="divide-y divide-line border-y border-line">
          {visible.map((row) => {
            const content = mobileCard ? mobileCard(row) : <DefaultCard row={row} columns={columns} />
            return (
              <li key={rowKey(row)}>
                {onRowClick ? (
                  <button type="button" onClick={() => onRowClick(row)} className="flex w-full items-center gap-2 px-4 py-3 text-left active:bg-sunken">
                    <div className="min-w-0 flex-1">{content}</div>
                    <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden />
                  </button>
                ) : (
                  <div className="px-4 py-3">{content}</div>
                )}
              </li>
            )
          })}
        </ul>
      </div>

      {/* Tablet & desktop: table */}
      <div className="hidden overflow-x-auto md:block scrollbar-thin">
        <table className="w-full border-collapse text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="border-b border-line bg-sunken/60">
              {columns.map((c) => {
                const active = sort?.key === c.key
                const SortIcon = active ? (sort!.dir === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={cn('px-4 py-2.5 text-xs font-semibold tracking-wide text-muted uppercase first:pl-5 last:pr-5', c.align === 'right' && 'text-right', c.align === 'center' && 'text-center', c.hideBelow && hide[c.hideBelow])}
                  >
                    {c.sortValue ? (
                      <button type="button" onClick={() => toggleSort(c.key)} className={cn('inline-flex items-center gap-1 rounded hover:text-ink', active && 'text-ink')}>
                        {c.header}
                        <SortIcon className={cn('size-3.5', !active && 'opacity-40')} aria-hidden />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (e) => (e.key === 'Enter' ? onRowClick(row) : undefined) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                className={cn('border-b border-line last:border-b-0', onRowClick && 'cursor-pointer hover:bg-brand-50/50 focus-visible:bg-brand-50/60 focus-visible:outline-none')}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cn('px-4 align-middle first:pl-5 last:pr-5', dense ? 'py-2' : 'py-3', c.align === 'right' && 'text-right tabular', c.align === 'center' && 'text-center', c.hideBelow && hide[c.hideBelow], c.className)}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {footer}
        </table>
      </div>

      {sorted.length > limit && (
        <div className="flex items-center justify-center gap-3 border-t border-line px-4 py-3 text-sm text-muted">
          Showing {limit} of {sorted.length}
          <button type="button" className="min-h-9 rounded-lg px-3 font-medium text-brand-700 hover:bg-brand-50" onClick={() => setLimit((l) => l + pageSize * 2)}>
            Show more
          </button>
        </div>
      )}
    </div>
  )
}

function DefaultCard<T>({ row, columns }: { row: T; columns: Column<T>[] }) {
  const [first, ...rest] = columns
  return (
    <div className="space-y-1">
      <div className="text-sm font-medium">{first.cell(row)}</div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        {rest.slice(0, 6).map((c) => (
          <div key={c.key} className="min-w-0">
            <dt className="text-subtle">{c.header}</dt>
            <dd className="truncate text-ink-2">{c.cell(row)}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
