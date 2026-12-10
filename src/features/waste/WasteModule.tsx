import { Route, Routes } from 'react-router-dom'
import { CalendarPlus, ClipboardList, LayoutGrid, Layers, MapPin, Scale } from 'lucide-react'
import { ModuleLayout } from '@/components/layout/ModuleLayout'
import { Button } from '@/components/ui/Button'
import { useUi } from '@/store/uiStore'
import { useAlerts } from '@/features/common/useAlerts'
import { NotFound } from '@/features/common/NotFound'
import { WasteOverview } from './pages/WasteOverview'
import { SourcesPage, SourceDetail } from './pages/Sources'
import { CollectionsPage, CollectionDetail } from './pages/Collections'
import { ReceivePage, ReceptionDetail, RawStockPage } from './pages/Receiving'

export function WasteModule() {
  const openForm = useUi((s) => s.openForm)
  const { counts } = useAlerts()
  const tabs = [
    { to: '/waste', label: 'Overview', icon: LayoutGrid, end: true },
    { to: '/waste/sources', label: 'Sources', icon: MapPin },
    { to: '/waste/collections', label: 'Collections', icon: ClipboardList },
    { to: '/waste/receive', label: 'Receive waste', icon: Scale, count: counts.awaitingReception },
    { to: '/waste/raw-stock', label: 'Raw material stock', icon: Layers },
  ]
  return (
    <Routes>
      <Route
        element={
          <ModuleLayout
            title="Waste Management"
            description="Where organic waste comes from, how it is collected, and what is accepted at the facility."
            tabs={tabs}
            actions={
              <>
                <Button icon={CalendarPlus} onClick={() => openForm('collection')}>Schedule collection</Button>
                <Button variant="primary" icon={Scale} onClick={() => openForm('reception')}>Receive waste</Button>
              </>
            }
          />
        }
      >
        <Route index element={<WasteOverview />} />
        <Route path="sources" element={<SourcesPage />} />
        <Route path="collections" element={<CollectionsPage />} />
        <Route path="receive" element={<ReceivePage />} />
        <Route path="raw-stock" element={<RawStockPage />} />
      </Route>
      <Route path="sources/:id" element={<SourceDetail />} />
      <Route path="collections/:id" element={<CollectionDetail />} />
      <Route path="receptions/:id" element={<ReceptionDetail />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
