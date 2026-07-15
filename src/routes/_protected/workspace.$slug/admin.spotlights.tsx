import { createFileRoute } from '@tanstack/react-router'
import { SpotlightSection } from '@/components/workspace/settings'
import { PageHeader } from '@/components/workspace/page-header'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/admin/spotlights',
)({
  component: AdminSpotlightsPage,
})

function AdminSpotlightsPage() {
  const { workspace } = Route.useRouteContext()

  return (
    <>
      <PageHeader title="Spotlights" className="mb-8" />
      <SpotlightSection slug={workspace.slug} />
    </>
  )
}
