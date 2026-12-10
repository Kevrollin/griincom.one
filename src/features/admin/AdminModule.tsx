import { Route, Routes } from 'react-router-dom'
import { Copy, Database as DbIcon, History, ListTree, Settings, Tags, Users } from 'lucide-react'
import { ModuleLayout } from '@/components/layout/ModuleLayout'
import { NotFound } from '@/features/common/NotFound'
import { useAlerts } from '@/features/common/useAlerts'
import { UsersPage } from './pages/UsersPage'
import { SettingsPage } from './pages/SettingsPage'
import { MasterDataPage } from './pages/MasterDataPage'
import { ProductsAdminPage } from './pages/ProductsAdminPage'
import { DuplicatesPage } from './pages/DuplicatesPage'
import { ActivityPage } from './pages/ActivityPage'
import { DataPage } from './pages/DataPage'

export function AdminModule() {
  const { alerts } = useAlerts()
  const dups = alerts.find((a) => a.key === 'dups')?.count ?? 0
  return (
    <Routes>
      <Route
        element={
          <ModuleLayout
            title="Administration"
            description="Users and roles, settings, reference data and the demonstration dataset."
            tabs={[
              { to: '/admin', label: 'Users & roles', icon: Users, end: true },
              { to: '/admin/settings', label: 'Settings', icon: Settings },
              { to: '/admin/master-data', label: 'Reference data', icon: ListTree },
              { to: '/admin/products', label: 'Products & prices', icon: Tags },
              { to: '/admin/duplicates', label: 'Duplicate review', icon: Copy, count: dups },
              { to: '/admin/activity', label: 'Activity log', icon: History },
              { to: '/admin/data', label: 'Demo data', icon: DbIcon },
            ]}
          />
        }
      >
        <Route index element={<UsersPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="master-data" element={<MasterDataPage />} />
        <Route path="products" element={<ProductsAdminPage />} />
        <Route path="duplicates" element={<DuplicatesPage />} />
        <Route path="activity" element={<ActivityPage />} />
        <Route path="data" element={<DataPage />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
