import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useUi } from '@/store/uiStore'
import { Sheet } from './Sheet'
import { Button } from './Button'
import { Field, Textarea } from './Field'

export function ConfirmDialog() {
  const confirm = useUi((s) => s.confirm)
  const close = useUi((s) => s.closeConfirm)
  return confirm ? <ConfirmInner key={confirm.title} onClose={close} /> : null
}

function ConfirmInner({ onClose }: { onClose: () => void }) {
  const c = useUi((s) => s.confirm)!
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string>()
  const submit = () => {
    if (c.reason?.required && reason.trim().length < 3) {
      setError('Please give a short reason.')
      return
    }
    const r = c.onConfirm(reason.trim())
    if (r !== false) onClose()
  }
  return (
    <Sheet
      open
      variant="dialog"
      onClose={onClose}
      title={c.title}
      footer={
        <>
          <Button onClick={onClose}>Go back</Button>
          <Button variant={c.tone === 'danger' ? 'danger' : 'primary'} onClick={submit} data-autofocus={!c.reason || undefined}>
            {c.confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex gap-3">
        {c.tone === 'danger' && (
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-danger-50 text-danger-600">
            <AlertTriangle className="size-5" aria-hidden />
          </span>
        )}
        <div className="min-w-0 flex-1 space-y-4 text-sm leading-6 text-ink-2">
          {c.body}
          {c.reason && (
            <Field label={c.reason.label} required={c.reason.required} error={error}>
              {(id, d, inv) => (
                <Textarea id={id} aria-describedby={d} invalid={inv} data-autofocus value={reason} placeholder={c.reason!.placeholder} onChange={(e) => setReason(e.target.value)} />
              )}
            </Field>
          )}
        </div>
      </div>
    </Sheet>
  )
}
