import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { AlertCircle, Check, ChevronDown, Info } from 'lucide-react'
import { cn } from '@/utils/cn'

export const controlClass =
  'block w-full rounded-lg border border-line-strong bg-surface px-3 text-[15px] text-ink shadow-sm placeholder:text-subtle transition-colors hover:border-stone focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 disabled:cursor-not-allowed disabled:bg-sunken disabled:text-muted aria-[invalid=true]:border-danger-600 aria-[invalid=true]:ring-danger-600/15'

interface FieldProps {
  label: ReactNode
  hint?: ReactNode
  error?: string
  required?: boolean
  optional?: boolean
  children: (id: string, describedBy: string | undefined, invalid: boolean) => ReactNode
  className?: string
}

/** Label + control + hint + error, wired up for screen readers. */
export function Field({ label, hint, error, required, optional, children, className }: FieldProps) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errId = error ? `${id}-err` : undefined
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="mb-1.5 flex items-baseline gap-1 text-sm font-medium text-ink">
        {label}
        {required && <span className="text-danger-600" aria-hidden>*</span>}
        {optional && <span className="text-xs font-normal text-subtle">(optional)</span>}
      </label>
      {children(id, describedBy, !!error)}
      {hint && !error && (
        <p id={hintId} className="mt-1.5 text-xs leading-5 text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errId} role="alert" className="mt-1.5 flex items-start gap-1.5 text-xs font-medium leading-5 text-danger-700">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      )}
    </div>
  )
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input({ className, invalid, ...rest }, ref) {
  return <input ref={ref} aria-invalid={invalid || undefined} className={cn(controlClass, 'h-11', className)} {...rest} />
})

export function NumberInput({
  value,
  onChange,
  suffix,
  invalid,
  className,
  step = 'any',
  min = 0,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: number | '' | undefined
  onChange: (v: number | '') => void
  suffix?: string
  invalid?: boolean
}) {
  return (
    <div className={cn('relative', className)}>
      <input
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        aria-invalid={invalid || undefined}
        value={value === undefined || value === '' || Number.isNaN(value) ? '' : value}
        onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
        onWheel={(e) => (e.target as HTMLInputElement).blur()}
        className={cn(controlClass, 'h-11 tabular', suffix && 'pr-12')}
        {...rest}
      />
      {suffix && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">{suffix}</span>}
    </div>
  )
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(function Textarea({ className, invalid, rows = 3, ...rest }, ref) {
  return <textarea ref={ref} rows={rows} aria-invalid={invalid || undefined} className={cn(controlClass, 'py-2.5 leading-6', className)} {...rest} />
})

export function Select({ className, invalid, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <div className="relative">
      <select aria-invalid={invalid || undefined} className={cn(controlClass, 'h-11 appearance-none pr-9', className)} {...rest}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
    </div>
  )
}

export function Checkbox({ checked, onChange, label, description, id, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; id?: string; disabled?: boolean }) {
  const autoId = useId()
  const cid = id ?? autoId
  return (
    <label htmlFor={cid} className={cn('flex min-h-11 cursor-pointer items-start gap-3 py-1.5', disabled && 'cursor-not-allowed opacity-60')}>
      <span className="relative mt-0.5 flex size-5 shrink-0 items-center justify-center">
        <input id={cid} type="checkbox" className="peer absolute inset-0 size-5 cursor-pointer appearance-none rounded-md border border-line-strong bg-surface checked:border-brand-700 checked:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <Check className="pointer-events-none relative size-3.5 text-white opacity-0 peer-checked:opacity-100" strokeWidth={3} aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-xs leading-5 text-muted">{description}</span>}
      </span>
    </label>
  )
}

/** Large tappable single-choice options. */
export function ChoiceCards<V extends string>({
  value,
  onChange,
  options,
  columns = 2,
  name,
}: {
  value: V
  onChange: (v: V) => void
  options: { value: V; label: ReactNode; description?: ReactNode; icon?: ReactNode }[]
  columns?: 1 | 2 | 3 | 4
  name: string
}) {
  const cols = { 1: 'grid-cols-1', 2: 'grid-cols-1 sm:grid-cols-2', 3: 'grid-cols-1 sm:grid-cols-3', 4: 'grid-cols-2 sm:grid-cols-4' }[columns]
  return (
    <div role="radiogroup" className={cn('grid gap-2', cols)}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <label
            key={o.value}
            className={cn(
              'flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors',
              active ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-line-strong bg-surface hover:border-stone',
            )}
          >
            <input type="radio" name={name} className="sr-only" checked={active} onChange={() => onChange(o.value)} />
            {o.icon && <span className={cn('mt-0.5', active ? 'text-brand-700' : 'text-muted')}>{o.icon}</span>}
            <span className="min-w-0">
              <span className="block text-sm font-medium">{o.label}</span>
              {o.description && <span className="mt-0.5 block text-xs leading-5 text-muted">{o.description}</span>}
            </span>
          </label>
        )
      })}
    </div>
  )
}

/** Multi-select as tappable chips (crops, livestock, interests…). */
export function ChipSelect({ options, value, onChange, allowCustom }: { options: string[]; value: string[]; onChange: (v: string[]) => void; allowCustom?: boolean }) {
  const all = [...new Set([...options, ...value])]
  const toggle = (o: string) => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o])
  return (
    <div className="flex flex-wrap gap-2">
      {all.map((o) => {
        const on = value.includes(o)
        return (
          <button
            type="button"
            key={o}
            aria-pressed={on}
            onClick={() => toggle(o)}
            className={cn(
              'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors',
              on ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-line-strong bg-surface text-ink-2 hover:border-stone',
            )}
          >
            {on && <Check className="size-3.5" aria-hidden />}
            {o}
          </button>
        )
      })}
      {allowCustom && (
        <input
          type="text"
          placeholder="+ Add other"
          className="min-h-9 w-32 rounded-full border border-dashed border-line-strong bg-transparent px-3 text-sm placeholder:text-subtle focus:border-brand-600 focus:outline-none"
          onKeyDown={(e) => {
            const v = (e.target as HTMLInputElement).value.trim()
            if ((e.key === 'Enter' || e.key === ',') && v) {
              e.preventDefault()
              if (!value.includes(v)) onChange([...value, v])
              ;(e.target as HTMLInputElement).value = ''
            }
          }}
          aria-label="Add another option"
        />
      )}
    </div>
  )
}

export function Notice({ tone = 'info', title, children, icon, className }: { tone?: 'info' | 'warning' | 'danger' | 'success'; title?: ReactNode; children?: ReactNode; icon?: ReactNode; className?: string }) {
  const styles = {
    info: 'border-info-100 bg-info-50 text-info-700',
    warning: 'border-amber-200 bg-amber-50 text-amber-800',
    danger: 'border-danger-100 bg-danger-50 text-danger-700',
    success: 'border-brand-200 bg-brand-50 text-brand-800',
  }[tone]
  return (
    <div className={cn('flex gap-3 rounded-lg border px-3.5 py-3 text-sm', styles, className)}>
      <span className="mt-0.5 shrink-0">{icon ?? <Info className="size-4" aria-hidden />}</span>
      <div className="min-w-0 leading-6">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(!!title && 'mt-0.5', 'text-[13px] leading-5 opacity-95')}>{children}</div>}
      </div>
    </div>
  )
}

export function FormSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-1">
        <span className="block text-sm font-semibold text-ink">{title}</span>
        {description && <span className="mt-0.5 block text-xs text-muted">{description}</span>}
      </legend>
      {children}
    </fieldset>
  )
}
