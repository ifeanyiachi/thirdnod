import { createFileRoute } from '@tanstack/react-router'
import { GeneralSection } from '@/components/workspace/settings'
import { PageHeader } from '@/components/workspace/page-header'

export const Route = createFileRoute('/_protected/workspace/$slug/admin/')({
  component: AdminGeneralPage,
})

function AdminGeneralPage() {
  const { workspace } = Route.useRouteContext()

  return (
    <>
      <PageHeader title="General" className="mb-8" />
      <GeneralSection workspace={workspace} />
    </>
  )
}
