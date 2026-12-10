import { Suspense, useEffect, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell, CalendarDays, ChevronDown, CircleHelp, Factory, FlaskConical, HandHeart, Loader2, Menu as MenuIcon, PackagePlus, Plus,
  Recycle, Scale, Search, ShoppingCart, Sprout, Truck, UserPlus, Users, X, Database as DbIcon, ArrowRightLeft, ClipboardCheck, Check,
} from 'lucide-react'
import { NAV } from './nav'
import { cn } from '@/utils/cn'
import { useAppStore, useCurrentUser } from '@/store/appStore'
import { useUi } from '@/store/uiStore'
import { fmtLongDate } from '@/utils/dates'
import { ROLE_LABELS, ROLE_DESCRIPTIONS } from '@/data/labels'
import { Menu } from '@/components/ui/Menu'
import { IconButton } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Avatar'
import { useAlerts } from '@/features/common/useAlerts'
import { roleCan } from '@/services/permissions'
import { GlobalSearch } from './GlobalSearch'
import { NotificationsPanel } from './NotificationsPanel'
import { HelpPanel } from './HelpPanel'
import { TourPanel } from '@/features/tour/TourPanel'

const LOGO = 'assets/griincom/logo-1.png'

export function DemoLabel({ className }: { className?: string }) {
  return (
    <p className={cn('flex items-start gap-1.5 text-[11px] font-medium tracking-wide text-amber-800 uppercase', className)}>
      <span className="mt-[5px] size-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
      Demo data — illustrative figures, not live company records
    </p>
  )
}

