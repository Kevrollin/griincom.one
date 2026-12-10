import type { ReactNode } from 'react'
import type { Database, ID } from '@/types'
import type { TourState } from '@/store/appStore'
import type { FormKind } from '@/store/uiStore'
import { fmtQty } from '@/utils/format'
import { lotView } from '@/services/stock'
import { customerName } from '@/services/orders'
import { BATCH_STATUS } from '@/data/labels'

export interface TourCtx {
  db: Database
  tour: TourState
  navigate: (to: string) => void
  openForm: (kind: FormKind, props?: Record<string, unknown>) => void
  setRefs: (refs: Record<string, ID>) => void
}

export interface StepCheck {
  done: boolean
  refs?: Record<string, ID>
}

export interface TourStep {
  title: string
  /** What the employee should do, in plain English. */
  instruction: (c: TourCtx) => ReactNode
  actions: (c: TourCtx) => { label: string; run: () => void; primary?: boolean }[]
  /** Detects completion from the live data. Steps without a check are "read and continue". */
  check?: (c: TourCtx) => StepCheck
  /** What happened and which connected records changed. */
  explain: (c: TourCtx) => ReactNode
}

const after = (iso: string | undefined, start: string | null) => !!iso && !!start && iso >= start
const B = ({ children }: { children: ReactNode }) => <strong className="font-semibold text-ink">{children}</strong>

function demoCollection(db: Database, tour: TourState) {
  if (tour.refs.collectionId) return db.collections.find((c) => c.id === tour.refs.collectionId)
  return [...db.collections].filter((c) => c.status === 'collected').sort((a, b) => b.history.at(-1)!.at.localeCompare(a.history.at(-1)!.at))[0]
}

function tourReception(db: Database, tour: TourState) {
  if (tour.refs.receptionId) return db.receptions.find((r) => r.id === tour.refs.receptionId)
  const mine = db.receptions.filter((r) => after(r.receivedAt, tour.startedAt) || (tour.refs.collectionId && r.collectionId === tour.refs.collectionId))
  return mine.find((r) => r.collectionId === tour.refs.collectionId) ?? mine.at(-1)
}

function tourBatch(db: Database, tour: TourState) {
  if (tour.refs.batchId) return db.batches.find((b) => b.id === tour.refs.batchId)
  return db.batches.filter((b) => after(b.createdAt, tour.startedAt)).at(-1)
}

