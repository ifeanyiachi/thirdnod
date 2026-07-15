import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { useState, useCallback, useEffect, useRef } from 'react'
import { Heart } from 'lucide-react'
import { getFeedPosts, getNewPostsCount } from '@/lib/workspace-feed.functions'
import { listValues } from '@/lib/workspace-values.functions'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'
import { getMyPoints } from '@/lib/workspace-points.functions'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/workspace/page-header'
import { EmptyState } from '@/components/workspace/empty-state'
import { FeedCard, type FeedPost } from '@/components/workspace/feed/feed-card'
import { FeedFilterBar } from '@/components/workspace/feed/feed-filter-bar'
import { NewPostsBanner } from '@/components/workspace/feed/new-posts-banner'
import { FeedComposer, ComposerFAB } from '@/components/workspace/feed/feed-composer'
import { FeedSidebar } from '@/components/workspace/feed/feed-sidebar'

type FeedPostType =
  | 'peer_recognition'
  | 'spotlight'
  | 'milestone'
  | 'nomination_winner'
  | 'incentive_completion'
  | 'badge_earned'
  | 'level_up'
  | 'group_recognition'

type FeedSearchParams = {
  type?: string
  valueId?: string
  time?: string
  q?: string
  sort?: string
  senderId?: string
  recipientId?: string
  department?: string
  hashtag?: string
}

export const Route = createFileRoute('/_protected/workspace/$slug/feed')({
  validateSearch: (search: Record<string, unknown>): FeedSearchParams => ({
    type: typeof search.type === 'string' ? search.type : undefined,
    valueId: typeof search.valueId === 'string' ? search.valueId : undefined,
    time: ['week', 'month', 'quarter', 'all'].includes(search.time as string)
      ? (search.time as string)
      : undefined,
    q: typeof search.q === 'string' ? search.q : undefined,
    sort: search.sort === 'popular' ? 'popular' : undefined,
    senderId: typeof search.senderId === 'string' ? search.senderId : undefined,
    recipientId: typeof search.recipientId === 'string' ? search.recipientId : undefined,
    department: typeof search.department === 'string' ? search.department : undefined,
    hashtag: typeof search.hashtag === 'string' ? search.hashtag : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ params, deps }) => {
    const [feedData, values, members, points] = await Promise.all([
      getFeedPosts({
        data: {
          slug: params.slug,
          postType: deps.type as FeedPostType,
          valueId: deps.valueId,
          timeRange: deps.time as 'week' | 'month' | 'quarter' | 'all' | undefined,
          search: deps.q,
          sort: deps.sort as 'recent' | 'popular' | undefined,
          senderId: deps.senderId,
          recipientId: deps.recipientId,
          department: deps.department,
          hashtag: deps.hashtag,
        },
      }),
      listValues({ data: { slug: params.slug, activeOnly: true } }),
      getWorkspaceMembers({ data: { slug: params.slug } }),
      getMyPoints({ data: { slug: params.slug } }),
    ])
    return { feedData, values, members, points }
  },
  component: WorkspaceFeedPage,
})