function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <Link to="/" onClick={onClick} className="flex shrink-0 items-center gap-2 rounded-md sm:gap-2.5" aria-label="GRIINCOM ONE — Overview">
      <img src={LOGO} alt="Griincom" width={104} height={30} className="h-[26px] w-auto sm:h-[30px]" />
      <span className="rounded-md bg-brand-900 px-1.5 py-0.5 font-display text-[11px] font-semibold tracking-[0.18em] text-white max-[359px]:hidden">ONE</span>
    </Link>
  )
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { counts } = useAlerts()
  const badge: Record<string, number> = {
    '/waste': counts.awaitingReception,
    '/production': counts.awaitingQc,
    '/inventory': counts.toDispatch + counts.pendingAdjustments,
  }
  return (
    <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-4 scrollbar-thin">
      <ul className="space-y-0.5">
        {NAV.map((n) => (
          <li key={n.to}>
            <NavLink
              to={n.to}
              end={n.to === '/'}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'group relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-[14px] font-medium transition-colors',
                  isActive ? 'bg-brand-50 text-brand-900' : 'text-ink-2 hover:bg-sunken hover:text-ink',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-brand-600" aria-hidden />}
                  <n.icon className={cn('size-[18px] shrink-0', isActive ? 'text-brand-700' : 'text-subtle group-hover:text-ink-2')} aria-hidden />
                  <span className="flex-1 truncate">{n.label}</span>
                  {badge[n.to] ? <span className="rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800 tabular" aria-label={`${badge[n.to]} need attention`}>{badge[n.to]}</span> : null}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function SidebarFooter() {
  const storage = useAppStore((s) => s.storage)
  return (
    <div className="space-y-3 border-t border-line px-5 py-4">
      <p className="font-display text-[13px] leading-5 font-medium text-brand-900">One organisation. One system. Connected operations.</p>
      <DemoLabel />
      <p className={cn('flex items-center gap-1.5 text-[11px]', storage.ok ? 'text-muted' : 'text-danger-700')}>
        <DbIcon className="size-3.5" aria-hidden />
        {storage.ok ? 'Saved in this browser' : storage.message}
      </p>
    </div>
  )
}

function QuickActions() {
  const openForm = useUi((s) => s.openForm)
  const navigate = useNavigate()
  const user = useCurrentUser()
  const can = (p: Parameters<typeof roleCan>[1]) => roleCan(user.role, p)
  return (
    <Menu
      width="w-72"
      trigger={({ toggle, open, ref }) => (
        <button ref={ref} type="button" onClick={toggle} aria-expanded={open} aria-haspopup="menu" aria-label="New" title="New — quick actions" className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-700 px-3 text-sm font-medium text-white shadow-sm hover:bg-brand-800">
          <Plus className="size-4" aria-hidden />
          <span className="hidden sm:inline">New</span>
          <ChevronDown className="hidden size-3.5 opacity-80 sm:block" aria-hidden />
        </button>
      )}
      header={<p className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-wider text-subtle uppercase">Quick actions</p>}
      items={[
        { label: 'Receive waste', description: 'Weigh a load at the facility', icon: Scale, onSelect: () => openForm('reception'), disabled: !can('waste.receive') },
        { label: 'Schedule collection', icon: Truck, onSelect: () => openForm('collection'), disabled: !can('waste.manage') },
        { label: 'Add waste source', icon: Recycle, onSelect: () => openForm('source'), disabled: !can('waste.manage') },
        'divider',
        { label: 'Start production', description: 'New batch from available material', icon: Factory, onSelect: () => openForm('batch'), disabled: !can('production.manage') },
        { label: 'Record quality inspection', icon: FlaskConical, onSelect: () => navigate('/production/quality'), disabled: !can('quality.decide') },
        'divider',
        { label: 'Register farmer', icon: Sprout, onSelect: () => openForm('person', { preset: 'farmer' }), disabled: !can('people.register') },
        { label: 'Register beneficiary', icon: UserPlus, onSelect: () => openForm('person', { preset: 'beneficiary' }), disabled: !can('people.register') },
        'divider',
        { label: 'New order', description: 'Sell products to a customer', icon: ShoppingCart, onSelect: () => openForm('order'), disabled: !can('orders.manage') },
        { label: 'Record distribution', description: 'Issue products to a beneficiary', icon: HandHeart, onSelect: () => openForm('distribution'), disabled: !can('distribution.record') },
        { label: 'Receive purchased materials', icon: PackagePlus, onSelect: () => openForm('purchase'), disabled: !can('stock.receive') },
        { label: 'Move stock', icon: ArrowRightLeft, onSelect: () => openForm('transfer'), disabled: !can('stock.transfer') },
        { label: 'Stocktake', icon: ClipboardCheck, onSelect: () => navigate('/inventory/stocktake'), disabled: !can('stock.count') },
      ]}
    />
  )
}

function UserMenu() {
  const user = useCurrentUser()
  const users = useAppStore((s) => s.db.users)
  const setUser = useAppStore((s) => s.setCurrentUser)
  return (
    <Menu
      width="w-80"
      trigger={({ toggle, open, ref }) => (
        <button ref={ref} type="button" onClick={toggle} aria-expanded={open} aria-haspopup="menu" aria-label={`Signed in as ${user.name}, ${ROLE_LABELS[user.role]}. Switch role`} className="flex h-11 items-center gap-2 rounded-lg pr-1.5 pl-1 hover:bg-sunken">
          <Avatar name={user.name} size="md" />
          <span className="hidden min-w-0 text-left xl:block">
            <span className="block max-w-36 truncate text-sm leading-4 font-medium">{user.name}</span>
            <span className="block max-w-36 truncate text-xs leading-4 text-muted">{ROLE_LABELS[user.role]}</span>
          </span>
          <ChevronDown className="hidden size-4 text-muted sm:block" aria-hidden />
        </button>
      )}
      header={
        <div className="px-2.5 pt-2 pb-2">
          <p className="text-[11px] font-semibold tracking-wider text-subtle uppercase">Demonstration role</p>
          <p className="mt-1 text-xs leading-5 text-muted">Switch to see each employee's view. Actions are recorded against the selected person. This is a demo, not real sign-in.</p>
        </div>
      }
      items={users.map((u) => ({
        label: `${u.name}${u.id === user.id ? '  ✓' : ''}`,
        description: `${ROLE_LABELS[u.role]} — ${ROLE_DESCRIPTIONS[u.role]}`,
        icon: u.id === user.id ? Check : Users,
        onSelect: () => setUser(u.id),
      }))}
    />
  )
}

function Topbar() {
  const setNavOpen = useUi((s) => s.setNavOpen)
  const setSearchOpen = useUi((s) => s.setSearchOpen)
  const notificationsOpen = useUi((s) => s.notificationsOpen)
  const setNotificationsOpen = useUi((s) => s.setNotificationsOpen)
  const unread = useAppStore((s) => s.db.notifications.filter((n) => !n.read).length)
  const { alerts } = useAlerts()
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 pt-[env(safe-area-inset-top)] backdrop-blur no-print">
      <div className="flex h-16 items-center gap-1 px-2 sm:gap-2 sm:px-5">
        <span className="hidden sm:inline-flex lg:hidden">
          <IconButton icon={MenuIcon} label="Open menu" onClick={() => setNavOpen(true)} />
        </span>
        <div className="shrink-0 pl-1 sm:pl-0 lg:hidden">
          <Brand />
        </div>
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="ml-1 hidden h-10 w-full max-w-md items-center gap-2.5 rounded-lg border border-line-strong bg-canvas px-3 text-sm text-subtle hover:border-stone md:flex"
        >
          <Search className="size-4" aria-hidden />
          <span className="flex-1 text-left">Search people, sources, batches, orders…</span>
          <kbd className="rounded border border-line-strong bg-surface px-1.5 font-sans text-[11px] text-muted">Ctrl K</kbd>
        </button>
        <div className="flex-1" />
        <p className="hidden items-center gap-1.5 text-sm text-muted 2xl:flex">
          <CalendarDays className="size-4" aria-hidden />
          {fmtLongDate()}
        </p>
        <IconButton icon={Search} label="Search" className="md:hidden" onClick={() => setSearchOpen(true)} />
        <QuickActions />
        <HelpButton />
        <div className="relative">
          <IconButton icon={Bell} label={`Notifications${unread + alerts.length ? ` (${unread} unread)` : ''}`} badge={unread + alerts.length} onClick={() => setNotificationsOpen(!notificationsOpen)} aria-expanded={notificationsOpen} />
          {notificationsOpen && <NotificationsPanel onClose={() => setNotificationsOpen(false)} />}
        </div>
        <UserMenu />
      </div>
    </header>
  )
}

function HelpButton() {
  const open = useUi((s) => s.helpOpen)
  const setOpen = useUi((s) => s.setHelpOpen)
  return (
    <>
      {/* Wrapped: IconButton's own inline-flex would otherwise override `hidden`. On phones, help lives in the More menu. */}
      <span className="hidden sm:inline-flex">
        <IconButton icon={CircleHelp} label="Help and guided walkthrough" onClick={() => setOpen(true)} />
      </span>
      <HelpPanel open={open} onClose={() => setOpen(false)} />
    </>
  )
}

function MobileDrawer() {
  const open = useUi((s) => s.navOpen)
  const setOpen = useUi((s) => s.setNavOpen)
  const setHelp = useUi((s) => s.setHelpOpen)
  const location = useLocation()
  useEffect(() => setOpen(false), [location.pathname, setOpen])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div className="absolute inset-0 animate-fade-in bg-brand-950/40" onClick={() => setOpen(false)} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label="Menu" className="absolute inset-y-0 left-0 flex w-[86%] max-w-xs animate-fade-in flex-col bg-surface pt-[env(safe-area-inset-top)] shadow-[var(--shadow-pop)]">
        <div className="flex h-16 items-center justify-between border-b border-line px-4">
          <Brand onClick={() => setOpen(false)} />
          <IconButton icon={X} label="Close menu" onClick={() => setOpen(false)} />
        </div>
        <SidebarNav onNavigate={() => setOpen(false)} />
        <div className="px-3 pb-2">
          <button type="button" onClick={() => { setOpen(false); setHelp(true) }} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-ink-2 hover:bg-sunken">
            <CircleHelp className="size-[18px] text-subtle" /> Help & guided walkthrough
          </button>
        </div>
        <SidebarFooter />
      </div>
    </div>
  )
}

function BottomNav() {
  const items = NAV.slice(0, 5)
  const setNavOpen = useUi((s) => s.setNavOpen)
  const navOpen = useUi((s) => s.navOpen)
  const { pathname } = useLocation()
  const moreActive = navOpen || !items.some((n) => (n.to === '/' ? pathname === '/' : pathname.startsWith(n.to)))
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/97 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden no-print">
      <ul className="grid grid-cols-6">
        {items.map((n) => (
          <li key={n.to}>
            <NavLink
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) => cn('flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium', isActive ? 'text-brand-800' : 'text-muted')}
            >
              {({ isActive }) => (
                <>
                  <span className={cn('grid h-7 w-12 place-items-center rounded-full transition-colors', isActive && 'bg-brand-100')}>
                    <n.icon className="size-5" aria-hidden />
                  </span>
                  {n.short}
                </>
              )}
            </NavLink>
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={() => setNavOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={navOpen}
            className={cn('flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium', moreActive ? 'text-brand-800' : 'text-muted')}
          >
            <span className={cn('grid h-7 w-12 place-items-center rounded-full transition-colors', moreActive && 'bg-brand-100')}>
              <MenuIcon className="size-5" aria-hidden />
            </span>
            More
          </button>
        </li>
      </ul>
    </nav>
  )
}

export function PageLoader() {
  return (
    <div className="grid min-h-[40vh] place-items-center text-muted" role="status">
      <Loader2 className="size-6 animate-spin" aria-label="Loading" />
    </div>
  )
}

export function AppShell({ children }: { children?: ReactNode }) {
  const location = useLocation()
  const tourOpen = useAppStore((s) => s.session.tour.active && s.session.tour.expanded)
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location.pathname])
  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[80] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow">
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line bg-surface lg:flex no-print">
        <div className="flex h-16 items-center border-b border-line px-5">
          <Brand />
        </div>
        <SidebarNav />
        <SidebarFooter />
      </aside>
      <MobileDrawer />
      <div className="lg:pl-64">
        <Topbar />
        <div className="border-b border-amber-200/70 bg-amber-50 px-4 py-1.5 lg:hidden no-print">
          <DemoLabel className="justify-center text-[10px]" />
        </div>
        {/* While the walkthrough panel is open, extra bottom space lets any content under it be scrolled clear. */}
        <main id="main" className={cn('mx-auto w-full max-w-[1400px] px-4 pt-5 sm:px-6 sm:pt-6 lg:px-8', tourOpen ? 'pb-[28rem] lg:pb-[26rem]' : 'pb-28 lg:pb-12')}>
          <Suspense fallback={<PageLoader />}>{children ?? <Outlet />}</Suspense>
        </main>
      </div>
      <BottomNav />
      <GlobalSearch />
      <TourPanel />
    </div>
  )
}

