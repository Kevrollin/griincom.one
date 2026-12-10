import { lazy, type ComponentType } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { FormHost } from '@/features/common/FormHost'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Toaster } from '@/components/ui/Toaster'
import { WelcomeDialog } from '@/features/dashboard/WelcomeDialog'
import { NotFound } from '@/features/common/NotFound'

/** Lazy-load a named export so each module ships as its own chunk. */
function lazyNamed<M extends Record<string, unknown>, K extends keyof M>(loader: () => Promise<M>, name: K) {
  return lazy(async () => ({ default: (await loader())[name] as ComponentType }))
}

const OverviewPage = lazyNamed(() => import('@/features/dashboard/OverviewPage'), 'OverviewPage')
const WasteModule = lazyNamed(() => import('@/features/waste/WasteModule'), 'WasteModule')
const ProductionModule = lazyNamed(() => import('@/features/production/ProductionModule'), 'ProductionModule')
const PeopleModule = lazyNamed(() => import('@/features/people/PeopleModule'), 'PeopleModule')
const InventoryModule = lazyNamed(() => import('@/features/inventory/InventoryModule'), 'InventoryModule')
const ReportsModule = lazyNamed(() => import('@/features/reports/ReportsModule'), 'ReportsModule')
const AdminModule = lazyNamed(() => import('@/features/admin/AdminModule'), 'AdminModule')

export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<OverviewPage />} />
          <Route path="waste/*" element={<WasteModule />} />
          <Route path="production/*" element={<ProductionModule />} />
          <Route path="people/*" element={<PeopleModule />} />
          <Route path="inventory/*" element={<InventoryModule />} />
          <Route path="reports/*" element={<ReportsModule />} />
          <Route path="admin/*" element={<AdminModule />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
      <FormHost />
      <ConfirmDialog />
      <Toaster />
      <WelcomeDialog />
    </HashRouter>
  )
}
