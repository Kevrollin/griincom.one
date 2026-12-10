import { Link } from 'react-router-dom'
import { ArrowRight, Compass, RotateCcw } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Field'
import { useStartTour } from '@/features/tour/TourPanel'
import { useResetDemo } from '@/features/admin/useResetDemo'
import { FlowDiagram } from '@/features/dashboard/FlowDiagram'
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '@/data/labels'
import type { RoleKey } from '@/types'

const TASKS: { q: string; to: string }[] = [
  { q: 'A truck has arrived with waste — how do I record it?', to: '/waste/receive' },
  { q: 'Where can I see raw material we can use for production?', to: '/waste/raw-stock' },
  { q: 'How do I start a production batch?', to: '/production/batches' },
  { q: 'Which batches are waiting for quality approval?', to: '/production/quality' },
  { q: 'How do I register a farmer?', to: '/people/directory' },
  { q: 'A farmer wants to buy fertilizer — where do I create the order?', to: '/inventory/orders' },
  { q: 'How do I issue products under a programme?', to: '/inventory/distributions' },
  { q: 'Which products are running low?', to: '/inventory/items?filter=low' },
  { q: 'Where are the management reports?', to: '/reports/flow' },
]

const GLOSSARY: { term: string; meaning: string }[] = [
  { term: 'Lot', meaning: 'A specific quantity of one material or product that arrived or was made together, with its own code (e.g. LOT-RW-2026-0012). Lots keep everything traceable.' },
  { term: 'Available stock', meaning: 'Stock that can be used, sold or issued right now: on hand, approved by quality, and not reserved for an order.' },
  { term: 'Reserved', meaning: 'Still on the shelf, but promised to a confirmed order.' },
  { term: 'Quarantined', meaning: 'Newly produced stock waiting for a quality decision. It cannot be sold or distributed.' },
  { term: 'Gross / tare / net weight', meaning: 'Gross is the loaded vehicle, tare the empty vehicle. Net = gross − tare is the waste itself.' },
  { term: 'Stock movement', meaning: 'Every change to stock is a recorded movement with a reference, date, user and reason — stock is never edited silently.' },
]

export function HelpPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const startTour = useStartTour()
  const resetDemo = useResetDemo()
  return (
    <Sheet open={open} onClose={onClose} title="Help & guidance" description="How GRIINCOM ONE works, in plain language." size="lg">
      <div className="space-y-7">
        <section className="rounded-xl bg-brand-900 p-5 text-white">
          <h3 className="font-display text-lg font-semibold text-white">Explore the Griincom ONE workflow</h3>
          <p className="mt-1 text-sm leading-6 text-brand-100">A 12-step guided demonstration: receive waste, produce and approve a batch, then sell or distribute the products — and watch every connected record update.</p>
          <Button
            variant="accent"
            className="mt-4"
            icon={Compass}
            onClick={() => {
              onClose()
              startTour()
            }}
          >
            Start the walkthrough
          </Button>
        </section>

        <section>
          <h3 className="mb-3 text-sm font-semibold">How everything connects</h3>
          <FlowDiagram compact />
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold">Where do I…?</h3>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {TASKS.map((t) => (
              <li key={t.q}>
                <Link to={t.to} onClick={onClose} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-sunken">
                  {t.q}
                  <ArrowRight className="size-4 shrink-0 text-brand-700" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold">Words used in the system</h3>
          <dl className="space-y-3">
            {GLOSSARY.map((g) => (
              <div key={g.term}>
                <dt className="text-sm font-medium">{g.term}</dt>
                <dd className="text-sm leading-6 text-muted">{g.meaning}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold">Demonstration roles</h3>
          <p className="mb-3 text-sm text-muted">Switch role from your name in the top bar. Buttons an employee is not allowed to use explain why.</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {(Object.keys(ROLE_LABELS) as RoleKey[]).map((r) => (
              <li key={r} className="rounded-lg border border-line px-3 py-2.5">
                <p className="text-sm font-medium">{ROLE_LABELS[r]}</p>
                <p className="text-xs leading-5 text-muted">{ROLE_DESCRIPTIONS[r]}</p>
              </li>
            ))}
          </ul>
        </section>

        <Notice tone="warning" title="Demonstration data">
          All names, quantities and prices are synthetic and illustrative. They are not Griincom operational results, yields or commercial quotations. Data is stored only in this browser.
        </Notice>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4">
          <div>
            <p className="text-sm font-medium">Start the demo again</p>
            <p className="text-xs text-muted">Restores the original demonstration records.</p>
          </div>
          <Button icon={RotateCcw} onClick={() => resetDemo(onClose)}>
            Reset demo data
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
