import type { RoleKey } from '@/types'

export type Permission =
  | 'waste.manage'
  | 'waste.receive'
  | 'production.manage'
  | 'quality.decide'
  | 'people.register'
  | 'people.resolveDuplicates'
  | 'orders.manage'
  | 'orders.payments'
  | 'stock.dispatch'
  | 'stock.receive'
  | 'stock.transfer'
  | 'stock.count'
  | 'stock.approveAdjustments'
  | 'distribution.record'
  | 'settings.manage'
  | 'demo.reset'

const ALL: Permission[] = [
  'waste.manage', 'waste.receive', 'production.manage', 'quality.decide', 'people.register',
  'people.resolveDuplicates', 'orders.manage', 'orders.payments', 'stock.dispatch', 'stock.receive',
  'stock.transfer', 'stock.count', 'stock.approveAdjustments', 'distribution.record', 'settings.manage', 'demo.reset',
]

export const ROLE_PERMISSIONS: Record<RoleKey, Permission[]> = {
  administrator: ALL,
  management: ['people.register', 'people.resolveDuplicates', 'orders.manage', 'orders.payments', 'stock.approveAdjustments', 'demo.reset'],
  operations: ['waste.manage', 'waste.receive', 'people.register'],
  production: ['production.manage', 'stock.transfer'],
  quality: ['quality.decide'],
  stores: ['waste.receive', 'stock.dispatch', 'stock.receive', 'stock.transfer', 'stock.count', 'orders.manage', 'orders.payments', 'distribution.record', 'people.register'],
  field: ['people.register', 'people.resolveDuplicates', 'orders.manage', 'distribution.record'],
}

export const PERMISSION_LABELS: Record<Permission, string> = {
  'waste.manage': 'Manage waste sources and collections',
  'waste.receive': 'Receive and weigh waste',
  'production.manage': 'Run production batches',
  'quality.decide': 'Make quality decisions',
  'people.register': 'Register farmers, beneficiaries and customers',
  'people.resolveDuplicates': 'Resolve possible duplicate people',
  'orders.manage': 'Create and confirm orders',
  'orders.payments': 'Record payments',
  'stock.dispatch': 'Dispatch orders',
  'stock.receive': 'Receive purchased materials',
  'stock.transfer': 'Transfer stock between locations',
  'stock.count': 'Record stocktakes and write-offs',
  'stock.approveAdjustments': 'Approve stock adjustments',
  'distribution.record': 'Record beneficiary distributions',
  'settings.manage': 'Change system settings',
  'demo.reset': 'Reset demonstration data',
}

export function roleCan(role: RoleKey, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission)
}
