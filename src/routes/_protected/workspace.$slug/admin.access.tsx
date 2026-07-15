import { createFileRoute } from '@tanstack/react-router'
import { JoinLinkSection, EmailDomainSection } from '@/components/workspace/settings'
import { PageHeader } from '@/components/workspace/page-header'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/admin/access',
)({
  component: AdminAccessPage,
})

function AdminAccessPage() {
  const { workspace } = Route.useRouteContext()

  return (
    <>
      <PageHeader title="Join & Access" className="mb-8" />
      <JoinLinkSection workspace={workspace} />
      <div className="mt-6">
        <EmailDomainSection workspace={workspace} />
      </div>
    </>
  )
}
