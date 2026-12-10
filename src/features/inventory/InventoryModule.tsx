import { Route, Routes } from 'react-router-dom'
import { ArrowRightLeft, BookOpen, ClipboardCheck, HandHeart, LayoutGrid, Package, PackagePlus, ShoppingCart } from 'lucide-react'
import { ModuleLayout } from '@/components/layout/ModuleLayout'
import { Button } from '@/components/ui/Button'
import { Menu } from '@/components/ui/Menu'
import { useUi } from '@/store/uiStore'
import { useAlerts } from '@/features/common/useAlerts'
import { NotFound } from '@/features/common/NotFound'
import { InventoryOverview } from './pages/InventoryOverview'
import { ItemsPage } from './pages/ItemsPage'
import { ItemDetail } from './pages/ItemDetail'
import { LotDetail } from './pages/LotDetail'
import { LedgerPage } from './pages/LedgerPage'
import { OrdersPage } from './pages/OrdersPage'
import { OrderDetail } from './pages/OrderDetail'
import { DistributionsPage } from './pages/DistributionsPage'
import { StocktakePage } from './pages/StocktakePage'

export function InventoryModule() {
  const openForm = useUi((s) => s.openForm)
  const { counts } = useAlerts()
  return (
    <Routes>
      <Route
        element={
          <ModuleLayout
            title="Inventory & Stock"
            description="One stock ledger for raw material, packaging and finished products — with orders, dispatch and beneficiary distribution."
            tabs={[
              { to: '/inventory', label: 'Overview', icon: LayoutGrid, end: true },
              { to: '/inventory/items', label: 'Stock items', icon: Package, count: counts.low },
              { to: '/inventory/orders', label: 'Orders', icon: ShoppingCart, count: counts.toDispatch },
              { to: '/inventory/distributions', label: 'Distributions', icon: HandHeart },
              { to: '/inventory/ledger', label: 'Stock ledger', icon: BookOpen },
              { to: '/inventory/stocktake', label: 'Stocktake', icon: ClipboardCheck, count: counts.pendingAdjustments },
            ]}
            actions={
              <>
                <Menu
                  align="right"
                  trigger={({ toggle, ref, open }) => (
                    <Button ref={ref} onClick={toggle} aria-expanded={open} aria-haspopup="menu" icon={PackagePlus}>
                      Stock actions
                    </Button>
                  )}
                  items={[
                    { label: 'Receive purchased stock', description: 'Additives, packaging, supplies', icon: PackagePlus, onSelect: () => openForm('purchase') },
                    { label: 'Transfer between locations', icon: ArrowRightLeft, onSelect: () => openForm('transfer') },
                    { label: 'Record beneficiary distribution', icon: HandHeart, onSelect: () => openForm('distribution') },
                    { label: 'Request write-off', description: 'Damage or expiry — needs approval', icon: ClipboardCheck, onSelect: () => openForm('writeOff') },
                  ]}
                />
                <Button variant="primary" icon={ShoppingCart} onClick={() => openForm('order')}>New order</Button>
              </>
            }
          />
        }
      >
        <Route index element={<InventoryOverview />} />
        <Route path="items" element={<ItemsPage />} />
        <Route path="orders" element={<OrdersPage />} />
        <Route path="distributions" element={<DistributionsPage />} />
        <Route path="ledger" element={<LedgerPage />} />
        <Route path="stocktake" element={<StocktakePage />} />
      </Route>
      <Route path="items/:id" element={<ItemDetail />} />
      <Route path="lots/:id" element={<LotDetail />} />
      <Route path="orders/:id" element={<OrderDetail />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
