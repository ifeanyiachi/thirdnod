import { createFileRoute } from '@tanstack/react-router'
import { TeamsSection } from '@/components/workspace/settings'
import { PageHeader } from '@/components/workspace/page-header'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/admin/teams',
)({
  component: AdminTeamsPage,
})

function AdminTeamsPage() {
  const { workspace } = Route.useRouteContext()

  return (
    <>
      <PageHeader title="Teams" className="mb-8" />
      <TeamsSection workspace={workspace} />
    </>
  )
}
