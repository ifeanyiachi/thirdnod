import { createFileRoute } from '@tanstack/react-router'
import { EconomySection } from '@/components/workspace/settings'
import { PageHeader } from '@/components/workspace/page-header'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/admin/economy',
)({
  component: AdminEconomyPage,
})

function AdminEconomyPage() {
  const { workspace } = Route.useRouteContext()

  return (
    <>
      <PageHeader title="Points & Economy" className="mb-8" />
      <EconomySection workspace={workspace} />
    </>
  )
}
