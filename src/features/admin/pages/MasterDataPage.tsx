import { useMemo } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { useDatabase } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { allLotViews } from '@/services/stock'
import { PermissionNote } from '@/features/common/PermissionNote'
import { fmtDate } from '@/utils/dates'

export function MasterDataPage() {
  const db = useDatabase()
  const openForm = useUi((s) => s.openForm)
  const lotsPerLocation = useMemo(() => {
    const m = new Map<string, number>()
    for (const v of allLotViews(db)) if (v.onHand > 0) m.set(v.lot.locationId, (m.get(v.lot.locationId) ?? 0) + 1)
    return m
  }, [db])
  const row = 'flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5'
  return (
    <div className="space-y-6">
      <PermissionNote permission="settings.manage" />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Stock locations" actions={<Button size="sm" icon={Plus} onClick={() => openForm('location')}>Add</Button>} />
          <ul className="divide-y divide-line border-t border-line">
            {db.locations.map((l) => (
              <li key={l.id} className={row}>
                <span className="w-16 shrink-0 font-mono text-xs text-muted">{l.code}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{l.name}</span>
                  <span className="block text-xs text-muted">{l.description || '—'} · {lotsPerLocation.get(l.id) ?? 0} lots in stock</span>
                </span>
                {!l.active && <Badge>Inactive</Badge>}
                <Button size="sm" variant="ghost" icon={Pencil} aria-label={`Edit ${l.name}`} onClick={() => openForm('location', { locationId: l.id })} />
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Vehicles" actions={<Button size="sm" icon={Plus} onClick={() => openForm('vehicle')}>Add</Button>} />
          <ul className="divide-y divide-line border-t border-line">
            {db.vehicles.map((v) => (
              <li key={v.id} className={row}>
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-sm font-medium">{v.registration}</span>
                  <span className="block text-xs text-muted">{v.description || '—'}</span>
                </span>
                {!v.active && <Badge>Out of service</Badge>}
                <Button size="sm" variant="ghost" icon={Pencil} aria-label={`Edit ${v.registration}`} onClick={() => openForm('vehicle', { vehicleId: v.id })} />
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Programmes" actions={<Button size="sm" icon={Plus} onClick={() => openForm('programme')}>Add</Button>} />
          <ul className="divide-y divide-line border-t border-line">
            {db.programmes.map((p) => (
              <li key={p.id} className={row}>
                <span className="w-16 shrink-0 font-mono text-xs text-muted">{p.code}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{p.name}</span>
                  <span className="block text-xs text-muted">{p.partner || 'No partner'} · since {fmtDate(p.startDate)}</span>
                </span>
                <Badge tone={p.status === 'active' ? 'green' : 'neutral'}>{p.status === 'active' ? 'Active' : 'Closed'}</Badge>
                <Button size="sm" variant="ghost" icon={Pencil} aria-label={`Edit ${p.name}`} onClick={() => openForm('programme', { programmeId: p.id })} />
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Production processes" description="Stage templates copied into new batches" />
          <ul className="divide-y divide-line border-t border-line">
            {db.processes.map((p) => (
              <li key={p.id} className="px-4 py-3 sm:px-5">
                <p className="text-sm font-medium">{p.name}</p>
                <p className="text-xs text-muted">{p.stages.join(' → ')}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  )
}
