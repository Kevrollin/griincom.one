import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { HandHeart, ShoppingBag, Sprout, UserPlus, Users } from 'lucide-react'
import { Stat } from '@/components/ui/Layout'
import { Card, CardHeader } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Avatar'
import { useDatabase } from '@/store/hooks'
import { MiniTable, RankBars } from '@/features/common/charts'
import { beneficiarySupport, customerPurchases, peopleSummary } from '@/services/analytics'
import { PERSON_ROLE_LABELS } from '@/data/labels'
import { fmtDate } from '@/utils/dates'
import { fmtKes, fmtQty } from '@/utils/format'

export function PeopleOverview() {
  const db = useDatabase()
  const d = useMemo(() => ({ s: peopleSummary(db), buyers: customerPurchases(db).slice(0, 6), support: beneficiarySupport(db) }), [db])
  const recent = [...db.people].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)
  const s = d.s

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-5">
        <Stat label="People in directory" icon={Users} value={s.people} sub="each registered once" to="/people/directory" />
        <Stat label="Farmers" icon={Sprout} value={s.farmers} sub={`${s.activeFarmers} active`} to="/people/directory?role=farmer" />
        <Stat label="Beneficiaries" icon={HandHeart} value={s.beneficiaries} sub={`${s.farmerBeneficiaries} are also farmers`} to="/people/directory?role=beneficiary" />
        <Stat label="Customers" icon={ShoppingBag} value={s.customers} sub={`${s.farmerCustomers} farmers have bought products`} to="/people/directory?role=customer" />
        <Stat label="New in last 30 days" icon={UserPlus} value={s.newLast30} tone="neutral" />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Farmers by sub-county" />
          <div className="px-4 pb-5 sm:px-5">
            <RankBars unit="" rows={s.bySubcounty.slice(0, 8).map((r) => ({ key: r.name, label: r.name, value: r.count }))} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Top customers" description="By order value (demo prices)" actions={<ButtonLink to="/reports/sales" size="sm" variant="ghost">Report</ButtonLink>} />
          <ul className="divide-y divide-line border-t border-line">
            {d.buyers.map((b) => (
              <li key={b.key}>
                <Link to={b.kind === 'person' ? `/people/${b.id}` : `/people/organisations/${b.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunken/60 sm:px-5">
                  <Avatar name={b.name} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{b.name}</span>
                    <span className="block text-xs text-muted">{b.orders} order{b.orders > 1 ? 's' : ''}{b.isFarmer ? ' · farmer' : b.kind === 'organisation' ? ' · organisation' : ''}</span>
                  </span>
                  <span className="text-sm font-medium tabular">{fmtKes(b.value)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Recently registered" actions={<ButtonLink to="/people/directory" size="sm" variant="ghost">Directory</ButtonLink>} />
          <ul className="divide-y divide-line border-t border-line">
            {recent.map((p) => (
              <li key={p.id}>
                <Link to={`/people/${p.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunken/60 sm:px-5">
                  <Avatar name={p.fullName} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.fullName}</span>
                    <span className="block text-xs text-muted">{fmtDate(p.registrationDate)} · {p.subcounty || p.county}</span>
                  </span>
                  <span className="flex flex-wrap justify-end gap-1">
                    {p.roles.map((r) => <Badge key={r} dot={false} tone={r === 'farmer' ? 'green' : r === 'beneficiary' ? 'violet' : 'blue'}>{PERSON_ROLE_LABELS[r]}</Badge>)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card>
        <CardHeader title="Programme support" description="Products given to beneficiaries — no revenue is recorded" actions={<ButtonLink to="/people/programmes" size="sm" variant="ghost">Programmes</ButtonLink>} />
        <div className="px-5 pb-5">
          <MiniTable
            columns={['Programme', 'Enrolled', 'Reached', 'Distributions', 'Products given']}
            rows={d.support.map((p) => [p.programme.name, p.enrolled, p.beneficiaries, p.distributions, p.items.map((i) => `${fmtQty(i.qty, i.item.unit)} ${i.item.name}`).join(', ') || '—'])}
          />
        </div>
      </Card>
    </div>
  )
}
