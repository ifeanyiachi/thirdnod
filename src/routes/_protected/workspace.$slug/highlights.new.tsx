import { createFileRoute, redirect } from '@tanstack/react-router'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'
import { listValues } from '@/lib/workspace-values.functions'
import { getHighlightComposerData } from '@/lib/workspace-highlight.functions'
import { HighlightComposer } from '@/components/workspace/highlight-composer'
import { effectiveRole, hasPermission } from '@/lib/permissions'
import type { StoredWorkspaceRole } from '@/lib/permissions'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/highlights/new',
)({
  beforeLoad: ({ context }) => {
    const role = effectiveRole(context.member.role as StoredWorkspaceRole, context.isOwner)
    if (!hasPermission(role, 'highlights.create')) {
      throw redirect({ to: `/workspace/${context.workspace.slug}/dashboard` as '/' })
    }
  },
  loader: async ({ params }) => {
    const slug = params.slug
    const [members, values, composerData] = await Promise.all([
      getWorkspaceMembers({ data: { slug } }),
      listValues({ data: { slug, activeOnly: true } }),
      getHighlightComposerData({ data: { slug } }),
    ])
    return { members, values, composerData }
  },
  component: HighlightNewPage,
})

function HighlightNewPage() {
  const { members, values, composerData } = Route.useLoaderData()
  const { slug } = Route.useParams()
  const { user } = Route.useRouteContext()

  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-6 py-8">
      <h1 className="mb-6 font-heading text-xl font-normal text-foreground">
        Create Highlight
      </h1>
      <HighlightComposer
        slug={slug}
        currentUserId={user.id}
        members={members}
        values={values}
        composerData={composerData}
      />
    </div>
  )
}
