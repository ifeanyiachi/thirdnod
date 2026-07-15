import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { getWorkspaceSession } from '@/lib/workspace.functions'
import { WorkspaceSidebar } from '@/components/workspace/workspace-sidebar'
import { WorkspaceTopBar } from '@/components/workspace/workspace-top-bar'

export const Route = createFileRoute('/_protected/workspace/$slug')({
  beforeLoad: async ({ params }) => {
    const result = await getWorkspaceSession({ data: { slug: params.slug } })
    if (!result) {
      throw redirect({ to: '/nods' })
    }
    return { workspace: result.workspace, member: result.member }
  },
  component: WorkspaceLayout,
})

function WorkspaceLayout() {
  const { workspace, member, user } = Route.useRouteContext()

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <WorkspaceSidebar
        workspace={workspace}
        memberRole={member.role ?? 'member'}
        memberTeams={member.teams}
      />
      <div className="flex flex-1 flex-col overflow-hidden">
        <WorkspaceTopBar
          workspace={workspace}
          userName={user.name}
          userImage={user.image}
          userEmail={user.email}
        />
        <main className="flex flex-1 flex-col overflow-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
