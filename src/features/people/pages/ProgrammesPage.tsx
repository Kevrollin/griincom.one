import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { HandHeart, Pencil, Plus } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Notice } from '@/components/ui/Field'
import { useDatabase } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { beneficiarySupport } from '@/services/analytics'
import { linkCls } from '@/features/common/entities'
import { fmtDate } from '@/utils/dates'
import { fmtQty } from '@/utils/format'

export function ProgrammesPage() {
  const db = useDatabase()
  const openForm = useUi((s) => s.openForm)
  const support = useMemo(() => beneficiarySupport(db), [db])
  return (
    <div className="space-y-6">
      <Notice>Programme names and partners are demonstration examples. Distributions under a programme reduce stock but are never counted as sales.</Notice>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {support.map(({ programme: p, enrolled, beneficiaries, distributions, items }) => (
          <Card key={p.id} as="article" className="flex flex-col p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-xs text-muted">{p.code}</p>
                <h2 className="text-base font-semibold">{p.name}</h2>
              </div>
              <Badge tone={p.status === 'active' ? 'green' : 'neutral'}>{p.status === 'active' ? 'Active' : 'Closed'}</Badge>
            </div>
            <p className="mt-1 text-xs text-muted">{p.partner ? `With ${p.partner} · ` : ''}since {fmtDate(p.startDate)}</p>
            <p className="mt-2 text-sm leading-6 text-ink-2">{p.description}</p>
            <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
              <div><dt className="text-xs text-muted">Enrolled</dt><dd className="font-display text-lg font-semibold">{enrolled}</dd></div>
              <div><dt className="text-xs text-muted">Reached</dt><dd className="font-display text-lg font-semibold">{beneficiaries}</dd></div>
              <div><dt className="text-xs text-muted">Distributions</dt><dd className="font-display text-lg font-semibold">{distributions}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-muted">{items.length ? `Given: ${items.map((i) => `${fmtQty(i.qty, i.item.unit)} ${i.item.name}`).join(', ')}` : 'Nothing distributed yet.'}</p>
            <div className="mt-auto flex flex-wrap gap-2 pt-4">
              <Button size="sm" variant="primary" icon={HandHeart} disabled={p.status !== 'active'} onClick={() => openForm('distribution', { programmeId: p.id })}>Record distribution</Button>
              <Button size="sm" variant="ghost" icon={Pencil} onClick={() => openForm('programme', { programmeId: p.id })}>Edit</Button>
            </div>
          </Card>
        ))}
        <button type="button" onClick={() => openForm('programme')} className="card flex min-h-56 flex-col items-center justify-center gap-2 border-dashed text-muted hover:border-brand-300 hover:text-brand-800">
          <Plus className="size-6" aria-hidden />
          <span className="text-sm font-medium">New programme</span>
        </button>
      </div>
      <p className="text-sm text-muted">
        See every distribution in <Link to="/inventory/distributions" className={linkCls}>Inventory › Distributions</Link>.
      </p>
    </div>
  )
}
