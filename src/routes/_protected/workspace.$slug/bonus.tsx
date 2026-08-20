import { createFileRoute, useNavigate, redirect } from '@tanstack/react-router'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'
import { BonusModal } from '@/components/workspace/bonus-modal'
import { effectiveRole, hasPermission } from '@/lib/permissions'
import type { StoredWorkspaceRole } from '@/lib/permissions'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/bonus',
)({
  beforeLoad: ({ context }) => {
    const role = effectiveRole(context.member.role as StoredWorkspaceRole, context.isOwner)
    if (!hasPermission(role, 'bonuses.create')) {
      throw redirect({ to: `/workspace/${context.workspace.slug}/dashboard` as '/' })
    }
  },
  loader: async ({ params }) => {
    const members = await getWorkspaceMembers({ data: { slug: params.slug } })
    return { members }
  },
  component: BonusPage,
})

function BonusPage() {
  const { members } = Route.useLoaderData()
  const { slug } = Route.useParams()
  const { user } = Route.useRouteContext()
  const navigate = useNavigate()

  const memberIdMap: Record<string, string> = {}
  for (const m of members) {
    memberIdMap[m.userId] = m.id
  }

  return (
    <BonusModal
      slug={slug}
      currentUserId={user.id}
      members={members}
      memberIdMap={memberIdMap}
      onClose={() => navigate({ to: '/workspace/$slug/feed', params: { slug } })}
    />
  )
}