export const TOUR_STEPS: TourStep[] = [
  {
    title: 'View an incoming waste collection',
    instruction: () => <>Open a load that was collected from a supplier today and is on its way to the facility.</>,
    actions: ({ db, tour, navigate, setRefs }) => [
      {
        label: 'Open the collection',
        primary: true,
        run: () => {
          const c = demoCollection(db, tour)
          if (c) {
            setRefs({ collectionId: c.id })
            navigate(`/waste/collections/${c.id}`)
          } else navigate('/waste/collections')
        },
      },
    ],
    check: ({ tour }) => ({ done: !!tour.refs.collectionId }),
    explain: ({ db, tour }) => {
      const c = demoCollection(db, tour)
      if (!c) return <>All collected loads have already been received — the next step can record a direct delivery instead.</>
      const s = db.wasteSources.find((x) => x.id === c.sourceId)
      return (
        <>
          <B>{c.ref}</B> was collected from <B>{s?.name}</B>
          {c.collectedQtyKg ? <> (about {fmtQty(c.collectedQtyKg, 'kg')}, field estimate)</> : null}. It is <B>not stock yet</B> — waste only becomes raw material once it is weighed and accepted at the facility.
        </>
      )
    },
  },
  {
    title: 'Receive and weigh it at the facility',
    instruction: () => (
      <>
        Enter the weighbridge readings. The system calculates <em>net = gross − tare</em> and checks that accepted + rejected equals the net weight.
      </>
    ),
    actions: ({ db, tour, navigate, openForm }) => [
      {
        label: 'Receive waste',
        primary: true,
        run: () => {
          const c = demoCollection(db, tour)
          navigate('/waste/receive')
          openForm('reception', c && c.status === 'collected' ? { collectionId: c.id } : {})
        },
      },
    ],
    check: ({ db, tour }) => {
      const r = tourReception(db, tour)
      return r ? { done: true, refs: { receptionId: r.id, ...(r.lotId ? { lotId: r.lotId } : {}) } } : { done: false }
    },
    explain: ({ db, tour }) => {
      const r = tourReception(db, tour)
      if (!r) return null
      const lot = db.lots.find((l) => l.id === r.lotId)
      return (
        <>
          Reception <B>{r.ref}</B>: {fmtQty(r.grossKg, 'kg')} gross − {fmtQty(r.tareKg, 'kg')} tare = <B>{fmtQty(r.netKg, 'kg')} net</B>. {fmtQty(r.acceptedKg, 'kg')} accepted
          {lot ? (
            <>
              {' '}
              became raw material lot <B>{lot.code}</B>
            </>
          ) : null}
          ; {fmtQty(r.rejectedKg, 'kg')} rejected and kept out of stock. The collection is now marked <B>Received</B>.
        </>
      )
    },
  },
  {
    title: 'See accepted waste enter raw material stock',
    instruction: () => <>Open the new lot. Its origin, quantity and ledger entry are created automatically — nobody typed a stock figure.</>,
    actions: ({ tour, navigate }) => [{ label: 'Open the raw material lot', primary: true, run: () => navigate(tour.refs.lotId ? `/inventory/lots/${tour.refs.lotId}` : '/waste/raw-stock') }],
    explain: ({ db, tour }) => {
      if (!tour.refs.lotId) return <>Raw material stock lists every accepted lot and where it came from.</>
      const v = lotView(db, tour.refs.lotId)
      return (
        <>
          Lot <B>{v.lot.code}</B> holds <B>{fmtQty(v.onHand, v.item.unit)}</B> of {v.item.name.toLowerCase()} in the {db.locations.find((l) => l.id === v.lot.locationId)?.name}. A <em>Receiving</em> movement in the stock ledger links it to the reception and its waste source.
        </>
      )
    },
  },
  {
    title: 'Start a production batch',
    instruction: () => <>Create a batch and choose which raw material lots it will use. You can mix several lots.</>,
    actions: ({ tour, navigate, openForm }) => [
      {
        label: 'Start production',
        primary: true,
        run: () => {
          navigate('/production/batches')
          openForm('batch', tour.refs.lotId ? { prefillLotId: tour.refs.lotId } : {})
        },
      },
    ],
    check: ({ db, tour }) => {
      const b = tourBatch(db, tour)
      return b ? { done: true, refs: { batchId: b.id } } : { done: false }
    },
    explain: ({ db, tour }) => {
      const b = tourBatch(db, tour)
      if (!b) return null
      return (
        <>
          Batch <B>{b.ref}</B> was created for {db.items.find((i) => i.id === b.primaryItemId)?.name}. Batch numbers are generated automatically.
        </>
      )
    },
  },
  {
    title: 'Consume the incoming material',
    instruction: ({ db, tour }) =>
      tourBatch(db, tour)?.status === 'draft' ? <>The batch is a draft. Open it and press <em>Start production</em> to take the material out of stock.</> : <>Starting production deducts the selected quantities from their lots.</>,
    actions: ({ tour, navigate }) => [{ label: 'Open the batch', primary: true, run: () => navigate(tour.refs.batchId ? `/production/batches/${tour.refs.batchId}` : '/production/batches') }],
    check: ({ db, tour }) => {
      const b = tourBatch(db, tour)
      return { done: !!b && b.status !== 'draft' && b.status !== 'cancelled' }
    },
    explain: ({ db, tour }) => {
      const b = tourBatch(db, tour)
      if (!b || b.inputs.length === 0) return null
      const total = b.inputs.reduce((s, i) => s + (db.items.find((x) => x.id === i.itemId)?.unit === 'kg' ? i.quantity : 0), 0)
      return (
        <>
          <B>{fmtQty(total, 'kg')}</B> was deducted from {b.inputs.length} lot{b.inputs.length > 1 ? 's' : ''} through <em>Production consumption</em> movements. The system refused any quantity above what was available.
        </>
      )
    },
  },
  {
    title: 'Record the actual output',
    instruction: () => <>Weigh what the batch really produced. There is no assumed conversion ratio — you enter measured quantities, and can record losses separately.</>,
    actions: ({ tour, navigate, openForm }) => [
      {
        label: 'Record output',
        primary: true,
        run: () => {
          if (tour.refs.batchId) {
            navigate(`/production/batches/${tour.refs.batchId}`)
            openForm('batchOutput', { batchId: tour.refs.batchId })
          } else navigate('/production/batches')
        },
      },
    ],
    check: ({ db, tour }) => {
      const b = tourBatch(db, tour)
      return { done: !!b && ['awaiting_qc', 'approved', 'rejected'].includes(b.status) }
    },
    explain: ({ db, tour }) => {
      const b = tourBatch(db, tour)
      if (!b || !b.outputs.length) return null
      return (
        <>
          {b.outputs.map((o) => `${fmtQty(o.quantity, o.unit)} ${db.items.find((i) => i.id === o.itemId)?.name}`).join(' and ')} recorded as new lots in <B>quarantine</B>. They cannot be sold or distributed until quality approves them.
        </>
      )
    },
  },
  {
    title: 'Approve the batch (quality control)',
    instruction: ({ db }) => (
      <>
        Record the inspection and approve each output. {db.users.length ? <>Quality decisions need the <em>Quality Officer</em> or <em>Administrator</em> role.</> : null}
      </>
    ),
    actions: ({ db, tour, navigate, openForm }) => {
      const pending = db.inspections.find((i) => i.batchId === tour.refs.batchId && (i.decision === 'awaiting' || i.decision === 'quarantined'))
      return [
        {
          label: pending ? 'Inspect & decide' : 'Go to quality control',
          primary: true,
          run: () => {
            navigate(tour.refs.batchId ? `/production/quality?batch=${tour.refs.batchId}` : '/production/quality')
            if (pending) openForm('inspection', { inspectionId: pending.id })
          },
        },
      ]
    },
    check: ({ db, tour }) => {
      const b = tourBatch(db, tour)
      return { done: !!b && (b.status === 'approved' || b.status === 'rejected') }
    },
    explain: ({ db, tour }) => {
      const b = tourBatch(db, tour)
      if (!b) return null
      return (
        <>
          Batch <B>{b.ref}</B> is now <B>{BATCH_STATUS[b.status].label.toLowerCase()}</B>. Approved lots were released from quarantine into available stock — still traceable back to every waste lot used.
        </>
      )
    },
  },
  {
    title: 'See the finished products in inventory',
    instruction: () => <>Open the product. Available stock has increased by the approved quantity.</>,
    actions: ({ db, tour, navigate }) => {
      const b = tourBatch(db, tour)
      const out = b?.outputs.find((o) => o.qcStatus === 'approved') ?? b?.outputs[0]
      return [{ label: 'Open finished product', primary: true, run: () => navigate(out ? `/inventory/lots/${out.lotId}` : '/inventory/items') }]
    },
    explain: () => <>Each finished lot shows its full chain: waste source → reception → raw lot → batch → inspection.</>,
  },
  {
    title: 'Register or select a farmer',
    instruction: () => <>Register a new farmer — the system checks the phone number for duplicates first — or continue with an existing farmer.</>,
    actions: ({ db, navigate, openForm, setRefs }) => {
      const jane = db.people.find((p) => p.fullName === 'Jane Wanjiku')
      return [
        { label: 'Register a farmer', primary: true, run: () => openForm('person', { preset: 'farmer', tour: true }) },
        ...(jane
          ? [
              {
                label: 'Use Jane Wanjiku',
                run: () => {
                  setRefs({ personId: jane.id })
                  navigate(`/people/${jane.id}`)
                },
              },
            ]
          : []),
      ]
    },
    check: ({ db, tour }) => {
      if (tour.refs.personId) return { done: true }
      const p = db.people.filter((x) => after(x.createdAt, tour.startedAt)).at(-1)
      return p ? { done: true, refs: { personId: p.id } } : { done: false }
    },
    explain: ({ db, tour }) => {
      const p = db.people.find((x) => x.id === tour.refs.personId)
      if (!p) return null
      return (
        <>
          <B>{p.fullName}</B> has one central record ({p.ref}). Farmer, beneficiary and customer are roles on that same record — never duplicates.
        </>
      )
    },
  },
  {
    title: 'Create an order or a beneficiary distribution',
    instruction: () => <>Sell products to the farmer (stock is reserved when the order is confirmed) or issue products under a programme.</>,
    actions: ({ db, tour, openForm }) => {
      const isBen = db.beneficiaryProfiles.some((b) => b.personId === tour.refs.personId)
      return [
        { label: 'Create an order', primary: true, run: () => openForm('order', tour.refs.personId ? { customerId: tour.refs.personId } : {}) },
        { label: isBen ? 'Record a distribution' : 'Distribution (beneficiaries)', run: () => openForm('distribution', isBen ? { personId: tour.refs.personId } : {}) },
      ]
    },
    check: ({ db, tour }): StepCheck => {
      const o = db.orders.filter((x) => after(x.createdAt, tour.startedAt) && x.status !== 'draft' && x.status !== 'cancelled').at(-1)
      if (o) return { done: true, refs: { orderId: o.id } }
      const d = db.distributions.filter((x) => after(x.createdAt, tour.startedAt)).at(-1)
      return d ? { done: true, refs: { distributionId: d.id } } : { done: false }
    },
    explain: ({ db, tour }) => {
      const o = db.orders.find((x) => x.id === tour.refs.orderId)
      if (o)
        return (
          <>
            Order <B>{o.ref}</B> for {customerName(db, o.customer)} is confirmed and its stock is <B>reserved</B> — still on the shelf, but no longer available to anyone else.
          </>
        )
      const d = db.distributions.find((x) => x.id === tour.refs.distributionId)
      if (d)
        return (
          <>
            Distribution <B>{d.ref}</B> reduced stock and was added to the beneficiary's support history. It is <B>not</B> counted as sales revenue.
          </>
        )
      return null
    },
  },
  {
    title: 'Dispatch the products',
    instruction: ({ tour }) => (tour.refs.distributionId && !tour.refs.orderId ? <>Distributions are issued immediately, so stock has already left the store. Continue to the reports.</> : <>Dispatch the reserved products. Stock leaves the ledger and the farmer's purchase history updates.</>),
    actions: ({ tour, navigate, openForm }) =>
      tour.refs.orderId
        ? [
            {
              label: 'Dispatch order',
              primary: true,
              run: () => {
                navigate(`/inventory/orders/${tour.refs.orderId}`)
                openForm('dispatch', { orderId: tour.refs.orderId })
              },
            },
          ]
        : [{ label: 'Open distributions', primary: true, run: () => navigate('/inventory/distributions') }],
    check: ({ db, tour }) => {
      if (tour.refs.distributionId && !tour.refs.orderId) return { done: true }
      const o = db.orders.find((x) => x.id === tour.refs.orderId)
      return { done: !!o && ['partially_dispatched', 'dispatched', 'completed'].includes(o.status) }
    },
    explain: ({ db, tour }) => {
      const o = db.orders.find((x) => x.id === tour.refs.orderId)
      if (!o) return null
      return (
        <>
          <B>{o.ref}</B> left the store with a <em>Customer dispatch</em> movement for each lot. {o.customer.kind === 'person' ? 'The customer profile now shows the purchase.' : ''}
        </>
      )
    },
  },
  {
    title: 'See the complete flow in management reports',
    instruction: () => <>The flow report compares waste accepted → material consumed → products made → sold → distributed → closing stock, all from the same records.</>,
    actions: ({ navigate }) => [{ label: 'Open the flow report', primary: true, run: () => navigate('/reports/flow') }],
    explain: () => <>Every number you saw is calculated from the transactions you just recorded. Nothing on the dashboards is typed in by hand.</>,
  },
]
