import { createFileRoute } from '@tanstack/react-router'
import { BadgesSection } from '@/components/workspace/settings'
import { PageHeader } from '@/components/workspace/page-header'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/admin/badges',
)({
  component: AdminBadgesPage,
})

function AdminBadgesPage() {
  const { workspace } = Route.useRouteContext()

  return (
    <>
      <PageHeader title="Badges & Levels" className="mb-8" />
      <BadgesSection workspace={workspace} />
    </>
  )
}
