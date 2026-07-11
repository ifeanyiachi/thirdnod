import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState, useCallback, useEffect, memo } from 'react'
import { Search, Heart, Send, ThumbsUp } from 'lucide-react'
import { getWorkspaceWallNods } from '@/lib/workspace-nods.functions'
import { listValues } from '@/lib/workspace-values.functions'
import { voteOnRecognition, unvoteRecognition } from '@/lib/workspace-votes.functions'
import { getMyPoints } from '@/lib/workspace-points.functions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/workspace/page-header'
import { FilterBar } from '@/components/workspace/filter-bar'
import { EmptyState } from '@/components/workspace/empty-state'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

type WallSearchParams = {
  search?: string
  time?: 'all' | 'week' | 'month'
  sort?: 'recent' | 'popular'
  valueId?: string
}

export const Route = createFileRoute(
  '/_protected/workspace/$slug/wall',
)({
  validateSearch: (search: Record<string, unknown>): WallSearchParams => ({
    search: typeof search.search === 'string' ? search.search : undefined,
    time: ['all', 'week', 'month'].includes(search.time as string)
      ? (search.time as WallSearchParams['time'])
      : undefined,
    sort: ['recent', 'popular'].includes(search.sort as string)
      ? (search.sort as WallSearchParams['sort'])
      : undefined,
    valueId: typeof search.valueId === 'string' ? search.valueId : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ params, deps }) => {
    const [wallData, values, points] = await Promise.all([
      getWorkspaceWallNods({
        data: {
          slug: params.slug,
          search: deps.search,
          time: deps.time,
          sort: deps.sort,
          valueId: deps.valueId,
          offset: 0,
        },
      }),
      listValues({ data: { slug: params.slug, activeOnly: true } }),
      getMyPoints({ data: { slug: params.slug } }),
    ])
    return { wallData, values, points }
  },
  component: WorkspaceWallPage,
})

const DEFAULT_BG = '#fde8da'

type WallNod = Awaited<ReturnType<typeof getWorkspaceWallNods>>['items'][number]

