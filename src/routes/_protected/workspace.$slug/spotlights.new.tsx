import { createFileRoute } from '@tanstack/react-router'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'
import { listValues } from '@/lib/workspace-values.functions'
import { getSpotlightComposerData } from '@/lib/workspace-spotlight.functions'
import { SpotlightComposer } from '@/components/workspace/spotlight-composer'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/spotlights/new',
)({
  loader: async ({ params }) => {
    const slug = params.slug
    const [members, values, composerData] = await Promise.all([
      getWorkspaceMembers({ data: { slug } }),
      listValues({ data: { slug, activeOnly: true } }),
      getSpotlightComposerData({ data: { slug } }),
    ])
    return { members, values, composerData }
  },
  component: SpotlightNewPage,
})

function SpotlightNewPage() {
  const { members, values, composerData } = Route.useLoaderData()
  const { slug } = Route.useParams()
  const { user } = Route.useRouteContext()

  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-6 py-8">
      <h1 className="mb-6 font-heading text-xl font-normal text-foreground">
        Create Spotlight
      </h1>
      <SpotlightComposer
        slug={slug}
        currentUserId={user.id}
        members={members}
        values={values}
        composerData={composerData}
      />
    </div>
  )
}
