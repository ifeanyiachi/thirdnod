import { createFileRoute } from '@tanstack/react-router'
import { MilestonesSection } from '@/components/workspace/settings'
import { PageHeader } from '@/components/workspace/page-header'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/admin/milestones',
)({
  component: AdminMilestonesPage,
})

function AdminMilestonesPage() {
  const { workspace } = Route.useRouteContext()

  return (
    <>
      <PageHeader title="Milestones" className="mb-8" />
      <MilestonesSection workspace={workspace} />
    </>
  )
}