function WorkspaceWallPage() {
  const { wallData: initialData, values, points } = Route.useLoaderData()
  const { slug } = Route.useParams()
  const searchParams = Route.useSearch()
  const navigate = useNavigate()

  const [nods, setNods] = useState<WallNod[]>(initialData.items)
  const [hasMore, setHasMore] = useState(initialData.hasMore)
  const [nextOffset, setNextOffset] = useState(initialData.nextOffset)
  const [loading, setLoading] = useState(false)
  const [searchInput, setSearchInput] = useState(searchParams.search ?? '')
  const [myAllowance, setMyAllowance] = useState(points.allowanceRemaining)

  useEffect(() => {
    setNods(initialData.items)
    setHasMore(initialData.hasMore)
    setNextOffset(initialData.nextOffset)
  }, [initialData])

  useEffect(() => {
    setMyAllowance(points.allowanceRemaining)
  }, [points.allowanceRemaining])

  const handleVote = useCallback(async (nodId: string) => {
    try {
      const result = await voteOnRecognition({ data: { slug, nodId } })
      setNods((prev) =>
        prev.map((n) =>
          n.id === nodId
            ? { ...n, voteCount: result.voteCount, hasVoted: true }
            : n,
        ),
      )
      if (points.recognitionMode !== 'cash') {
        setMyAllowance((a) => Math.max(0, a - 1))
      }
    } catch {
      // silently fail — user sees no change
    }
  }, [slug, points.recognitionMode])

  const handleUnvote = useCallback(async (nodId: string) => {
    try {
      await unvoteRecognition({ data: { slug, nodId } })
      setNods((prev) =>
        prev.map((n) =>
          n.id === nodId
            ? { ...n, voteCount: Math.max(0, n.voteCount - 1), hasVoted: false }
            : n,
        ),
      )
      if (points.recognitionMode !== 'cash') {
        setMyAllowance((a) => a + 1)
      }
    } catch (err) {
      console.error('UNVOTE_ERROR:', err)
    }
  }, [slug, points.recognitionMode])

  const currentTime = searchParams.time ?? 'all'
  const currentSort = searchParams.sort ?? 'recent'
  const currentValueId = searchParams.valueId

  const updateFilters = useCallback(
    (updates: Partial<WallSearchParams>) => {
      const next = { ...searchParams, ...updates }
      if (!next.search) delete next.search
      if (next.time === 'all') delete next.time
      if (next.sort === 'recent') delete next.sort
      navigate({
        to: '/workspace/$slug/wall',
        params: { slug },
        search: next,
        replace: true,
      })
    },
    [searchParams, navigate, slug],
  )

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    updateFilters({ search: searchInput.trim() || undefined })
  }

  const loadMore = async () => {
    if (loading || !hasMore || nextOffset == null) return
    setLoading(true)
    try {
      const result = await getWorkspaceWallNods({
        data: {
          slug,
          search: searchParams.search,
          time: searchParams.time,
          sort: searchParams.sort,
          valueId: searchParams.valueId,
          offset: nextOffset,
        },
      })
      setNods((prev) => [...prev, ...result.items])
      setHasMore(result.hasMore)
      setNextOffset(result.nextOffset)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 sm:px-8 py-8">
        <PageHeader
          title="Recognition Wall"
          subtitle="Nods shared within your team"
          action={
            points.recognitionMode !== 'cash' ? (
              <div className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs">
                <span className="text-muted-foreground">Allowance: </span>
                <span className="font-semibold text-foreground">{myAllowance}</span>
                <span className="text-muted-foreground"> / {points.monthlyAllowance} pts</span>
              </div>
            ) : undefined
          }
          className="mb-8"
        />

        {/* Filters */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <form onSubmit={handleSearch} className="relative flex-1 sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search nods..."
              className="pl-9"
            />
          </form>

          <div className="flex items-center gap-2">
            <FilterBar
              options={[
                { value: 'all' as const, label: 'All time' },
                { value: 'week' as const, label: 'This week' },
                { value: 'month' as const, label: 'This month' },
              ]}
              value={currentTime}
              onChange={(v) => updateFilters({ time: v })}
            />
            <FilterBar
              options={[
                { value: 'recent' as const, label: 'Recent' },
                { value: 'popular' as const, label: 'Popular' },
              ]}
              value={currentSort}
              onChange={(v) => updateFilters({ sort: v })}
            />
          </div>
        </div>

        {/* Value filters */}
        {values.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => updateFilters({ valueId: undefined })}
              className={cn(
                'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                !currentValueId
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-border text-muted-foreground hover:text-foreground',
              )}
            >
              All values
            </button>
            {values.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() =>
                  updateFilters({
                    valueId: currentValueId === v.id ? undefined : v.id,
                  })
                }
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                  currentValueId === v.id
                    ? 'border-brand bg-brand/10 text-brand'
                    : 'border-border text-muted-foreground hover:text-foreground',
                )}
              >
                {v.emoji && <span>{v.emoji}</span>}
                {v.name}
              </button>
            ))}
          </div>
        )}

        {/* Grid */}
        {nods.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              icon={Heart}
              title={searchParams.search ? 'No nods found' : 'No nods yet'}
              description={
                searchParams.search
                  ? 'Try a different search term or adjust your filters.'
                  : 'Be the first to recognize a teammate.'
              }
              action={
                !searchParams.search ? (
                  <Link
                    to="/workspace/$slug/nods/new"
                    params={{ slug }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
                  >
                    <Send className="size-3.5" />
                    Send the first nod
                  </Link>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            <div className="mt-6 columns-1 gap-4 sm:columns-2 lg:columns-3">
              {nods.map((nod) => (
                <WallCard
                  key={nod.id}
                  nod={nod}
                  slug={slug}
                  onVote={handleVote}
                  onUnvote={handleUnvote}
                />
              ))}
            </div>

            {hasMore && (
              <div className="mt-8 flex justify-center">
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
          </>
        )}
      </div>
    </div>
  )
}

const WallCard = memo(function WallCard({
  nod,
  slug,
  onVote,
  onUnvote,
}: {
  nod: WallNod
  slug: string
  onVote: (nodId: string) => void
  onUnvote: (nodId: string) => void
}) {
  const formattedDate = nod.publishedAt
    ? new Date(nod.publishedAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      })
    : null

  const bgStyle: React.CSSProperties = nod.backgroundColorHex
    ? { backgroundColor: nod.backgroundColorHex }
    : nod.backgroundFileUrl
      ? {
          backgroundImage: `url(${nod.backgroundFileUrl})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : { backgroundColor: DEFAULT_BG }

  return (
    <div className="group mb-4 break-inside-avoid">
      <div className="overflow-hidden rounded-xl border border-border bg-white shadow-sm transition-shadow hover:shadow-md">
        <Link
          to="/workspace/$slug/nods/$nodId"
          params={{ slug, nodId: nod.id }}
        >
          <div className="relative h-24" style={bgStyle} />

          <div className="px-5 pt-5">
            {nod.recipientName && (
              <p className="text-xs text-muted-foreground">
                For{' '}
                <span className="font-medium text-foreground">
                  {nod.recipientName}
                </span>
              </p>
            )}

            {nod.values.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {nod.values.map((v) => (
                  <Badge
                    key={v.id}
                    variant="brand"
                    shape="pill"
                  >
                    {v.emoji && <span>{v.emoji}</span>}
                    {v.name}
                  </Badge>
                ))}
              </div>
            )}

            {nod.summary ? (
              <p className="mt-1.5 text-sm font-medium leading-snug text-foreground">
                {nod.summary}
              </p>
            ) : (
              <p className="mt-1.5 line-clamp-3 text-sm leading-snug text-foreground/80">
                {nod.messagePreview}
              </p>
            )}
          </div>
        </Link>

        <div className="flex items-center justify-between px-5 pb-3 pt-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => (nod.hasVoted ? onUnvote(nod.id) : onVote(nod.id))}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                nod.hasVoted
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-border text-muted-foreground hover:border-brand/50 hover:text-brand',
              )}
            >
              <ThumbsUp className="size-3" />
              {nod.voteCount > 0 && <span>{nod.voteCount}</span>}
            </button>
            {nod.senderName && (
              <span className="text-xs text-muted-foreground">
                by {nod.senderName}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {nod.reactionCount > 0 && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Heart className="size-3" />
                {nod.reactionCount}
              </span>
            )}
            {formattedDate && (
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {formattedDate}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
})
