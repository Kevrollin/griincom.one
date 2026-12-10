import { ShieldAlert } from 'lucide-react'
import { useCurrentUser } from '@/store/appStore'
import { roleCan, PERMISSION_LABELS, type Permission } from '@/services/permissions'
import { ROLE_LABELS } from '@/data/labels'
import { Notice } from '@/components/ui/Field'

/** Explains why an action is unavailable for the current demo role. */
export function PermissionNote({ permission }: { permission: Permission }) {
  const user = useCurrentUser()
  if (roleCan(user.role, permission)) return null
  return (
    <Notice tone="warning" icon={<ShieldAlert className="size-4" />} title={`${ROLE_LABELS[user.role]} view`}>
      This role cannot {PERMISSION_LABELS[permission].toLowerCase()}. Switch role from your name in the top bar to complete this step.
    </Notice>
  )
}
