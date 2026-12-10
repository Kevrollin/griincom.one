import { useMemo } from 'react'
import { HandHeart, Plus, Trash2, UserPlus } from 'lucide-react'
import type { AcknowledgementMethod, ID } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button, IconButton } from '@/components/ui/Button'
import { Checkbox, Field, FormSection, Input, Notice, NumberInput, Select, Textarea } from '@/components/ui/Field'
import { Combobox } from '@/components/ui/Combobox'
import { Badge } from '@/components/ui/Badge'
import { useDatabase, useTx } from '@/store/hooks'
import { useUi } from '@/store/uiStore'
import { useForm } from '@/features/common/useForm'
import { recordDistribution } from '@/services/orders'
import { allLotViews } from '@/services/stock'
import { personOptions, lotOriginLabel } from '@/features/common/entities'
import { PermissionNote } from '@/features/common/PermissionNote'
import { ACK_METHOD_LABELS, BENEFICIARY_CATEGORY_LABELS, ELIGIBILITY } from '@/data/labels'
import { nairobiDateKey } from '@/utils/dates'
import { fmtQty } from '@/utils/format'

interface Line {
  key: string
  itemId: ID
  lotId: ID
  quantity: number | ''
}
let seq = 0

/** Products given to a beneficiary under a programme. Leaves stock, earns no revenue. */
export function DistributionForm({ onClose, personId, programmeId }: { onClose: () => void; personId?: ID; programmeId?: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const openForm = useUi((s) => s.openForm)
  const views = useMemo(() => allLotViews(db).filter((x) => x.item.category === 'finished' && x.lot.status === 'available' && x.available > 0), [db])
  const products = db.items.filter((i) => i.category === 'finished' && views.some((x) => x.item.id === i.id))
  const firstLot = (itemId: ID) => views.filter((x) => x.item.id === itemId).sort((a, b) => a.lot.receivedAt.localeCompare(b.lot.receivedAt))[0]?.lot.id ?? ''
  const { values: v, set, errors, setErrors } = useForm({
    personId: personId ?? '',
    programmeId: programmeId ?? '',
    date: nairobiDateKey(new Date()),
    lines: [{ key: `d${++seq}`, itemId: '', lotId: '', quantity: '' }] as Line[],
    ackMethod: 'signature' as AcknowledgementMethod,
    receivedBy: '',
    acknowledged: false,
    notes: '',
  })
  const bp = db.beneficiaryProfiles.find((b) => b.personId === v.personId)
  const person = db.people.find((p) => p.id === v.personId)
  const beneficiaryOpts = useMemo(() => personOptions(db, (pid) => db.beneficiaryProfiles.some((b) => b.personId === pid)), [db])
  const activeProgrammes = db.programmes.filter((p) => p.status === 'active')
  const setLine = (key: string, p: Partial<Line>) => set('lines', v.lines.map((l) => (l.key === key ? { ...l, ...p } : l)))

  const choosePerson = (pid: ID) => {
    set('personId', pid)
    const b = db.beneficiaryProfiles.find((x) => x.personId === pid)
    const p = db.people.find((x) => x.id === pid)
    if (b && !v.programmeId && b.programmeIds.length) set('programmeId', b.programmeIds[0])
    if (p && !v.receivedBy) set('receivedBy', p.fullName)
  }

  const submit = () => {
    const r = tx(
      (d, ctx) =>
        recordDistribution(d, ctx, {
          ...v,
          lines: v.lines.filter((l) => l.itemId).map((l) => ({ itemId: l.itemId, lotId: l.lotId, quantity: Number(l.quantity) || 0 })),
        }),
      {
        onFieldErrors: setErrors,
        success: (dst) => `Distribution ${dst.ref} recorded`,
        successBody: 'Stock reduced and added to the beneficiary’s history. No revenue recorded.',
        successAction: () => ({ label: 'View profile', to: `/people/${v.personId}` }),
      },
    )
    if (r.ok) onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      size="lg"
      title="Record beneficiary distribution"
      description="Products given free under a programme. Stock leaves the store; no sale or revenue is recorded."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" icon={HandHeart} onClick={submit}>Record distribution</Button>
        </>
      }
    >
      <div className="space-y-7">
        <PermissionNote permission="distribution.record" />
        <FormSection title="Beneficiary">
          <Field label="Beneficiary" required error={errors.personId} hint="Only people registered as beneficiaries are listed.">
            {(id, d, inv) => (
              <Combobox
                id={id}
                describedBy={d}
                invalid={inv}
                value={v.personId}
                onChange={choosePerson}
                options={beneficiaryOpts}
                placeholder="Name, phone, group or GRI-BEN-…"
                footer={(q, close) => (
                  <button type="button" className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm font-medium text-brand-800 hover:bg-brand-50" onClick={() => { close(); openForm('person', { compact: true, preset: 'beneficiary', initialName: q, onSelected: (pid: ID) => choosePerson(pid) }) }}>
                    <UserPlus className="size-4" /> Register new beneficiary{q ? ` “${q}”` : ''}
                  </button>
                )}
              />
            )}
          </Field>
          {person && !bp && (
            <Notice tone="warning" title={`${person.fullName} is not a beneficiary yet`}>
              <button type="button" className="font-medium underline" onClick={() => openForm('addRole', { personId: person.id, role: 'beneficiary' })}>Add the beneficiary role</button> to their existing record first.
            </Notice>
          )}
          {bp && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-brand-50/60 px-3 py-2.5 text-sm">
              <span className="font-mono text-[13px]">{bp.ref}</span>
              <span>{BENEFICIARY_CATEGORY_LABELS[bp.category]}{bp.groupName ? ` · ${bp.groupName}` : ''}{bp.groupSize ? ` (${bp.groupSize} members)` : ''}</span>
              <Badge tone={ELIGIBILITY[bp.eligibility].tone}>{ELIGIBILITY[bp.eligibility].label}</Badge>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Programme" required error={errors.programmeId}>
              {(id, d, inv) => (
                <Select id={id} aria-describedby={d} invalid={inv} value={v.programmeId} onChange={(e) => set('programmeId', e.target.value)}>
                  <option value="">Choose programme…</option>
                  {activeProgrammes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}{bp?.programmeIds.includes(p.id) ? ' (enrolled)' : ''}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Date" required error={errors.date}>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} type="date" max={nairobiDateKey(new Date())} value={v.date} onChange={(e) => set('date', e.target.value)} />}</Field>
          </div>
        </FormSection>

        <FormSection title="Products issued" description="Only quality-approved stock can be issued.">
          <div className="space-y-3">
            {v.lines.map((l, idx) => {
              const lotChoices = views.filter((x) => x.item.id === l.itemId)
              const lv = views.find((x) => x.lot.id === l.lotId)
              return (
                <div key={l.key} className="rounded-xl border border-line p-3">
                  <div className="flex items-start gap-2">
                    <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[1.3fr_1.5fr_1fr]">
                      <Field label={`Product ${idx + 1}`}>
                        {(id) => (
                          <Select id={id} value={l.itemId} onChange={(e) => setLine(l.key, { itemId: e.target.value, lotId: firstLot(e.target.value) })}>
                            <option value="">Choose…</option>
                            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                          </Select>
                        )}
                      </Field>
                      <Field label="From lot">
                        {(id) => (
                          <Select id={id} value={l.lotId} disabled={!l.itemId} onChange={(e) => setLine(l.key, { lotId: e.target.value })}>
                            {lotChoices.length === 0 && <option value="">No approved stock</option>}
                            {lotChoices.map((x) => <option key={x.lot.id} value={x.lot.id}>{x.lot.code} — {fmtQty(x.available, x.item.unit)}</option>)}
                          </Select>
                        )}
                      </Field>
                      <Field label="Quantity">{(id) => <NumberInput id={id} value={l.quantity} onChange={(q) => setLine(l.key, { quantity: q })} suffix={lv?.item.unit} />}</Field>
                    </div>
                    {v.lines.length > 1 && <IconButton icon={Trash2} label={`Remove product ${idx + 1}`} className="mt-6" onClick={() => set('lines', v.lines.filter((x) => x.key !== l.key))} />}
                  </div>
                  {lv && <p className="mt-2 text-xs text-muted">{fmtQty(lv.available, lv.item.unit)} available in {lv.lot.code} · {lotOriginLabel(db, lv.lot.id)}</p>}
                </div>
              )
            })}
            <Button size="sm" variant="ghost" icon={Plus} onClick={() => set('lines', [...v.lines, { key: `d${++seq}`, itemId: '', lotId: '', quantity: '' }])}>Add product</Button>
            {errors.lines && <Notice tone="danger">{errors.lines}</Notice>}
          </div>
        </FormSection>

        <FormSection title="Acknowledgement">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="How was receipt acknowledged?">
              {(id) => (
                <Select id={id} value={v.ackMethod} onChange={(e) => set('ackMethod', e.target.value as AcknowledgementMethod)}>
                  {Object.entries(ACK_METHOD_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Received by" required error={errors.receivedBy} hint="Name of the person who physically collected.">
              {(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={v.receivedBy} onChange={(e) => set('receivedBy', e.target.value)} />}
            </Field>
          </div>
          <Checkbox checked={v.acknowledged} onChange={(c) => set('acknowledged', c)} label="Receipt was acknowledged by the beneficiary" description={errors.acknowledged ?? 'Required before the distribution can be saved.'} />
          <Field label="Notes" optional>{(id) => <Textarea id={id} rows={2} value={v.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Training given, field conditions…" />}</Field>
        </FormSection>
      </div>
    </Sheet>
  )
}
