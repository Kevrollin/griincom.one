import { useAppStore, useCurrentUser } from '@/store/appStore'
import { toast, useUi } from '@/store/uiStore'
import { roleCan } from '@/services/permissions'
import { ROLE_LABELS } from '@/data/labels'

/** Reset demo data — always asks for confirmation first. */
export function useResetDemo() {
  const resetDemo = useAppStore((s) => s.resetDemo)
  const askConfirm = useUi((s) => s.askConfirm)
  const user = useCurrentUser()
  return (after?: () => void) => {
    if (!roleCan(user.role, 'demo.reset')) {
      toast.warning('Not allowed for this role', `${ROLE_LABELS[user.role]}s cannot reset demo data. Switch to Administrator or Management.`)
      return
    }
    askConfirm({
      title: 'Reset demonstration data?',
      body: 'Every change made in this browser — new records, transactions and settings — will be replaced with the original demonstration dataset. This cannot be undone.',
      confirmLabel: 'Reset demo data',
      tone: 'danger',
      onConfirm: () => {
        resetDemo()
        toast.success('Demo data restored', 'The original demonstration records are back.')
        after?.()
      },
    })
  }
}
