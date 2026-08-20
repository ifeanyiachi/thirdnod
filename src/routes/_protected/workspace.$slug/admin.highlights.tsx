import { createFileRoute } from '@tanstack/react-router'
import { HighlightSection } from '@/components/workspace/settings'
import { PageHeader } from '@/components/workspace/page-header'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/admin/highlights',
)({
  component: AdminHighlightsPage,
})

function AdminHighlightsPage() {
  const { workspace } = Route.useRouteContext()

  return (
    <>
      <PageHeader title="Highlights" className="mb-8" />
      <HighlightSection slug={workspace.slug} />
    </>
  )
}
