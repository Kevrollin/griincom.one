import { Compass } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Field'
import { useAppStore } from '@/store/appStore'
import { useStartTour } from '@/features/tour/TourPanel'

/** Shown once per browser. Explains what the prototype is and offers the guided workflow. */
export function WelcomeDialog() {
  const seen = useAppStore((s) => s.session.welcomeSeen)
  const setSeen = useAppStore((s) => s.setWelcomeSeen)
  const startTour = useStartTour()
  if (seen) return null
  return (
    <Sheet
      open
      variant="dialog"
      onClose={setSeen}
      title="Welcome to GRIINCOM ONE"
      description="One organisation. One system. Connected operations."
      footer={
        <>
          <Button onClick={setSeen}>Look around first</Button>
          <Button
            variant="primary"
            icon={Compass}
            onClick={() => {
              setSeen()
              startTour()
            }}
          >
            Explore the workflow
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm leading-6 text-ink-2">
        <img src="assets/griincom/logo-1.png" alt="Griincom" className="h-9 w-auto" />
        <p>
          This prototype connects Griincom Innovate’s operations in one place: organic waste collection and receiving, production and quality control, farmers and beneficiaries, stock, orders and
          distribution — with reports that compare them end to end.
        </p>
        <p>Every record you create here flows to the other modules. Waste received becomes raw material; production consumes it; approved products become stock that farmers buy or beneficiaries receive.</p>
        <Notice tone="warning" title="Demonstration data">
          Figures, prices and names are illustrative and are not live company records. Data stays in this browser only. You can reset it at any time from Help or Administration.
        </Notice>
        <p className="text-xs text-muted">Tip: switch roles from your name in the top bar to see what each team member can do.</p>
      </div>
    </Sheet>
  )
}
