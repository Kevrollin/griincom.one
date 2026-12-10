import { useRef } from 'react'
import { Download, HardDrive, RotateCcw, ShieldAlert, Upload } from 'lucide-react'
import type { Database } from '@/types'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { KeyValue } from '@/components/ui/Layout'
import { Notice } from '@/components/ui/Field'
import { useAppStore, useCurrentUser } from '@/store/appStore'
import { useDatabase } from '@/store/hooks'
import { toast, useUi } from '@/store/uiStore'
import { STORAGE_KEY } from '@/store/persistence'
import { roleCan } from '@/services/permissions'
import { useResetDemo } from '@/features/admin/useResetDemo'
import { downloadFile } from '@/utils/csv'
import { fmtDateTime, nairobiDateKey } from '@/utils/dates'
import { fmtInt } from '@/utils/format'

const REQUIRED: (keyof Database)[] = ['users', 'people', 'items', 'lots', 'movements', 'batches', 'orders', 'receptions', 'collections', 'wasteSources', 'settings', 'meta']

export function DataPage() {
  const db = useDatabase()
  const user = useCurrentUser()
  const storage = useAppStore((s) => s.storage)
  const replaceDatabase = useAppStore((s) => s.replaceDatabase)
  const askConfirm = useUi((s) => s.askConfirm)
  const reset = useResetDemo()
  const fileRef = useRef<HTMLInputElement>(null)
  const size = new Blob([JSON.stringify(db)]).size
  const counts: [string, number][] = [
    ['People', db.people.length],
    ['Organisations', db.organisations.length],
    ['Waste sources', db.wasteSources.length],
    ['Collections', db.collections.length],
    ['Receptions', db.receptions.length],
    ['Production batches', db.batches.length],
    ['Stock lots', db.lots.length],
    ['Ledger movements', db.movements.length],
    ['Orders', db.orders.length],
    ['Payments', db.payments.length],
    ['Distributions', db.distributions.length],
    ['Activity entries', db.activity.length],
  ]

  const exportJson = () => {
    downloadFile(`griincom-one-demo-backup-${nairobiDateKey(new Date())}.json`, JSON.stringify(db, null, 2), 'application/json')
    toast.success('Backup downloaded', 'A copy of this browser’s demo data has been saved as a JSON file.')
  }

  const onImport = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as Database
      const missing = REQUIRED.filter((k) => !(k in parsed))
      if (missing.length) throw new Error(`The file is missing: ${missing.join(', ')}.`)
      if (parsed.meta.seedVersion !== db.meta.seedVersion) throw new Error('This backup was made with a different version of the prototype.')
      askConfirm({
        title: 'Replace data with this backup?',
        body: `All current demo records in this browser will be replaced by the backup (${fmtInt(parsed.people.length)} people, ${fmtInt(parsed.movements.length)} ledger movements).`,
        confirmLabel: 'Restore backup',
        tone: 'danger',
        onConfirm: () => {
          replaceDatabase(parsed)
          toast.success('Backup restored')
        },
      })
    } catch (e) {
      toast.error('Could not read that file', e instanceof Error ? e.message : undefined)
    }
  }

  return (
    <div className="space-y-6">
      <Notice tone="warning" icon={<ShieldAlert className="size-4" />} title="Demonstration environment">
        All records are synthetic and stored only in this browser’s local storage. Local storage is not secure, is not backed up, and is not shared between devices — a production system would use a protected server database with proper sign-in.
      </Notice>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Storage" icon={<HardDrive className="size-4" />} />
          <div className="px-5 pb-5">
            <KeyValue
              items={[
                { label: 'Status', value: storage.ok ? <Badge tone="green">Saving normally</Badge> : <Badge tone="red">Not saving</Badge> },
                { label: 'Where', value: storage.adapter === 'localStorage' ? 'This browser (local storage)' : 'Memory only — lost on refresh' },
                { label: 'Storage key', value: <span className="font-mono text-xs">{STORAGE_KEY}</span> },
                { label: 'Size', value: `${(size / 1024).toFixed(0)} KB` },
                { label: 'Last saved', value: storage.lastSavedAt ? fmtDateTime(storage.lastSavedAt) : 'Saved with each change' },
                { label: 'Demo data created', value: fmtDateTime(db.meta.seededAt) },
              ]}
            />
            {storage.message && <Notice tone="danger" className="mt-4">{storage.message}</Notice>}
          </div>
        </Card>
        <Card>
          <CardHeader title="Records" />
          <div className="px-5 pb-5">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              {counts.map(([label, n]) => (
                <div key={label}>
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="font-medium tabular">{fmtInt(n)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Card>
      </div>
      <Card>
        <CardHeader title="Manage demo data" />
        <div className="grid gap-4 px-5 pb-5 md:grid-cols-3">
          <div className="rounded-xl border border-line p-4">
            <p className="text-sm font-medium">Reset to the original demo</p>
            <p className="mt-1 text-xs leading-5 text-muted">Replaces every change with fresh demonstration records dated around today. Asks for confirmation.</p>
            <Button className="mt-3" variant="danger" icon={RotateCcw} disabled={!roleCan(user.role, 'demo.reset')} onClick={() => reset()}>Reset demo data</Button>
            {!roleCan(user.role, 'demo.reset') && <p className="mt-2 text-xs text-muted">Administrator or Management only.</p>}
          </div>
          <div className="rounded-xl border border-line p-4">
            <p className="text-sm font-medium">Download a backup</p>
            <p className="mt-1 text-xs leading-5 text-muted">Saves the complete dataset as a JSON file you can restore later in this or another browser.</p>
            <Button className="mt-3" icon={Download} onClick={exportJson}>Download JSON</Button>
          </div>
          <div className="rounded-xl border border-line p-4">
            <p className="text-sm font-medium">Restore a backup</p>
            <p className="mt-1 text-xs leading-5 text-muted">Loads a JSON backup made by this prototype. You will be asked to confirm before anything is replaced.</p>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-label="Choose a backup file"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) onImport(f)
                e.target.value = ''
              }}
            />
            <Button className="mt-3" icon={Upload} disabled={!roleCan(user.role, 'demo.reset')} onClick={() => fileRef.current?.click()}>Choose file</Button>
          </div>
        </div>
      </Card>
    </div>
  )
}
