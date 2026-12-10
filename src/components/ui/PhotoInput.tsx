import { useRef, useState } from 'react'
import { Camera, Loader2, X } from 'lucide-react'
import { compressImage } from '@/utils/image'
import { toast } from '@/store/uiStore'

/** Optional photos, compressed in the browser so they fit in local storage. */
export function PhotoInput({ value, onChange, max = 3, label = 'Add photo' }: { value: string[]; onChange: (v: string[]) => void; max?: number; label?: string }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    try {
      const out: string[] = []
      for (const f of [...files].slice(0, max - value.length)) out.push(await compressImage(f))
      onChange([...value, ...out])
    } catch (e) {
      toast.error('Photo not added', (e as Error).message)
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }
  return (
    <div className="flex flex-wrap gap-2">
      {value.map((src, i) => (
        <div key={i} className="relative size-20 overflow-hidden rounded-lg border border-line">
          <img src={src} alt={`Photo ${i + 1}`} className="size-full object-cover" />
          <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-ink/70 text-white" aria-label={`Remove photo ${i + 1}`}>
            <X className="size-3.5" />
          </button>
        </div>
      ))}
      {value.length < max && (
        <button type="button" onClick={() => inputRef.current?.click()} className="flex size-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line-strong text-xs text-muted hover:border-brand-600 hover:text-brand-700">
          {busy ? <Loader2 className="size-5 animate-spin" /> : <Camera className="size-5" />}
          {label}
        </button>
      )}
      <input ref={inputRef} type="file" accept="image/*" capture="environment" multiple className="sr-only" onChange={(e) => onFiles(e.target.files)} aria-label={label} />
    </div>
  )
}
