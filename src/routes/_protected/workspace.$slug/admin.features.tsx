import { createFileRoute } from '@tanstack/react-router'
import { FeaturesSection } from '@/components/workspace/settings'
import { PageHeader } from '@/components/workspace/page-header'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/admin/features',
)({
  component: AdminFeaturesPage,
})

function AdminFeaturesPage() {
  const { workspace } = Route.useRouteContext()

  return (
    <>
      <PageHeader title="Features" className="mb-8" />
      <FeaturesSection workspace={workspace} />
    </>
  )
}
