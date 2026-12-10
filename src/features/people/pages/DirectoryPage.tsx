import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { UserPlus, Users } from 'lucide-react'
import type { Person } from '@/types'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState, Toolbar } from '@/components/ui/Layout'
import { FilterSelect, SearchInput } from '@/components/ui/SearchInput'
import { useDatabase } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { PERSON_ROLE_LABELS } from '@/data/labels'
import { fmtDate, fmtRelative } from '@/utils/dates'
import { fmtPhone, matchesQuery } from '@/utils/text'
import { downloadCsv } from '@/utils/csv'

const roleTone = { farmer: 'green', beneficiary: 'violet', customer: 'blue' } as const

export function RoleBadges({ person }: { person: Person }) {
  return (
    <span className="flex flex-wrap gap-1">
      {person.roles.map((r) => (
        <Badge key={r} dot={false} tone={roleTone[r]}>
          {PERSON_ROLE_LABELS[r]}
        </Badge>
      ))}
    </span>
  )
}

export function DirectoryPage() {
  const db = useDatabase()
  const navigate = useNavigate()
  const openForm = useUi((s) => s.openForm)
  const [params, setParams] = useSearchParams()
  const role = params.get('role') ?? ''
  const [q, setQ] = useState('')
  const [subcounty, setSubcounty] = useState('')
  const [status, setStatus] = useState('active')
  const lastActivity = useMemo(() => {
    const m = new Map<string, string>()
    for (const a of db.activity) for (const pid of a.personIds ?? []) if (!m.has(pid) || m.get(pid)! < a.at) m.set(pid, a.at)
    return m
  }, [db.activity])
  const subcounties = [...new Set(db.people.map((p) => p.subcounty).filter(Boolean))].sort()
  const rows = db.people.filter((p) => {
    if (role && !p.roles.includes(role as Person['roles'][number])) return false
    if (subcounty && p.subcounty !== subcounty) return false
    if (status && p.status !== status) return false
    const fp = db.farmerProfiles.find((f) => f.personId === p.id)
    const bp = db.beneficiaryProfiles.find((b) => b.personId === p.id)
    return matchesQuery(q, p.fullName, p.phone, p.ref, fp?.ref, bp?.ref, bp?.groupName, p.village, p.ward, fp?.farmerGroup)
  })
  const setRole = (r: string) => setParams(r ? { role: r } : {}, { replace: true })
  const exportCsv = () =>
    downloadCsv('griincom-people', rows, [
      { header: 'Reference', value: (p) => p.ref },
      { header: 'Farmer ID', value: (p) => db.farmerProfiles.find((f) => f.personId === p.id)?.ref },
      { header: 'Beneficiary ID', value: (p) => db.beneficiaryProfiles.find((b) => b.personId === p.id)?.ref },
      { header: 'Full name', value: (p) => p.fullName },
      { header: 'Phone', value: (p) => p.phone },
      { header: 'County', value: (p) => p.county },
      { header: 'Sub-county', value: (p) => p.subcounty },
      { header: 'Ward', value: (p) => p.ward },
      { header: 'Village', value: (p) => p.village },
      { header: 'Roles', value: (p) => p.roles.join(' / ') },
      { header: 'Registered', value: (p) => p.registrationDate },
      { header: 'Status', value: (p) => p.status },
    ])

  return (
    <Card>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Name, phone, GRI-FRM-…, group, village" className="sm:w-80" label="Search people" />
        <FilterSelect label="Role" value={role} onChange={setRole} options={[{ value: '', label: 'All roles' }, { value: 'farmer', label: 'Farmers' }, { value: 'beneficiary', label: 'Beneficiaries' }, { value: 'customer', label: 'Customers' }]} />
        <FilterSelect label="Sub-county" value={subcounty} onChange={setSubcounty} options={[{ value: '', label: 'All areas' }, ...subcounties.map((s) => ({ value: s, label: s }))]} />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: '', label: 'All' }]} />
        <div className="flex gap-2 sm:ml-auto">
          <Button size="sm" onClick={exportCsv}>Export CSV</Button>
          <Button size="sm" variant="primary" icon={UserPlus} onClick={() => openForm('person', { preset: role === 'beneficiary' ? 'beneficiary' : 'farmer', initialName: q })}>Register</Button>
        </div>
      </Toolbar>
      <p className="px-4 pt-3 text-xs text-muted sm:px-5">{rows.length} {rows.length === 1 ? 'person' : 'people'} · registration checks phone number and name so the same person is never entered twice.</p>
      <DataTable<Person>
        rows={rows}
        rowKey={(p) => p.id}
        onRowClick={(p) => navigate(`/people/${p.id}`)}
        initialSort={{ key: 'name', dir: 'asc' }}
        empty={
          <EmptyState compact icon={Users} title="No one matches" action={<Button variant="primary" icon={UserPlus} onClick={() => openForm('person', { initialName: q })}>Register{q ? ` “${q}”` : ' someone new'}</Button>}>
            Check the spelling or search by phone number.
          </EmptyState>
        }
        columns={[
          { key: 'name', header: 'Name', cell: (p) => <span className="flex items-center gap-3"><Avatar name={p.fullName} size="sm" /><span><span className="block font-medium">{p.fullName}</span><span className="block font-mono text-xs text-muted">{db.farmerProfiles.find((f) => f.personId === p.id)?.ref ?? p.ref}</span></span></span>, sortValue: (p) => p.fullName },
          { key: 'phone', header: 'Phone', cell: (p) => <span className="tabular">{fmtPhone(p.phone)}</span>, hideBelow: 'lg' },
          { key: 'area', header: 'Area', cell: (p) => <>{p.subcounty || p.county}<span className="block text-xs text-muted">{[p.ward, p.village].filter(Boolean).join(' · ')}</span></>, sortValue: (p) => `${p.subcounty}${p.ward}` },
          { key: 'roles', header: 'Roles', cell: (p) => <RoleBadges person={p} /> },
          { key: 'reg', header: 'Registered', cell: (p) => fmtDate(p.registrationDate), sortValue: (p) => p.registrationDate, hideBelow: 'xl' },
          { key: 'last', header: 'Last activity', cell: (p) => (lastActivity.get(p.id) ? fmtRelative(lastActivity.get(p.id)!) : '—'), sortValue: (p) => lastActivity.get(p.id) ?? '', hideBelow: 'lg' },
        ]}
        mobileCard={(p) => (
          <div className="flex items-center gap-3">
            <Avatar name={p.fullName} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{p.fullName}</p>
              <p className="truncate text-xs text-muted">{fmtPhone(p.phone)} · {p.subcounty || p.county}</p>
              <div className="mt-1"><RoleBadges person={p} /></div>
            </div>
          </div>
        )}
      />
    </Card>
  )
}
