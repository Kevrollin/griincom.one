import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, CircleAlert, CircleCheck, Scale, Truck, Warehouse } from 'lucide-react'
import type { ContaminationLevel, ID, WasteReception } from '@/types'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { ChoiceCards, Field, Input, Notice, NumberInput, Select, Textarea } from '@/components/ui/Field'
import { Combobox } from '@/components/ui/Combobox'
import { Segmented } from '@/components/ui/Layout'
import { useDatabase, useTx } from '@/store/hooks'
import { useCurrentUser } from '@/store/appStore'
import { useForm } from '@/features/common/useForm'
import { computeNet, receiveWaste, validateReception, type ReceptionInput } from '@/services/waste'
import { ValidationError } from '@/services/errors'
import { CONTAMINATION, COLLECTION_STATUS } from '@/data/labels'
import { fmtDate, nairobiDateKey, nairobiTimeNow, nairobiToIso, fmtDateTime } from '@/utils/dates'
import { fmtQty, round } from '@/utils/format'
import { cn } from '@/utils/cn'
import { PermissionNote } from '@/features/common/PermissionNote'

type Step = 'enter' | 'review' | 'done'

export function ReceptionForm({ onClose, collectionId }: { onClose: () => void; collectionId?: ID }) {
  const db = useDatabase()
  const tx = useTx()
  const navigate = useNavigate()
  const user = useCurrentUser()
  const receivable = db.collections.filter((c) => c.status === 'collected' || c.status === 'in_progress')
  const initial = db.collections.find((c) => c.id === collectionId && (c.status === 'collected' || c.status === 'in_progress'))
  const [mode, setMode] = useState<'collection' | 'direct'>(initial || receivable.length ? 'collection' : 'direct')
  const [step, setStep] = useState<Step>('enter')
  const [created, setCreated] = useState<WasteReception>()
  const vehicleReg = (vid?: ID) => db.vehicles.find((x) => x.id === vid)?.registration ?? ''

  const { values: v, set, patch, errors, setErrors } = useForm({
    collectionId: initial?.id ?? '',
    sourceId: initial?.sourceId ?? '',
    wasteItemId: initial?.wasteItemId ?? db.items.find((i) => i.category === 'raw_waste')?.id ?? '',
    vehicleReg: vehicleReg(initial?.vehicleId),
    grossKg: '' as number | '',
    tareKg: '' as number | '',
    acceptedKg: '' as number | '',
    rejectedKg: '' as number | '',
    contamination: 'none' as ContaminationLevel,
    rejectionReason: '',
    date: nairobiDateKey(new Date()),
    time: nairobiTimeNow(),
    locationId: db.settings.defaultReceivingLocationId,
    notes: '',
  })

  const net = v.grossKg !== '' && v.tareKg !== '' ? computeNet(Number(v.grossKg), Number(v.tareKg)) : null
  const sum = v.acceptedKg !== '' || v.rejectedKg !== '' ? round((Number(v.acceptedKg) || 0) + (Number(v.rejectedKg) || 0), 1) : null
  const balanced = net !== null && sum !== null && Math.abs(sum - net) <= 0.05
  const source = db.wasteSources.find((s) => s.id === v.sourceId)
  const item = db.items.find((i) => i.id === v.wasteItemId)

  const collectionOpts = useMemo(
    () =>
      receivable.map((c) => {
        const s = db.wasteSources.find((x) => x.id === c.sourceId)
        return {
          value: c.id,
          label: `${c.ref} — ${s?.name ?? ''}`,
          keywords: `${s?.location ?? ''} ${vehicleReg(c.vehicleId)}`,
          description: `${COLLECTION_STATUS[c.status].label} · ${fmtDate(c.actualDate ?? c.plannedDate)}${c.collectedQtyKg ? ` · ~${fmtQty(c.collectedQtyKg, 'kg')} estimated` : ''}${c.vehicleId ? ` · ${vehicleReg(c.vehicleId)}` : ''}`,
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [receivable.length, db],
  )
  const sourceOpts = useMemo(() => db.wasteSources.filter((s) => s.status === 'active').map((s) => ({ value: s.id, label: s.name, keywords: s.location, description: s.location })), [db.wasteSources])

  const chooseCollection = (id: string) => {
    const c = db.collections.find((x) => x.id === id)
    patch({ collectionId: id, sourceId: c?.sourceId ?? '', wasteItemId: c?.wasteItemId ?? v.wasteItemId, vehicleReg: vehicleReg(c?.vehicleId) || v.vehicleReg })
  }

  const input = (): ReceptionInput => ({
    collectionId: mode === 'collection' ? v.collectionId || undefined : undefined,
    sourceId: v.sourceId,
    wasteItemId: v.wasteItemId,
    vehicleReg: v.vehicleReg,
    grossKg: Number(v.grossKg),
    tareKg: v.tareKg === '' ? NaN : Number(v.tareKg),
    acceptedKg: v.acceptedKg === '' ? NaN : Number(v.acceptedKg),
    rejectedKg: v.rejectedKg === '' ? 0 : Number(v.rejectedKg),
    contamination: v.contamination,
    rejectionReason: v.rejectionReason,
    receivedAt: nairobiToIso(v.date, v.time),
    locationId: v.locationId,
    notes: v.notes,
  })

  const review = () => {
    if (mode === 'collection' && !v.collectionId) {
      setErrors({ collectionId: 'Choose the collection being received, or switch to direct delivery.' })
      return
    }
    try {
      validateReception(db, input(), new Date(Date.now() + 60_000).toISOString())
      setErrors({})
      setStep('review')
    } catch (e) {
      if (e instanceof ValidationError) setErrors(e.fields)
    }
  }

  const confirm = () => {
    const r = tx((d, ctx) => receiveWaste(d, ctx, input()), { onFieldErrors: setErrors })
    if (r.ok) {
      setCreated(r.result)
      setStep('done')
    } else setStep('enter')
  }

  const autoSplit = (accepted: number | '') => {
    set('acceptedKg', accepted)
    if (net !== null && accepted !== '' && accepted <= net) set('rejectedKg', round(net - accepted, 1))
  }

  if (step === 'done' && created) {
    const lot = db.lots.find((l) => l.id === created.lotId)
    return (
      <Sheet open onClose={onClose} title="Waste received" footer={<><Button onClick={() => { setStep('enter'); setCreated(undefined); patch({ collectionId: '', grossKg: '', tareKg: '', acceptedKg: '', rejectedKg: '', notes: '', rejectionReason: '', contamination: 'none' }) }}>Receive another load</Button><Button variant="primary" onClick={onClose}>Done</Button></>}>
        <div className="space-y-5">
          <div className="flex flex-col items-center py-2 text-center">
            <span className="grid size-14 place-items-center rounded-full bg-brand-50 text-brand-700"><CheckCircle2 className="size-8" /></span>
            <p className="mt-3 font-display text-lg font-semibold">Reception {created.ref} confirmed</p>
            <p className="text-sm text-muted">{db.wasteSources.find((s) => s.id === created.sourceId)?.name} · {fmtDateTime(created.receivedAt)}</p>
          </div>
          <ol className="space-y-2">
            <ResultRow icon={Scale} title={`${fmtQty(created.netKg, 'kg')} net weight`} body={`${fmtQty(created.grossKg, 'kg')} gross − ${fmtQty(created.tareKg, 'kg')} tare`} />
            {lot ? (
              <ResultRow icon={Warehouse} tone="green" title={`${fmtQty(created.acceptedKg, 'kg')} added to raw material stock`} body={<>New lot <strong className="font-mono">{lot.code}</strong> is available for production, traced to this reception and its source.</>} />
            ) : (
              <ResultRow icon={CircleAlert} tone="amber" title="No stock created" body="Everything was rejected, so nothing entered production stock." />
            )}
            {created.rejectedKg > 0 && <ResultRow icon={CircleAlert} tone="amber" title={`${fmtQty(created.rejectedKg, 'kg')} rejected`} body={`${CONTAMINATION[created.contamination].label} contamination — ${created.rejectionReason}. Rejected waste never becomes stock.`} />}
            {created.collectionId && <ResultRow icon={Truck} title="Collection marked received" body={db.collections.find((c) => c.id === created.collectionId)?.ref} />}
          </ol>
          <div className="flex flex-wrap gap-2">
            {lot && <Button variant="subtle" onClick={() => { onClose(); navigate(`/inventory/lots/${lot.id}`) }}>View raw material lot</Button>}
            <Button variant="ghost" onClick={() => { onClose(); navigate(`/waste/receptions/${created.id}`) }}>Open reception record</Button>
          </div>
        </div>
      </Sheet>
    )
  }

  if (step === 'review') {
    const i = input()
    return (
      <Sheet open onClose={onClose} title="Check and confirm" description="Nothing is saved until you confirm." footer={<><Button icon={ArrowLeft} onClick={() => setStep('enter')}>Edit</Button><Button variant="primary" onClick={confirm}>Confirm reception</Button></>}>
        <div className="space-y-4">
          <dl className="divide-y divide-line rounded-xl border border-line text-sm">
            {[
              ['From', source?.name],
              ['Collection', mode === 'collection' ? db.collections.find((c) => c.id === v.collectionId)?.ref : 'Direct delivery'],
              ['Waste type', item?.name],
              ['Vehicle', i.vehicleReg],
              ['Gross weight', fmtQty(i.grossKg, 'kg')],
              ['Tare weight', fmtQty(i.tareKg, 'kg')],
              ['Net weight', fmtQty(net ?? 0, 'kg')],
              ['Contamination', CONTAMINATION[i.contamination].label],
              ['Received', fmtDateTime(i.receivedAt)],
              ['Stored in', db.locations.find((l) => l.id === i.locationId)?.name],
            ].map(([k, val]) => (
              <div key={k} className="flex justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right font-medium">{val}</dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-brand-200 bg-brand-50 p-4">
              <p className="text-xs font-semibold tracking-wide text-brand-800 uppercase">Accepted</p>
              <p className="mt-1 font-display text-2xl font-semibold text-brand-900 tabular">{fmtQty(i.acceptedKg, 'kg')}</p>
              <p className="mt-1 text-xs text-brand-800">Becomes a new raw material lot, available to production.</p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-xs font-semibold tracking-wide text-amber-800 uppercase">Rejected</p>
              <p className="mt-1 font-display text-2xl font-semibold text-amber-800 tabular">{fmtQty(i.rejectedKg, 'kg')}</p>
              <p className="mt-1 text-xs text-amber-800">{i.rejectedKg > 0 ? i.rejectionReason : 'Nothing rejected.'} Never enters stock.</p>
            </div>
          </div>
        </div>
      </Sheet>
    )
  }

  return (
    <Sheet
      open
      onClose={onClose}
      size="lg"
      title="Receive waste"
      description="Weigh the load and record what is accepted. Accepted waste becomes raw material stock automatically."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={review}>Review</Button></>}
    >
      <div className="space-y-6">
        <PermissionNote permission="waste.receive" />
        <Segmented label="Load type" value={mode} onChange={(m) => { setMode(m); setErrors({}) }} items={[{ key: 'collection', label: `From a collection (${receivable.length})` }, { key: 'direct', label: 'Direct delivery' }]} />
        {mode === 'collection' ? (
          <Field label="Collection" required error={errors.collectionId} hint={receivable.length ? 'Only loads that have been collected (or are on the way) can be received.' : 'No collected loads are waiting. Use direct delivery for walk-in drop-offs.'}>
            {(id, d, inv) => <Combobox id={id} describedBy={d} invalid={inv} value={v.collectionId} onChange={chooseCollection} options={collectionOpts} placeholder="Search by reference, source or vehicle…" />}
          </Field>
        ) : (
          <Field label="Waste source" required error={errors.sourceId}>
            {(id, d, inv) => <Combobox id={id} describedBy={d} invalid={inv} value={v.sourceId} onChange={(x) => { set('sourceId', x); const s = db.wasteSources.find((y) => y.id === x); if (s) set('wasteItemId', s.wasteItemId) }} options={sourceOpts} />}
          </Field>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Waste type">{(id) => <Select id={id} value={v.wasteItemId} onChange={(e) => set('wasteItemId', e.target.value)}>{db.items.filter((i) => i.category === 'raw_waste').map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</Select>}</Field>
          <Field label="Vehicle registration" required error={errors.vehicleReg} hint='Or "Walk-in" for handcarts and drop-offs.'>{(id, d, inv) => <Input id={id} aria-describedby={d} invalid={inv} value={v.vehicleReg} onChange={(e) => set('vehicleReg', e.target.value)} placeholder="KDE 412M" autoCapitalize="characters" />}</Field>
        </div>

        <div className="rounded-xl border border-line bg-sunken/50 p-4">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold"><Scale className="size-4 text-brand-700" /> Weighbridge</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Gross weight" required error={errors.grossKg} hint="Loaded vehicle">{(id, d, inv) => <NumberInput id={id} aria-describedby={d} invalid={inv} value={v.grossKg} onChange={(x) => set('grossKg', x)} suffix="kg" data-autofocus />}</Field>
            <Field label="Tare weight" required error={errors.tareKg} hint="Empty vehicle">{(id, d, inv) => <NumberInput id={id} aria-describedby={d} invalid={inv} value={v.tareKg} onChange={(x) => set('tareKg', x)} suffix="kg" />}</Field>
            <div>
              <p className="mb-1.5 text-sm font-medium">Net weight</p>
              <p className={cn('flex h-11 items-center rounded-lg border px-3 font-display text-lg font-semibold tabular', net !== null && net > 0 ? 'border-brand-200 bg-brand-50 text-brand-900' : 'border-line-strong bg-surface text-subtle')} aria-live="polite">
                {net !== null ? fmtQty(net, 'kg') : '—'}
              </p>
              <p className="mt-1.5 text-xs text-muted">Gross − tare, calculated</p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Accepted quantity" required error={errors.acceptedKg} hint="Clean organic waste kept for production.">{(id, d, inv) => <NumberInput id={id} aria-describedby={d} invalid={inv} value={v.acceptedKg} onChange={autoSplit} suffix="kg" />}</Field>
          <Field label="Rejected quantity" error={errors.rejectedKg} hint="Contaminated or unsuitable material.">{(id, d, inv) => <NumberInput id={id} aria-describedby={d} invalid={inv} value={v.rejectedKg} onChange={(x) => set('rejectedKg', x)} suffix="kg" />}</Field>
        </div>
        {net !== null && net > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <div className={cn('flex flex-1 items-center gap-2 rounded-lg px-3 py-2 text-sm', balanced ? 'bg-brand-50 text-brand-800' : 'bg-amber-50 text-amber-800')} role="status">
              {balanced ? <CircleCheck className="size-4" /> : <CircleAlert className="size-4" />}
              {sum === null ? `Split the ${fmtQty(net, 'kg')} net weight into accepted and rejected.` : balanced ? `Accepted + rejected = ${fmtQty(net, 'kg')} net. ✓` : `Accepted + rejected = ${fmtQty(sum, 'kg')}, but net is ${fmtQty(net, 'kg')}.`}
            </div>
            <Button size="sm" variant="ghost" onClick={() => { set('acceptedKg', net); set('rejectedKg', 0); set('contamination', 'none') }}>Accept all</Button>
          </div>
        )}
        {errors.balance && <p className="text-xs font-medium text-danger-700" role="alert">{errors.balance}</p>}

        <Field label="Contamination" error={errors.contamination} hint={db.settings.contaminationGuidance}>
          {() => (
            <ChoiceCards name="contamination" columns={4} value={v.contamination} onChange={(x) => set('contamination', x)} options={(Object.keys(CONTAMINATION) as ContaminationLevel[]).map((k) => ({ value: k, label: CONTAMINATION[k].label }))} />
          )}
        </Field>
        {(Number(v.rejectedKg) > 0 || v.contamination !== 'none') && (
          <Field label="Reason for rejection" required={Number(v.rejectedKg) > 0} error={errors.rejectionReason}>{(id, d, inv) => <Textarea id={id} aria-describedby={d} invalid={inv} rows={2} value={v.rejectionReason} onChange={(e) => set('rejectionReason', e.target.value)} placeholder="e.g. Plastic bags and glass mixed into the load" />}</Field>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Date" error={errors.receivedAt}>{(id) => <Input id={id} type="date" max={nairobiDateKey(new Date())} value={v.date} onChange={(e) => set('date', e.target.value)} />}</Field>
          <Field label="Time">{(id) => <Input id={id} type="time" value={v.time} onChange={(e) => set('time', e.target.value)} />}</Field>
          <Field label="Store in">{(id) => <Select id={id} value={v.locationId} onChange={(e) => set('locationId', e.target.value)}>{db.locations.filter((l) => l.active).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>}</Field>
        </div>
        <Field label="Notes" optional>{(id) => <Textarea id={id} rows={2} value={v.notes} onChange={(e) => set('notes', e.target.value)} />}</Field>
        <Notice>Receiving person and time are recorded automatically from your role ({user.name}).</Notice>
      </div>
    </Sheet>
  )
}

function ResultRow({ icon: Icon, title, body, tone = 'neutral' }: { icon: typeof Scale; title: string; body?: React.ReactNode; tone?: 'green' | 'amber' | 'neutral' }) {
  const t = { green: 'bg-brand-50 text-brand-700', amber: 'bg-amber-50 text-amber-700', neutral: 'bg-sunken text-muted' }[tone]
  return (
    <li className="flex gap-3 rounded-xl border border-line p-3">
      <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', t)}><Icon className="size-4" /></span>
      <div className="min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        {body && <p className="text-sm text-muted">{body}</p>}
      </div>
    </li>
  )
}
