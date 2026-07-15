import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { DangerZoneSection } from '@/components/workspace/settings'
import { PageHeader } from '@/components/workspace/page-header'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/admin/danger',
)({
  component: AdminDangerPage,
})

function AdminDangerPage() {
  const { workspace } = Route.useRouteContext()
  const navigate = useNavigate()

  return (
    <>
      <PageHeader title="Danger Zone" className="mb-8" />
      <DangerZoneSection
        slug={workspace.slug}
        onDeleted={() => navigate({ to: '/nods' })}
      />
    </>
  )
}
