import { useState } from 'react'
import { Plus, Save, X } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button, IconButton } from '@/components/ui/Button'
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/Field'
import { useDatabase, useTx } from '@/store/hooks'
import { setTeams, updateSettings } from '@/services/admin'
import { PermissionNote } from '@/features/common/PermissionNote'

export function SettingsPage() {
  const db = useDatabase()
  const tx = useTx()
  const s = db.settings
  const [v, setV] = useState({ organisationName: s.organisationName, reserveOnConfirm: s.reserveOnConfirm, lowStockAlerts: s.lowStockAlerts, defaultReceivingLocationId: s.defaultReceivingLocationId, contaminationGuidance: s.contaminationGuidance })
  const [teams, setTeamList] = useState<string[]>(s.collectionTeams)
  const [newTeam, setNewTeam] = useState('')
  const dirty = JSON.stringify(v) !== JSON.stringify({ organisationName: s.organisationName, reserveOnConfirm: s.reserveOnConfirm, lowStockAlerts: s.lowStockAlerts, defaultReceivingLocationId: s.defaultReceivingLocationId, contaminationGuidance: s.contaminationGuidance })
  const teamsDirty = JSON.stringify(teams) !== JSON.stringify(s.collectionTeams)

  return (
    <div className="space-y-6">
      <PermissionNote permission="settings.manage" />
      <Card>
        <CardHeader title="Operations settings" />
        <div className="space-y-5 px-5 pb-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Organisation name">{(id) => <Input id={id} value={v.organisationName} onChange={(e) => setV({ ...v, organisationName: e.target.value })} />}</Field>
            <Field label="Where received waste is stored" hint="Default location for new raw material lots.">
              {(id, d) => (
                <Select id={id} aria-describedby={d} value={v.defaultReceivingLocationId} onChange={(e) => setV({ ...v, defaultReceivingLocationId: e.target.value })}>
                  {db.locations.filter((l) => l.active).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </Select>
              )}
            </Field>
          </div>
          <Checkbox checked={v.reserveOnConfirm} onChange={(c) => setV({ ...v, reserveOnConfirm: c })} label="Reserve stock automatically when an order is confirmed" description="When off, confirmed orders wait in “Need reserving” until stores reserve stock manually." />
          <Checkbox checked={v.lowStockAlerts} onChange={(c) => setV({ ...v, lowStockAlerts: c })} label="Show low-stock alerts" description="Alerts appear on the dashboard and notifications when available stock falls below an item’s minimum." />
          <Field label="Contamination guidance for receiving staff" hint="Shown on the receive waste form.">{(id, d) => <Textarea id={id} aria-describedby={d} rows={3} value={v.contaminationGuidance} onChange={(e) => setV({ ...v, contaminationGuidance: e.target.value })} />}</Field>
          <div className="flex justify-end">
            <Button variant="primary" icon={Save} disabled={!dirty} onClick={() => tx((d, ctx) => updateSettings(d, ctx, v), { success: 'Settings saved' })}>Save settings</Button>
          </div>
        </div>
      </Card>
      <Card>
        <CardHeader title="Collection teams" description="Teams offered when scheduling and recording collections" />
        <div className="space-y-4 px-5 pb-5">
          <ul className="flex flex-wrap gap-2">
            {teams.map((t) => (
              <li key={t} className="flex items-center gap-1 rounded-full border border-line-strong bg-surface py-1 pr-1 pl-3 text-sm">
                {t}
                <IconButton icon={X} label={`Remove ${t}`} size="sm" variant="ghost" className="size-7 min-w-7" onClick={() => setTeamList(teams.filter((x) => x !== t))} />
              </li>
            ))}
          </ul>
          <form
            className="flex max-w-md gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              const t = newTeam.trim()
              if (t && !teams.includes(t)) setTeamList([...teams, t])
              setNewTeam('')
            }}
          >
            <Input aria-label="New team name" placeholder="e.g. Collection Team C" value={newTeam} onChange={(e) => setNewTeam(e.target.value)} />
            <Button type="submit" icon={Plus}>Add</Button>
          </form>
          <div className="flex justify-end">
            <Button variant="primary" icon={Save} disabled={!teamsDirty} onClick={() => tx((d, ctx) => setTeams(d, ctx, teams), { success: 'Teams saved' })}>Save teams</Button>
          </div>
        </div>
      </Card>
    </div>
  )
}
