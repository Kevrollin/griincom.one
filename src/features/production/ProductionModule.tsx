import { Route, Routes } from 'react-router-dom'
import { Factory, FlaskConical, LayoutGrid, Leaf, ListChecks } from 'lucide-react'
import { ModuleLayout } from '@/components/layout/ModuleLayout'
import { Button } from '@/components/ui/Button'
import { useUi } from '@/store/uiStore'
import { useAlerts } from '@/features/common/useAlerts'
import { NotFound } from '@/features/common/NotFound'
import { ProductionOverview } from './pages/ProductionOverview'
import { BatchesPage } from './pages/BatchesPage'
import { BatchDetail } from './pages/BatchDetail'
import { QualityPage } from './pages/QualityPage'
import { ProductsPage } from './pages/ProductsPage'

export function ProductionModule() {
  const openForm = useUi((s) => s.openForm)
  const { counts } = useAlerts()
  return (
    <Routes>
      <Route
        element={
          <ModuleLayout
            title="Production"
            description="Batches turn received raw material into Griincom products. Every output stays quarantined until quality control approves it."
            tabs={[
              { to: '/production', label: 'Overview', icon: LayoutGrid, end: true },
              { to: '/production/batches', label: 'Batches', icon: ListChecks },
              { to: '/production/quality', label: 'Quality control', icon: FlaskConical, count: counts.awaitingQc },
              { to: '/production/products', label: 'Products', icon: Leaf },
            ]}
            actions={<Button variant="primary" icon={Factory} onClick={() => openForm('batch')}>New batch</Button>}
          />
        }
      >
        <Route index element={<ProductionOverview />} />
        <Route path="batches" element={<BatchesPage />} />
        <Route path="quality" element={<QualityPage />} />
        <Route path="products" element={<ProductsPage />} />
      </Route>
      <Route path="batches/:id" element={<BatchDetail />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
