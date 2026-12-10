import { Compass } from 'lucide-react'
import { EmptyState } from '@/components/ui/Layout'
import { ButtonLink } from '@/components/ui/Button'

export function NotFound({ what = 'page' }: { what?: string }) {
  return (
    <div className="card">
      <h1 className="sr-only">Not found</h1>
      <EmptyState icon={Compass} title={`This ${what} could not be found`} action={<ButtonLink to="/" variant="primary">Back to overview</ButtonLink>}>
        It may have been removed when the demo data was reset, or the link is incomplete.
      </EmptyState>
    </div>
  )
}
