import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { getWorkspaceSession } from '@/lib/workspace.functions'
import { getMyPoints } from '@/lib/workspace-points.functions'
import { WorkspaceSidebar } from '@/components/workspace/workspace-sidebar'
import { WorkspaceTopBar } from '@/components/workspace/workspace-top-bar'
import { SendNodProvider } from '@/components/workspace/send-nod-modal'

export const Route = createFileRoute('/_protected/workspace/$slug')({
  beforeLoad: async ({ params, context }) => {
    const result = await getWorkspaceSession({ data: { slug: params.slug } })
    if (!result) {
      throw redirect({ to: '/nods' })
    }
    const isOwner = result.workspace.ownerId === context.user.id
    return { workspace: result.workspace, member: result.member, isOwner }
  },
  loader: async ({ params }) => {
    const points = await getMyPoints({ data: { slug: params.slug } })
    return { points }
  },
  component: WorkspaceLayout,
})

function WorkspaceLayout() {
  const { workspace, member, user, isOwner } = Route.useRouteContext()
  const { points } = Route.useLoaderData()

  return (
    <SendNodProvider slug={workspace.slug} currentUser={user}>
      <div className="flex h-screen overflow-hidden bg-background">
        <WorkspaceSidebar
          workspace={workspace}
          memberRole={member.role ?? 'member'}
          isOwner={isOwner}
          memberTeams={member.teams}
        />
        <div className="flex flex-1 flex-col overflow-hidden">
          <WorkspaceTopBar
            slug={workspace.slug}
            memberRole={member.role ?? 'member'}
            isOwner={isOwner}
            userName={user.name}
            userImage={user.image}
            userEmail={user.email}
            points={points}
          />
          <main className="flex flex-1 flex-col overflow-hidden">
            <Outlet />
          </main>
        </div>
      </div>
    </SendNodProvider>
  )
}
