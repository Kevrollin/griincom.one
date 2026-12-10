import type { ReactNode } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { NavTabs, PageHeader, type TabItem } from '@/components/ui/Layout'

/** Shared frame for a module's list pages: title, section tabs and module-level actions. */
export function ModuleLayout({ title, description, tabs, actions }: { title: string; description?: ReactNode; tabs: TabItem[]; actions?: ReactNode }) {
  return (
    <>
      <PageHeader title={title} description={description} actions={actions} />
      <NavTabs items={tabs} />
      <Outlet />
    </>
  )
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="mb-2 inline-flex min-h-9 items-center gap-1.5 rounded-md text-sm font-medium text-muted hover:text-ink no-print">
      <ArrowLeft className="size-4" aria-hidden />
      {children}
    </Link>
  )
}

/** Section heading inside a page (between cards). */
export function SectionTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-base font-semibold">{children}</h2>
      {actions}
    </div>
  )
}
