import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { PageHeader } from '@/components/workspace/page-header'
import {
  GeneralSection,
  FeaturesSection,
  CelebrationsSection,
  EconomySection,
  ValuesSection,
  JoinLinkSection,
  EmailDomainSection,
  DangerZoneSection,
} from '@/components/workspace/settings'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/settings',
)({
  component: WorkspaceSettingsPage,
})

function WorkspaceSettingsPage() {
  const { workspace, member } = Route.useRouteContext()
  const navigate = useNavigate()

  const isAdmin = member.role === 'workspace_admin'

  if (!isAdmin) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-muted-foreground">
          Only workspace admins can access settings.
        </p>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-2xl px-6 sm:px-8 py-8">
        <PageHeader title="Settings" className="mb-8" />

        <GeneralSection workspace={workspace} />
        <FeaturesSection workspace={workspace} />
        <CelebrationsSection workspace={workspace} />
        <EconomySection workspace={workspace} />
        <ValuesSection slug={workspace.slug} />
        <JoinLinkSection workspace={workspace} />
        <EmailDomainSection workspace={workspace} />
        <DangerZoneSection
          slug={workspace.slug}
          onDeleted={() => navigate({ to: '/nods' })}
        />
      </div>
    </div>
  )
}
