import { useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, ChevronDown, ChevronUp, Circle, Compass, X } from 'lucide-react'
import { useAppStore } from '@/store/appStore'
import { useUi } from '@/store/uiStore'
import { Button } from '@/components/ui/Button'
import { cn } from '@/utils/cn'
import { TOUR_STEPS, type TourCtx } from './steps'

export function useStartTour() {
  const updateTour = useAppStore((s) => s.updateTour)
  const navigate = useNavigate()
  return () => {
    updateTour({ active: true, expanded: true, step: 0, startedAt: new Date().toISOString(), refs: {}, done: [] })
    navigate('/')
  }
}

export function TourPanel() {
  const tour = useAppStore((s) => s.session.tour)
  const db = useAppStore((s) => s.db)
  const updateTour = useAppStore((s) => s.updateTour)
  const openForm = useUi((s) => s.openForm)
  const navigate = useNavigate()

  const ctx: TourCtx = useMemo(
    () => ({
      db,
      tour,
      navigate,
      openForm,
      setRefs: (refs) => updateTour((t) => ({ refs: { ...t.refs, ...refs } })),
    }),
    [db, tour, navigate, openForm, updateTour],
  )

  const step = TOUR_STEPS[Math.min(tour.step, TOUR_STEPS.length - 1)]
  const check = tour.active && step.check ? step.check(ctx) : undefined
  const done = check?.done ?? false

  // Remember records created during the walkthrough and mark steps complete.
  useEffect(() => {
    if (!tour.active || !check?.done) return
    const newRefs = Object.entries(check.refs ?? {}).filter(([k, v]) => tour.refs[k] !== v)
    if (newRefs.length || !tour.done.includes(tour.step)) {
      updateTour((t) => ({ refs: { ...t.refs, ...Object.fromEntries(newRefs) }, done: t.done.includes(t.step) ? t.done : [...t.done, t.step] }))
    }
  }, [tour.active, tour.step, tour.refs, tour.done, check?.done, check?.refs, updateTour])

  if (!tour.active) return null
  const isLast = tour.step >= TOUR_STEPS.length - 1
  const explanation = step.explain(ctx)
  const pct = ((tour.step + (done || !step.check ? 1 : 0)) / TOUR_STEPS.length) * 100

  const next = () => {
    if (isLast) updateTour({ active: false })
    else updateTour((t) => ({ step: t.step + 1, done: t.done.includes(t.step) ? t.done : [...t.done, t.step] }))
  }

  return (
    <section
      aria-label="Guided walkthrough"
      className="fixed inset-x-2 bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-40 overflow-hidden rounded-2xl border border-brand-200 bg-surface shadow-[var(--shadow-pop)] sm:inset-x-auto sm:right-5 sm:w-[400px] lg:bottom-5 no-print"
    >
      <header className="flex items-center gap-3 bg-brand-900 px-4 py-2.5 text-white">
        <Compass className="size-4 shrink-0 text-amber-400" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium tracking-wider text-brand-200 uppercase">
            Guided walkthrough · Step {tour.step + 1} of {TOUR_STEPS.length}
          </p>
          <p className="truncate text-sm font-semibold">{step.title}</p>
        </div>
        <button type="button" onClick={() => updateTour({ expanded: !tour.expanded })} className="grid size-9 place-items-center rounded-lg hover:bg-white/10" aria-label={tour.expanded ? 'Minimise walkthrough' : 'Expand walkthrough'} aria-expanded={tour.expanded}>
          {tour.expanded ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
        </button>
        <button type="button" onClick={() => updateTour({ active: false })} className="grid size-9 place-items-center rounded-lg hover:bg-white/10" aria-label="End walkthrough">
          <X className="size-4" />
        </button>
      </header>
      <div className="h-1 bg-brand-100">
        <div className="h-full bg-amber-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      {tour.expanded && (
        <div className="max-h-[52vh] overflow-y-auto px-4 py-3.5 scrollbar-thin">
          <p className="text-sm leading-6 text-ink-2">{step.instruction(ctx)}</p>
          {!done && (
            <div className="mt-3 flex flex-wrap gap-2">
              {step.actions(ctx).map((a) => (
                <Button key={a.label} size="sm" variant={a.primary ? 'primary' : 'secondary'} onClick={a.run}>
                  {a.label}
                </Button>
              ))}
            </div>
          )}
          {step.check && !done && <p className="mt-2.5 text-xs text-muted">This step completes automatically when the record is saved.</p>}
          {(done || !step.check) && explanation && (
            <div className={cn('mt-3 rounded-lg border px-3 py-2.5 text-[13px] leading-5 text-ink-2', done ? 'border-brand-200 bg-brand-50' : 'border-line bg-sunken/60')}>
              {done && (
                <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-brand-800">
                  <CheckCircle2 className="size-4" aria-hidden /> Done — here is what changed
                </p>
              )}
              {explanation}
            </div>
          )}
          {done && step.actions(ctx).length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {step.actions(ctx).filter((a) => !a.primary).map((a) => (
                <Button key={a.label} size="sm" variant="ghost" onClick={a.run}>
                  {a.label}
                </Button>
              ))}
            </div>
          )}
          <ol className="mt-4 grid grid-cols-12 gap-1" aria-label="Progress">
            {TOUR_STEPS.map((s, i) => (
              <li key={s.title}>
                <button type="button" onClick={() => updateTour({ step: i })} className="grid h-6 w-full place-items-center" aria-label={`Step ${i + 1}: ${s.title}${tour.done.includes(i) ? ' (done)' : ''}`} aria-current={i === tour.step ? 'step' : undefined}>
                  {tour.done.includes(i) ? <CheckCircle2 className="size-3.5 text-brand-600" /> : <Circle className={cn('size-3', i === tour.step ? 'fill-amber-500 text-amber-500' : 'text-line-strong')} />}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
      {tour.expanded && (
        <footer className="flex items-center justify-between gap-2 border-t border-line px-4 py-2.5">
          <Button size="sm" variant="ghost" disabled={tour.step === 0} onClick={() => updateTour((t) => ({ step: Math.max(0, t.step - 1) }))}>
            Back
          </Button>
          <Button size="sm" variant={done || !step.check ? 'primary' : 'secondary'} onClick={next}>
            {isLast ? 'Finish' : done || !step.check ? 'Next step' : 'Skip step'}
          </Button>
        </footer>
      )}
    </section>
  )
}
