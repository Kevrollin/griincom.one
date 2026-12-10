import { BarChart3, Factory, LayoutDashboard, Recycle, Settings, Users, Warehouse, type LucideIcon } from 'lucide-react'

export interface NavEntry {
  to: string
  label: string
  short: string
  icon: LucideIcon
  description: string
}

export const NAV: NavEntry[] = [
  { to: '/', label: 'Overview', short: 'Overview', icon: LayoutDashboard, description: 'The whole operation at a glance' },
  { to: '/waste', label: 'Waste Management', short: 'Waste', icon: Recycle, description: 'Sources, collections and receiving' },
  { to: '/production', label: 'Production', short: 'Production', icon: Factory, description: 'Batches, outputs and quality' },
  { to: '/people', label: 'Farmers & Beneficiaries', short: 'People', icon: Users, description: 'One directory of people we serve' },
  { to: '/inventory', label: 'Inventory & Stock', short: 'Stock', icon: Warehouse, description: 'Stock, orders, dispatch and distribution' },
  { to: '/reports', label: 'Reports', short: 'Reports', icon: BarChart3, description: 'Management and comparison reports' },
  { to: '/admin', label: 'Administration', short: 'Admin', icon: Settings, description: 'Settings, users and demo data' },
]
