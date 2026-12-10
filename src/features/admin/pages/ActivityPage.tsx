import { useMemo, useState } from 'react'
import type { EntityType } from '@/types'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Toolbar } from '@/components/ui/Layout'
import { FilterSelect, SearchInput } from '@/components/ui/SearchInput'
import { useDatabase } from '@/store/hooks'
import { ActivityFeed } from '@/features/common/ActivityFeed'
import { userName } from '@/features/common/entities'
import { matchesQuery } from '@/utils/text'
import { downloadCsv } from '@/utils/csv'

const ENTITY_LABELS: Partial<Record<EntityType, string>> = {
  person: 'People',
  organisation: 'Organisations',
  source: 'Waste sources',
  collection: 'Collections',
  reception: 'Receiving',
  lot: 'Stock lots',
  item: 'Items',
  batch: 'Production',
  inspection: 'Quality',
  order: 'Orders',
  payment: 'Payments',
  distribution: 'Distributions',
  adjustment: 'Stock adjustments',
  programme: 'Programmes',
  settings: 'Settings',
}

export function ActivityPage() {
  const db = useDatabase()
  const [q, setQ] = useState('')
  const [userId, setUserId] = useState('')
  const [entity, setEntity] = useState('')
  const [limit, setLimit] = useState(60)
  const rows = useMemo(() => db.activity.filter((a) => (!userId || a.userId === userId) && (!entity || a.entityType === entity) && matchesQuery(q, a.summary)), [db.activity, userId, entity, q])
  return (
    <Card>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search the log…" className="sm:w-72" />
        <FilterSelect label="User" value={userId} onChange={setUserId} options={[{ value: '', label: 'All users' }, ...db.users.map((u) => ({ value: u.id, label: u.name }))]} />
        <FilterSelect label="Area" value={entity} onChange={setEntity} options={[{ value: '', label: 'All areas' }, ...Object.entries(ENTITY_LABELS).map(([value, label]) => ({ value, label: label! }))]} />
        <Button
          size="sm"
          className="sm:ml-auto"
          onClick={() =>
            downloadCsv('griincom-activity-log', rows, [
              { header: 'When', value: (a) => a.at },
              { header: 'User', value: (a) => userName(db, a.userId) },
              { header: 'Area', value: (a) => ENTITY_LABELS[a.entityType] ?? a.entityType },
              { header: 'Action', value: (a) => a.action },
              { header: 'Summary', value: (a) => a.summary },
            ])
          }
        >
          Export CSV
        </Button>
      </Toolbar>
      <p className="px-4 pt-3 text-xs text-muted sm:px-5">Every change is recorded with who made it and when. {rows.length} entries.</p>
      <ActivityFeed db={db} items={rows.slice(0, limit)} empty="No matching activity." />
      {rows.length > limit && (
        <div className="border-t border-line p-3 text-center">
          <Button variant="ghost" onClick={() => setLimit(limit + 100)}>Show more</Button>
        </div>
      )}
    </Card>
  )
}
