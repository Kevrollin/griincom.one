import { Route, Routes } from 'react-router-dom'
import { Building2, HandHeart, LayoutGrid, Sprout, Users } from 'lucide-react'
import { ModuleLayout } from '@/components/layout/ModuleLayout'
import { Button } from '@/components/ui/Button'
import { useUi } from '@/store/uiStore'
import { NotFound } from '@/features/common/NotFound'
import { PeopleOverview } from './pages/PeopleOverview'
import { DirectoryPage } from './pages/DirectoryPage'
import { PersonProfile } from './pages/PersonProfile'
import { OrganisationsPage, OrganisationDetail } from './pages/Organisations'
import { ProgrammesPage } from './pages/ProgrammesPage'

export function PeopleModule() {
  const openForm = useUi((s) => s.openForm)
  return (
    <Routes>
      <Route
        element={
          <ModuleLayout
            title="Farmers & Beneficiaries"
            description="One directory for everyone Griincom serves. A person is registered once and can be a farmer, a customer and a beneficiary at the same time."
            tabs={[
              { to: '/people', label: 'Overview', icon: LayoutGrid, end: true },
              { to: '/people/directory', label: 'Directory', icon: Users },
              { to: '/people/organisations', label: 'Organisations', icon: Building2 },
              { to: '/people/programmes', label: 'Programmes', icon: HandHeart },
            ]}
            actions={
              <>
                <Button icon={HandHeart} onClick={() => openForm('person', { preset: 'beneficiary' })}>Register beneficiary</Button>
                <Button variant="primary" icon={Sprout} onClick={() => openForm('person', { preset: 'farmer' })}>Register farmer</Button>
              </>
            }
          />
        }
      >
        <Route index element={<PeopleOverview />} />
        <Route path="directory" element={<DirectoryPage />} />
        <Route path="organisations" element={<OrganisationsPage />} />
        <Route path="programmes" element={<ProgrammesPage />} />
      </Route>
      <Route path="organisations/:id" element={<OrganisationDetail />} />
      <Route path=":id" element={<PersonProfile />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