function WorkspaceFeedPage() {
  const { feedData: initialData, values, members, points } = Route.useLoaderData()
  const { slug } = Route.useParams()
  const { user, member } = Route.useRouteContext()
  const isAdmin = member.role === 'workspace_admin'
  const searchParams = Route.useSearch()
  const navigate = useNavigate()
  const router = useRouter()

  const [pinned, setPinned] = useState<FeedPost[]>(initialData.pinned)
  const [items, setItems] = useState<FeedPost[]>(initialData.items)
  const [nextCursor, setNextCursor] = useState(initialData.nextCursor)
  const [loading, setLoading] = useState(false)
  const [mobileComposerOpen, setMobileComposerOpen] = useState(false)

  const [newPostsCount, setNewPostsCount] = useState(0)
  const latestPublishedAt = useRef<string | null>(
    initialData.pinned[0]?.publishedAt ?? initialData.items[0]?.publishedAt ?? null,
  )

  useEffect(() => {
    setPinned(initialData.pinned)
    setItems(initialData.items)
    setNextCursor(initialData.nextCursor)
    setNewPostsCount(0)
    latestPublishedAt.current =
      initialData.pinned[0]?.publishedAt ?? initialData.items[0]?.publishedAt ?? null
  }, [initialData])

  // Poll for new posts every 30s
  useEffect(() => {
    if (!latestPublishedAt.current) return

    const poll = async () => {
      try {
        const result = await getNewPostsCount({
          data: { slug, since: latestPublishedAt.current! },
        })
        setNewPostsCount(result.count)
      } catch {
        // ignore polling errors
      }
    }

    const id = setInterval(poll, 30_000)
    return () => clearInterval(id)
  }, [slug])

  const updateFilters = useCallback(
    (updates: Partial<{ postType?: string; valueId?: string; timeRange?: string; search?: string; sort?: string; senderId?: string; recipientId?: string; department?: string; hashtag?: string }>) => {
      const next: FeedSearchParams = { ...searchParams }

      if ('postType' in updates) next.type = updates.postType
      if ('valueId' in updates) next.valueId = updates.valueId
      if ('timeRange' in updates) next.time = updates.timeRange
      if ('search' in updates) next.q = updates.search
      if ('sort' in updates) next.sort = updates.sort
      if ('senderId' in updates) next.senderId = updates.senderId
      if ('recipientId' in updates) next.recipientId = updates.recipientId
      if ('department' in updates) next.department = updates.department
      if ('hashtag' in updates) next.hashtag = updates.hashtag

      if (!next.type) delete next.type
      if (!next.valueId) delete next.valueId
      if (!next.time || next.time === 'all') delete next.time
      if (!next.q) delete next.q
      if (!next.sort || next.sort === 'recent') delete next.sort
      if (!next.senderId) delete next.senderId
      if (!next.recipientId) delete next.recipientId
      if (!next.department) delete next.department
      if (!next.hashtag) delete next.hashtag

      navigate({
        to: '/workspace/$slug/feed',
        params: { slug },
        search: next,
        replace: true,
      })
    },
    [searchParams, navigate, slug],
  )

  const loadMore = async () => {
    if (loading || !nextCursor) return
    setLoading(true)
    try {
      const result = await getFeedPosts({
        data: {
          slug,
          cursor: nextCursor,
          postType: searchParams.type as FeedPostType,
          valueId: searchParams.valueId,
          timeRange: searchParams.time as 'week' | 'month' | 'quarter' | 'all' | undefined,
          search: searchParams.q,
          sort: searchParams.sort as 'recent' | 'popular' | undefined,
          senderId: searchParams.senderId,
          recipientId: searchParams.recipientId,
          department: searchParams.department,
          hashtag: searchParams.hashtag,
        },
      })
      setItems((prev) => [...prev, ...result.items])
      setNextCursor(result.nextCursor)
    } finally {
      setLoading(false)
    }
  }

  const handleLoadNewPosts = async () => {
    try {
      const result = await getFeedPosts({
        data: {
          slug,
          postType: searchParams.type as FeedPostType,
          valueId: searchParams.valueId,
          timeRange: searchParams.time as 'week' | 'month' | 'quarter' | 'all' | undefined,
          search: searchParams.q,
          sort: searchParams.sort as 'recent' | 'popular' | undefined,
          senderId: searchParams.senderId,
          recipientId: searchParams.recipientId,
          department: searchParams.department,
          hashtag: searchParams.hashtag,
        },
      })
      setPinned(result.pinned)
      setItems(result.items)
      setNextCursor(result.nextCursor)
      setNewPostsCount(0)
      latestPublishedAt.current =
        result.pinned[0]?.publishedAt ?? result.items[0]?.publishedAt ?? null
    } catch {
      // ignore
    }
  }

  const handlePostCreated = () => {
    setMobileComposerOpen(false)
    router.invalidate()
  }

  const hasAnyPosts = pinned.length > 0 || items.length > 0

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <PageHeader
          title="Recognition Feed"
          subtitle="Celebrate your team's achievements"
          action={
            points.recognitionMode !== 'cash' ? (
              <div className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs">
                <span className="text-muted-foreground">Allowance: </span>
                <span className="font-semibold text-foreground">{points.allowanceRemaining}</span>
                <span className="text-muted-foreground"> / {points.monthlyAllowance} pts</span>
              </div>
            ) : undefined
          }
          className="mb-6"
        />

        <div className="flex gap-6">
          {/* Main feed column */}
          <div className="min-w-0 flex-1">
            {/* Composer — desktop: always visible, mobile: shown via FAB */}
            <div className="mb-6 hidden sm:block">
              <FeedComposer
                slug={slug}
                members={members}
                values={values}
                points={points}
                currentUser={user}
                onPostCreated={handlePostCreated}
              />
            </div>

            {/* Mobile composer overlay */}
            {mobileComposerOpen && (
              <div className="fixed inset-0 z-40 flex items-end bg-black/40 sm:hidden">
                <div className="w-full rounded-t-2xl bg-background p-4">
                  <FeedComposer
                    slug={slug}
                    members={members}
                    values={values}
                    points={points}
                    currentUser={user}
                    onPostCreated={handlePostCreated}
                  />
                </div>
              </div>
            )}

            {/* Filter bar */}
            <FeedFilterBar
              filters={{
                postType: searchParams.type,
                valueId: searchParams.valueId,
                timeRange: searchParams.time,
                search: searchParams.q,
                sort: searchParams.sort,
                senderId: searchParams.senderId,
                recipientId: searchParams.recipientId,
                department: searchParams.department,
                hashtag: searchParams.hashtag,
              }}
              values={values}
              members={members.map((m) => ({ userId: m.userId, name: m.userName ?? m.userEmail ?? 'Unknown', image: m.userImage ?? null }))}
              departments={[...new Set(members.filter((m) => m.department).map((m) => m.department!))]}
              onFilterChange={updateFilters}
              className="mb-6"
            />

            {/* New posts banner */}
            {newPostsCount > 0 && (
              <div className="mb-4">
                <NewPostsBanner count={newPostsCount} onLoad={handleLoadNewPosts} />
              </div>
            )}

            {/* Feed */}
            {!hasAnyPosts ? (
              <EmptyState
                icon={Heart}
                title={searchParams.q ? 'No posts found' : 'No recognition posts yet'}
                description={
                  searchParams.q
                    ? 'Try a different search term or adjust your filters.'
                    : 'Be the first to recognize a teammate!'
                }
              />
            ) : (
              <div className="space-y-4">
                {pinned.map((post) => (
                  <FeedCard key={post.id} post={post} slug={slug} isPinned currentUserId={user.id} isAdmin={isAdmin} />
                ))}

                {items.map((post) => (
                  <FeedCard key={post.id} post={post} slug={slug} currentUserId={user.id} isAdmin={isAdmin} />
                ))}

                {nextCursor && (
                  <div className="flex justify-center pt-4">
                    <Button
                      variant="outline"
                      onClick={loadMore}
                      disabled={loading}
                      className="rounded-full px-8"
                    >
                      {loading ? 'Loading...' : 'Load more'}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right sidebar — desktop only */}
          <FeedSidebar
            slug={slug}
            points={{
              allowanceRemaining: points.allowanceRemaining,
              redeemableBalance: points.redeemableBalance,
            }}
            birthdayOptOut={member.birthdayOptOut ?? false}
            memberId={member.id}
          />
        </div>
      </div>

      {/* Mobile FAB */}
      {!mobileComposerOpen && (
        <ComposerFAB onClick={() => setMobileComposerOpen(true)} />
      )}
    </div>
  )
}
