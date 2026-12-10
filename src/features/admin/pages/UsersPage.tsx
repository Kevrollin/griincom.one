import { Check, Minus, UserCheck } from 'lucide-react'
import type { RoleKey } from '@/types'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { Notice } from '@/components/ui/Field'
import { useAppStore, useCurrentUser } from '@/store/appStore'
import { useDatabase } from '@/store/hooks'
import { toast } from '@/store/uiStore'
import { PERMISSION_LABELS, ROLE_PERMISSIONS, type Permission } from '@/services/permissions'
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '@/data/labels'
import { fmtPhone } from '@/utils/text'

const ROLES = Object.keys(ROLE_LABELS) as RoleKey[]
const PERMS = Object.keys(PERMISSION_LABELS) as Permission[]

export function UsersPage() {
  const db = useDatabase()
  const me = useCurrentUser()
  const setCurrentUser = useAppStore((s) => s.setCurrentUser)
  return (
    <div className="space-y-6">
      <Notice title="Simulated sign-in">
        This prototype has no passwords. Switching user changes what you are allowed to do so each team’s view can be demonstrated. A production system would use proper authentication.
      </Notice>
      <Card>
        <CardHeader title="Demo users" description="One user per role" />
        <ul className="divide-y divide-line border-t border-line">
          {db.users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
              <Avatar name={u.name} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {u.name} {u.id === me.id && <Badge tone="green" className="ml-1">You</Badge>}
                </p>
                <p className="text-xs text-muted">{u.title} · {fmtPhone(u.phone)}</p>
              </div>
              <div className="w-full sm:w-auto sm:text-right">
                <p className="text-sm">{ROLE_LABELS[u.role]}</p>
                <p className="text-xs text-muted">{ROLE_DESCRIPTIONS[u.role]}</p>
              </div>
              {u.id !== me.id && (
                <Button size="sm" icon={UserCheck} onClick={() => { setCurrentUser(u.id); toast.info(`You are now ${u.name}`, `${ROLE_LABELS[u.role]} view.`) }}>
                  Switch to
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <CardHeader title="What each role can do" description="Permissions are enforced on every action, not just hidden in the menu" />
        <div className="overflow-x-auto scrollbar-thin px-2 pb-4 sm:px-3">
          <table className="w-full min-w-[760px] text-sm">
            <caption className="sr-only">Role permissions matrix</caption>
            <thead>
              <tr className="border-b border-line text-left">
                <th scope="col" className="py-2 pr-3 pl-2 text-xs font-semibold text-muted">Permission</th>
                {ROLES.map((r) => (
                  <th key={r} scope="col" className="px-2 py-2 text-center text-xs font-semibold text-muted">
                    {ROLE_LABELS[r]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PERMS.map((p) => (
                <tr key={p} className="border-b border-line/70 last:border-0">
                  <th scope="row" className="py-2 pr-3 pl-2 text-left font-normal">{PERMISSION_LABELS[p]}</th>
                  {ROLES.map((r) => (
                    <td key={r} className="px-2 py-2 text-center">
                      {ROLE_PERMISSIONS[r].includes(p) ? <Check className="mx-auto size-4 text-brand-700" aria-label="Allowed" /> : <Minus className="mx-auto size-4 text-line-strong" aria-label="Not allowed" />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
