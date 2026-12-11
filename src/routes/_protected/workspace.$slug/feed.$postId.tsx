import { createFileRoute, Link } from '@tanstack/react-router'
import { usePermissions } from '@/hooks/use-permissions'
import { ArrowLeft } from 'lucide-react'
import { getFeedPost } from '@/lib/workspace-feed.functions'
import { FeedCard } from '@/components/workspace/feed/feed-card'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/feed/$postId',
)({
  loader: ({ params }) =>
    getFeedPost({
      data: { slug: params.slug, postId: params.postId },
    }),
  component: FeedPostDetailPage,
})

function FeedPostDetailPage() {
  const post = Route.useLoaderData()
  const { slug } = Route.useParams()
  const { user, member, isOwner } = Route.useRouteContext()
  const { isAdmin } = usePermissions(member.role, isOwner)

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <Link
          to="/workspace/$slug/feed"
          params={{ slug }}
          className="mb-6 inline-flex items-center gap-1.5 text-body text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to Feed
        </Link>

        <FeedCard
          post={post}
          slug={slug}
          isPinned={!!post.pinnedUntil}
          currentUserId={user.id}
          isAdmin={isAdmin}
        />
      </div>
    </div>
  )
}
