import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Users } from 'lucide-react'
import type { Person } from '@/types'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/Layout'
import { Notice } from '@/components/ui/Field'
import { useDatabase, useTx } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { dismissDuplicate, duplicatePairs, markAsDuplicate } from '@/services/people'
import { PermissionNote } from '@/features/common/PermissionNote'
import { RoleBadges } from '@/features/people/pages/DirectoryPage'
import { linkCls } from '@/features/common/entities'
import { fmtDate } from '@/utils/dates'
import { fmtPhone } from '@/utils/text'

export function DuplicatesPage() {
  const db = useDatabase()
  const tx = useTx()
  const askConfirm = useUi((s) => s.askConfirm)
  const pairs = useMemo(() => duplicatePairs(db), [db])

  const summary = (p: Person) => {
    const orders = db.orders.filter((o) => o.customer.kind === 'person' && o.customer.id === p.id).length
    const dist = db.distributions.filter((d) => d.personId === p.id).length
    return { orders, dist, fp: db.farmerProfiles.find((f) => f.personId === p.id), bp: db.beneficiaryProfiles.find((b) => b.personId === p.id) }
  }
  const keepOne = (keep: Person, dup: Person) =>
    askConfirm({
      title: `Keep ${keep.fullName} (${keep.ref})?`,
      body: `${dup.fullName} (${dup.ref}) will be marked inactive and noted as a duplicate. Its history is kept for review — nothing is merged automatically.`,
      confirmLabel: 'Mark as duplicate',
      tone: 'danger',
      onConfirm: () => tx((d, ctx) => markAsDuplicate(d, ctx, dup.id, keep.id), { success: 'Duplicate resolved', successBody: `${dup.ref} is now inactive.` }).ok,
    })

  return (
    <div className="space-y-4">
      <PermissionNote permission="people.resolveDuplicates" />
      <Notice title="How duplicates are handled">
        Registration already blocks exact phone matches and warns on similar names. Pairs that still look alike are listed here for an authorised person to decide. The system never merges records on its own.
      </Notice>
      {pairs.length === 0 ? (
        <Card>
          <EmptyState icon={CheckCircle2} title="No possible duplicates">Every person in the directory appears to be unique.</EmptyState>
        </Card>
      ) : (
        pairs.map(({ a, b, reason, score }) => (
          <Card key={`${a.id}-${b.id}`} className="p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Users className="size-4 text-muted" aria-hidden />
              <p className="text-sm font-medium">Possible duplicate</p>
              <Badge tone={reason === 'phone' ? 'red' : 'amber'}>{reason === 'phone' ? 'Same phone number' : `Similar name (${Math.round(score * 100)}% match)`}</Badge>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {[a, b].map((p) => {
                const s = summary(p)
                return (
                  <div key={p.id} className="rounded-xl border border-line p-4">
                    <Link to={`/people/${p.id}`} className={linkCls}>{p.fullName}</Link>
                    <p className="font-mono text-xs text-muted">{p.ref}{s.fp ? ` · ${s.fp.ref}` : ''}{s.bp ? ` · ${s.bp.ref}` : ''}</p>
                    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      <dt className="text-muted">Phone</dt><dd>{fmtPhone(p.phone)}</dd>
                      <dt className="text-muted">Location</dt><dd>{[p.village, p.ward, p.subcounty].filter(Boolean).join(', ') || p.county}</dd>
                      <dt className="text-muted">Registered</dt><dd>{fmtDate(p.registrationDate)} · {p.registrationSource}</dd>
                      <dt className="text-muted">History</dt><dd>{s.orders} orders · {s.dist} distributions</dd>
                    </dl>
                    <div className="mt-2"><RoleBadges person={p} /></div>
                    <Button size="sm" className="mt-3" onClick={() => keepOne(p, p.id === a.id ? b : a)}>Keep this record</Button>
                  </div>
                )
              })}
            </div>
            <div className="mt-3 flex justify-end">
              <Button variant="primary" onClick={() => tx((d, ctx) => dismissDuplicate(d, ctx, a.id, b.id), { success: 'Marked as different people', successBody: 'This pair will not be flagged again.' })}>
                Different people — keep both
              </Button>
            </div>
          </Card>
        ))
      )}
    </div>
  )
}
