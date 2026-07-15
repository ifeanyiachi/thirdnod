import { createFileRoute } from '@tanstack/react-router'
import { ValuesSection } from '@/components/workspace/settings'
import { PageHeader } from '@/components/workspace/page-header'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/admin/values',
)({
  component: AdminValuesPage,
})

function AdminValuesPage() {
  const { workspace } = Route.useRouteContext()

  return (
    <>
      <PageHeader title="Company Values" className="mb-8" />
      <ValuesSection slug={workspace.slug} />
    </>
  )
}
