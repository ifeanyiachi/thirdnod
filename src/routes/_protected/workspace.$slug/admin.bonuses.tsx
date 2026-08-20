import { createFileRoute } from '@tanstack/react-router'
import { BonusSection } from '@/components/workspace/settings'
import { PageHeader } from '@/components/workspace/page-header'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/admin/bonuses',
)({
  component: AdminBonusesPage,
})

function AdminBonusesPage() {
  const { workspace } = Route.useRouteContext()

  return (
    <>
      <PageHeader title="Bonuses" className="mb-8" />
      <BonusSection slug={workspace.slug} />
    </>
  )
}
