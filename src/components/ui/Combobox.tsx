import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { cn } from '@/utils/cn'
import { controlClass } from './Field'

export interface ComboOption {
  value: string
  label: string
  /** Extra text that search should match (phone, reference…). */
  keywords?: string
  description?: ReactNode
  disabled?: boolean
  group?: string
}

interface ComboboxProps {
  id?: string
  value: string
  onChange: (value: string) => void
  options: ComboOption[]
  placeholder?: string
  invalid?: boolean
  describedBy?: string
  emptyText?: ReactNode
  /** Rendered under the list, e.g. "Register new customer". */
  footer?: (query: string, close: () => void) => ReactNode
  renderSelected?: (o: ComboOption) => ReactNode
  disabled?: boolean
}

/** Type-to-search picker that stays usable on phones (large targets, no hover reliance). */
export function Combobox({ id, value, onChange, options, placeholder = 'Search…', invalid, describedBy, emptyText = 'No matches', footer, renderSelected, disabled }: ComboboxProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()
  const selected = options.find((o) => o.value === value)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options.slice(0, 80)
    const qd = q.replace(/\D/g, '')
    return options
      .filter((o) => {
        const hay = `${o.label} ${o.keywords ?? ''}`.toLowerCase()
        return q.split(/\s+/).every((t) => hay.includes(t)) || (qd.length >= 4 && hay.replace(/\D/g, '').includes(qd.replace(/^0/, '')))
      })
      .slice(0, 80)
  }, [options, query])

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const choose = (o: ComboOption) => {
    if (o.disabled) return
    onChange(o.value)
    setOpen(false)
    setQuery('')
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((a) => Math.min(a + 1, filtered.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(a - 1, 0))
    } else if (e.key === 'Enter') {
      if (open && filtered[active]) {
        e.preventDefault()
        choose(filtered[active])
      }
    } else if (e.key === 'Escape') {
      if (open) {
        e.stopPropagation()
        setOpen(false)
      }
    }
  }

  return (
    <div ref={rootRef} className="relative">
      {!open && selected ? (
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          onClick={() => {
            setOpen(true)
            setTimeout(() => inputRef.current?.focus(), 10)
          }}
          className={cn(controlClass, 'flex min-h-11 items-center gap-2 py-1.5 pr-16 text-left')}
        >
          <span className="min-w-0 flex-1">{renderSelected ? renderSelected(selected) : <span className="block truncate">{selected.label}</span>}</span>
        </button>
      ) : (
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <input
            ref={inputRef}
            id={id}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            aria-activedescendant={open && filtered[active] ? `${listId}-${active}` : undefined}
            disabled={disabled}
            autoComplete="off"
            value={query}
            placeholder={selected ? selected.label : placeholder}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
              setOpen(true)
            }}
            onKeyDown={onKey}
            className={cn(controlClass, 'h-11 pr-10 pl-9')}
          />
        </div>
      )}
      <div className="pointer-events-none absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
        {selected && !disabled && (
          <button
            type="button"
            className="pointer-events-auto grid size-8 place-items-center rounded-md text-subtle hover:bg-sunken hover:text-ink"
            aria-label="Clear selection"
            onClick={() => {
              onChange('')
              setQuery('')
            }}
          >
            <X className="size-4" />
          </button>
        )}
        <ChevronDown className="size-4 text-muted" aria-hidden />
      </div>
      {open && (
        <div className="absolute z-30 mt-1.5 w-full overflow-hidden rounded-xl border border-line bg-surface shadow-[var(--shadow-pop)]">
          <ul id={listId} role="listbox" className="max-h-72 overflow-y-auto p-1 scrollbar-thin">
            {filtered.length === 0 && <li className="px-3 py-3 text-sm text-muted">{emptyText}</li>}
            {filtered.map((o, i) => (
              <li
                key={o.value}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={o.value === value}
                aria-disabled={o.disabled || undefined}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(o)}
                className={cn(
                  'flex min-h-11 cursor-pointer items-start gap-2 rounded-lg px-3 py-2 text-sm',
                  i === active && 'bg-brand-50',
                  o.disabled && 'cursor-not-allowed opacity-50',
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-ink">{o.label}</span>
                  {o.description && <span className="mt-0.5 block text-xs leading-5 text-muted">{o.description}</span>}
                </span>
                {o.value === value && <Check className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden />}
              </li>
            ))}
          </ul>
          {footer && <div className="border-t border-line bg-sunken/50 p-1">{footer(query, () => setOpen(false))}</div>}
        </div>
      )}
    </div>
  )
}
