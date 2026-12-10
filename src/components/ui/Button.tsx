import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { Loader2, type LucideIcon } from 'lucide-react'
import { cn } from '@/utils/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle' | 'accent'
export type ButtonSize = 'sm' | 'md' | 'lg'

const base =
  // print:hidden — action buttons have no meaning on paper.
  'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors select-none print:hidden disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-brand-700 text-white hover:bg-brand-800 active:bg-brand-900 shadow-sm',
  accent: 'bg-amber-500 text-brand-950 hover:bg-amber-400 shadow-sm',
  secondary: 'bg-surface text-ink border border-line-strong hover:bg-sunken hover:border-stone shadow-sm',
  ghost: 'text-ink-2 hover:bg-sunken hover:text-ink',
  subtle: 'bg-brand-50 text-brand-800 hover:bg-brand-100',
  danger: 'bg-danger-600 text-white hover:bg-danger-700 shadow-sm',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-sm min-w-9',
  md: 'h-11 px-4 text-sm min-w-11',
  lg: 'h-12 px-5 text-base min-w-12',
}

export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', extra?: string) {
  return cn(base, variants[variant], sizes[size], extra)
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: LucideIcon
  iconRight?: LucideIcon
  loading?: boolean
  children?: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon: Icon, iconRight: IconRight, loading, className, children, type = 'button', disabled, ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={buttonClass(variant, size, className)} disabled={disabled || loading} {...rest}>
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
      {children}
      {IconRight && <IconRight className="size-4 shrink-0" aria-hidden />}
    </button>
  )
})

interface ButtonLinkProps extends LinkProps {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: LucideIcon
  iconRight?: LucideIcon
}

export function ButtonLink({ variant = 'secondary', size = 'md', icon: Icon, iconRight: IconRight, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link className={buttonClass(variant, size, className)} {...rest}>
      {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
      {children}
      {IconRight && <IconRight className="size-4 shrink-0" aria-hidden />}
    </Link>
  )
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon
  label: string
  variant?: ButtonVariant
  size?: ButtonSize
  badge?: number
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon: Icon, label, variant = 'ghost', size = 'md', badge, className, type = 'button', ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} aria-label={label} title={label} className={cn(buttonClass(variant, size), 'relative px-0', size === 'sm' ? 'w-9' : size === 'lg' ? 'w-12' : 'w-11', className)} {...rest}>
      <Icon className="size-5" aria-hidden />
      {badge ? (
        <span className="absolute top-1.5 right-1.5 grid min-w-4 h-4 place-items-center rounded-full bg-amber-500 px-1 text-[10px] font-semibold text-brand-950 tabular">
          {badge > 9 ? '9+' : badge}
        </span>
      ) : null}
    </button>
  )
})
