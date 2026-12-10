import { useMemo } from 'react'
import { useDatabase } from '@/store/hooks'
import { itemStockSummary } from '@/services/stock'
import { duplicatePairs } from '@/services/people'

export interface LiveAlert {
  key: string
  title: string
  body: string
  to: string
  count: number
  tone: 'amber' | 'red' | 'green' | 'blue'
}

/** Live "needs attention" items computed from current records. */
export function useAlerts() {
  const db = useDatabase()
  return useMemo(() => {
    const stock = itemStockSummary(db)
    const low = [...stock.values()].filter((s) => s.belowMin && db.settings.lowStockAlerts)
    const awaitingReception = db.collections.filter((c) => c.status === 'collected')
    const awaitingQc = db.inspections.filter((i) => i.decision === 'awaiting' || i.decision === 'quarantined')
    const toDispatch = db.orders.filter((o) => ['reserved', 'partially_dispatched'].includes(o.status))
    const toReserve = db.orders.filter((o) => o.status === 'confirmed')
    const pendingPayments = db.payments.filter((p) => p.status === 'pending')
    const pendingAdjustments = db.adjustments.filter((a) => a.status === 'pending')
    const drafts = db.orders.filter((o) => o.status === 'draft')
    const dups = duplicatePairs(db)
    const alerts: LiveAlert[] = []
    if (awaitingReception.length)
      alerts.push({ key: 'reception', title: 'Waste waiting to be received', body: `${awaitingReception.length} collected load${awaitingReception.length > 1 ? 's' : ''} need weighing at the facility.`, to: '/waste/receive', count: awaitingReception.length, tone: 'amber' })
    if (awaitingQc.length)
      alerts.push({ key: 'qc', title: 'Quality inspections pending', body: `${awaitingQc.length} product lot${awaitingQc.length > 1 ? 's are' : ' is'} quarantined until inspected.`, to: '/production/quality', count: awaitingQc.length, tone: 'amber' })
    if (toDispatch.length) alerts.push({ key: 'dispatch', title: 'Orders ready to dispatch', body: `${toDispatch.length} order${toDispatch.length > 1 ? 's have' : ' has'} reserved stock waiting to leave the store.`, to: '/inventory/orders?status=open', count: toDispatch.length, tone: 'blue' })
    if (toReserve.length) alerts.push({ key: 'reserve', title: 'Orders need stock reserved', body: `${toReserve.length} confirmed order${toReserve.length > 1 ? 's' : ''} without reservations.`, to: '/inventory/orders?status=confirmed', count: toReserve.length, tone: 'blue' })
    if (low.length) alerts.push({ key: 'low', title: 'Low stock', body: low.map((l) => l.item.name).slice(0, 3).join(', ') + (low.length > 3 ? ` and ${low.length - 3} more` : '') + ' below minimum.', to: '/inventory/items?filter=low', count: low.length, tone: 'red' })
    if (pendingPayments.length) alerts.push({ key: 'payments', title: 'Payments to verify', body: `${pendingPayments.length} simulated payment${pendingPayments.length > 1 ? 's' : ''} still pending.`, to: '/inventory/orders?status=unpaid', count: pendingPayments.length, tone: 'amber' })
    if (pendingAdjustments.length) alerts.push({ key: 'adjustments', title: 'Stock adjustments to approve', body: `${pendingAdjustments.length} count difference${pendingAdjustments.length > 1 ? 's' : ''} awaiting approval.`, to: '/inventory/stocktake', count: pendingAdjustments.length, tone: 'amber' })
    if (drafts.length) alerts.push({ key: 'drafts', title: 'Draft orders', body: `${drafts.length} order${drafts.length > 1 ? 's are' : ' is'} not yet confirmed.`, to: '/inventory/orders?status=draft', count: drafts.length, tone: 'blue' })
    if (dups.length) alerts.push({ key: 'dups', title: 'Possible duplicate people', body: `${dups.length} pair${dups.length > 1 ? 's' : ''} of records to review.`, to: '/admin/duplicates', count: dups.length, tone: 'amber' })
    return {
      alerts,
      counts: {
        awaitingReception: awaitingReception.length,
        awaitingQc: awaitingQc.length,
        toDispatch: toDispatch.length,
        low: low.length,
        pendingAdjustments: pendingAdjustments.length,
      },
    }
  }, [db])
}
