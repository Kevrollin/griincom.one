import { useMemo, useState } from 'react'
import type { MovementType } from '@/types'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Toolbar } from '@/components/ui/Layout'
import { FilterSelect, SearchInput } from '@/components/ui/SearchInput'
import { useDatabase } from '@/store/hooks'
import { PeriodControl, usePeriod } from '@/features/common/period'
import { MOVEMENT_LABELS } from '@/data/labels'
import { inRange, nairobiDateKey } from '@/utils/dates'
import { matchesQuery } from '@/utils/text'
import { downloadCsv } from '@/utils/csv'
import { fmtNumber } from '@/utils/format'
import { MovementsTable, relatedRecord } from './MovementsTable'
import { userName } from '@/features/common/entities'

export function LedgerPage() {
  const db = useDatabase()
  const ps = usePeriod('90d')
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [itemId, setItemId] = useState('')
  const [locationId, setLocationId] = useState('')
  const rows = useMemo(
    () =>
      db.movements.filter((m) => {
        if (!inRange(nairobiDateKey(m.at), ps.period.from, ps.period.to)) return false
        if (type && m.type !== type) return false
        if (itemId && m.itemId !== itemId) return false
        if (locationId && m.fromLocationId !== locationId && m.toLocationId !== locationId) return false
        return matchesQuery(q, m.ref, m.counterparty, m.notes, db.lots.find((l) => l.id === m.lotId)?.code, relatedRecord(db, m).label)
      }),
    [db, ps.period.from, ps.period.to, type, itemId, locationId, q],
  )
  const inQty = rows.filter((m) => m.quantity > 0).length
  const exportCsv = () =>
    downloadCsv('griincom-stock-ledger', rows, [
      { header: 'Movement ref', value: (m) => m.ref },
      { header: 'Date/time', value: (m) => m.at },
      { header: 'Type', value: (m) => MOVEMENT_LABELS[m.type].label },
      { header: 'Item', value: (m) => db.items.find((i) => i.id === m.itemId)?.name },
      { header: 'Unit', value: (m) => db.items.find((i) => i.id === m.itemId)?.unit },
      { header: 'Lot', value: (m) => db.lots.find((l) => l.id === m.lotId)?.code },
      { header: 'Quantity', value: (m) => m.quantity },
      { header: 'From location', value: (m) => db.locations.find((l) => l.id === m.fromLocationId)?.name },
      { header: 'To location', value: (m) => db.locations.find((l) => l.id === m.toLocationId)?.name },
      { header: 'Related record', value: (m) => relatedRecord(db, m).label },
      { header: 'Counterparty', value: (m) => m.counterparty },
      { header: 'User', value: (m) => userName(db, m.userId) },
      { header: 'Notes', value: (m) => m.notes },
    ])

  return (
    <div className="space-y-4">
      <PeriodControl state={ps} allowCustom />
      <Card>
        <Toolbar>
          <SearchInput value={q} onChange={setQ} placeholder="Search ref, lot, customer, batch…" className="sm:w-72" />
          <FilterSelect label="Movement type" value={type} onChange={setType} options={[{ value: '', label: 'All movements' }, ...(Object.keys(MOVEMENT_LABELS) as MovementType[]).map((k) => ({ value: k, label: MOVEMENT_LABELS[k].label }))]} />
          <FilterSelect label="Item" value={itemId} onChange={setItemId} options={[{ value: '', label: 'All items' }, ...db.items.map((i) => ({ value: i.id, label: i.name }))]} />
          <FilterSelect label="Location" value={locationId} onChange={setLocationId} options={[{ value: '', label: 'All locations' }, ...db.locations.map((l) => ({ value: l.id, label: l.name }))]} />
          <Button size="sm" className="sm:ml-auto" onClick={exportCsv}>Export CSV</Button>
        </Toolbar>
        <p className="px-4 pt-3 text-xs text-muted sm:px-5">
          {fmtNumber(rows.length, 0)} movements · {inQty} into stock, {rows.length - inQty} out. Stock is never edited directly — every change is a movement here.
        </p>
        <MovementsTable db={db} rows={rows} />
      </Card>
    </div>
  )
}
