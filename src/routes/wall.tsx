import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import { Search, Users, Gift } from 'lucide-react'
import { EmptyState } from '@/components/workspace/empty-state'
import { getWallNods } from '@/lib/wall.functions'
import { getDesignDefaults, type ResolvedDefaults } from '@/lib/assets.functions'
import { PublicNav } from '@/components/layout/public-nav'
import { cn } from '@/lib/utils'
import { FALLBACK_BG_COLOR } from '@/lib/constants'

type WallSearchParams = {
  search?: string
  time?: 'all' | 'week' | 'month'
  sort?: 'recent' | 'popular' | 'featured'
}

export const Route = createFileRoute('/wall')({
  validateSearch: (search: Record<string, unknown>): WallSearchParams => ({
    search: typeof search.search === 'string' ? search.search : undefined,
    time: ['all', 'week', 'month'].includes(search.time as string)
      ? (search.time as WallSearchParams['time'])
      : undefined,
    sort: ['recent', 'popular', 'featured'].includes(search.sort as string)
      ? (search.sort as WallSearchParams['sort'])
      : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [wallData, defaults] = await Promise.all([
      getWallNods({
        data: {
          search: deps.search,
          time: deps.time,
          sort: deps.sort,
          cursor: undefined,
        },
      }),
      getDesignDefaults(),
    ])
    return { ...wallData, defaults }
  },
  head: () => ({
    meta: [
      { title: 'Wall of Gratitude — Thirdnod' },
      {
        name: 'description',
        content:
          'Explore heartfelt nods of appreciation shared publicly on Thirdnod.',
      },
      { property: 'og:title', content: 'Wall of Gratitude — Thirdnod' },
      {
        property: 'og:description',
        content:
          'Explore heartfelt nods of appreciation shared publicly on Thirdnod.',
      },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
      { name: 'twitter:title', content: 'Wall of Gratitude — Thirdnod' },
    ],
  }),
  component: WallPage,
})


type WallNod = Awaited<ReturnType<typeof getWallNods>>['items'][number]
type WallIndividual = Extract<WallNod, { kind: 'individual' }>
type WallGroup = Extract<WallNod, { kind: 'group' }>

function WallPage() {
  const initialData = Route.useLoaderData()
  const searchParams = Route.useSearch()
  const navigate = useNavigate()

  const [nods, setNods] = useState<WallNod[]>(initialData.items)
  const [hasMore, setHasMore] = useState(initialData.hasMore)
  const [nextCursor, setNextCursor] = useState(initialData.nextCursor)
  const [loading, setLoading] = useState(false)
  const [searchInput, setSearchInput] = useState(searchParams.search ?? '')
  const defaults = initialData.defaults

  const currentTime = searchParams.time ?? 'all'
  const currentSort = searchParams.sort ?? 'recent'

  const updateFilters = useCallback(
    (updates: Partial<WallSearchParams>) => {
      const next = { ...searchParams, ...updates }
      if (!next.search) delete next.search
      if (next.time === 'all') delete next.time
      if (next.sort === 'recent') delete next.sort
      navigate({ to: '/wall', search: next, replace: true })
    },
    [searchParams, navigate],
  )

  const handleSearch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    updateFilters({ search: searchInput.trim() || undefined })
  }

  const loadMore = async () => {
    if (loading || !hasMore || nextCursor == null) return
    setLoading(true)
    try {
      const result = await getWallNods({
        data: {
          search: searchParams.search,
          time: searchParams.time,
          sort: searchParams.sort,
          cursor: nextCursor,
        },
      })
      setNods((prev) => [...prev, ...result.items])
      setHasMore(result.hasMore)
      setNextCursor(result.nextCursor)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-card">
      <PublicNav activePage="wall" />

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-6 pb-8 pt-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-heading text-3xl font-normal tracking-tight text-foreground">
              Public wall of gratitude
            </h1>
            <p className="mt-2 text-muted-foreground">
              Where appreciation lives. Browse heartfelt nods shared by
              people around the world.
            </p>
          </div>
          <Link
            to="/signup"
            className="inline-flex shrink-0 items-center rounded-full px-6 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--brand)' }}
          >
            Send a nod to someone
          </Link>
        </div>
      </section>

      {/* Filters */}
      <div className="mx-auto max-w-6xl px-6 pb-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <form onSubmit={handleSearch} className="relative flex-1 sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search nods, tags"
              className="h-10 w-full rounded-lg border border-border bg-white pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
            />
          </form>

          <div className="flex items-center gap-3">
            <select
              aria-label="Sort by"
              value={currentSort}
              onChange={(e) =>
                updateFilters({
                  sort: e.target.value as WallSearchParams['sort'],
                })
              }
              className="h-10 cursor-pointer rounded-lg border border-border bg-white px-3 pr-8 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
            >
              <option value="recent">Most recent</option>
              <option value="popular">Most popular</option>
              <option value="featured">Featured</option>
            </select>

            <select
              aria-label="Time range"
              value={currentTime}
              onChange={(e) =>
                updateFilters({
                  time: e.target.value as WallSearchParams['time'],
                })
              }
              className="h-10 cursor-pointer rounded-lg border border-border bg-white px-3 pr-8 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
            >
              <option value="all">All time</option>
              <option value="week">This week</option>
              <option value="month">This month</option>
            </select>
          </div>
        </div>
      </div>

      {/* Nods grid */}
      <div className="mx-auto max-w-6xl px-6 pb-12">
        {nods.length === 0 ? (
          <WallEmptyState hasSearch={!!searchParams.search} />
        ) : (
          <>
            <div className="columns-1 [column-gap:1.25rem] sm:columns-2 lg:columns-4">
              {nods.map((nod) => (
                <div
                  key={`${nod.kind}-${nod.id}`}
                  className="mb-5 break-inside-avoid"
                >
                  {nod.kind === 'group' ? (
                    <GroupTile group={nod} />
                  ) : (
                    <WallCard nod={nod} defaults={defaults} />
                  )}
                </div>
              ))}
            </div>

            {hasMore && (
              <div className="mt-8 flex justify-center">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loading}
                  className="rounded-full border border-border bg-white px-8 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                >
                  {loading ? 'Loading...' : 'Load more'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/* ─── Wall Card (individual nod) ────────────────────────────────────────── */

function getBackgroundStyle(
  nod: WallIndividual,
  defaults: ResolvedDefaults,
): React.CSSProperties {
  if (nod.backgroundColorHex) return { backgroundColor: nod.backgroundColorHex }
  if (nod.backgroundFileUrl)
    return {
      backgroundImage: `url(${nod.backgroundFileUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    }
  if (defaults.background?.colorHex)
    return { backgroundColor: defaults.background.colorHex }
  if (defaults.background?.fileUrl)
    return {
      backgroundImage: `url(${defaults.background.fileUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    }
  return { backgroundColor: FALLBACK_BG_COLOR }
}

function getSwatchStyle(
  nod: WallIndividual,
  defaults: ResolvedDefaults,
): React.CSSProperties | undefined {
  const url = nod.swatchPreviewUrl ?? defaults.swatch?.previewUrl
  if (!url) return undefined
  return {
    backgroundImage: `url(${url})`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  }
}

function WallCard({
  nod,
  defaults,
}: {
  nod: WallIndividual
  defaults: ResolvedDefaults
}) {
  const bgStyle = getBackgroundStyle(nod, defaults)
  const swatchStyle = getSwatchStyle(nod, defaults)
  const hasSwatch = !!swatchStyle

  const clampStyle: React.CSSProperties = {
    display: '-webkit-box',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: nod.clampLines,
    overflow: 'hidden',
  }

  return (
    <Link
      to="/n/$nodId"
      params={{ nodId: nod.slug || nod.id }}
      className="block"
    >
      <div
        className={cn(
          'group overflow-hidden rounded-2xl p-2.5 transition-shadow hover:shadow-lg',
          nod.featured && 'ring-2 ring-brand',
        )}
        style={bgStyle}
      >
        <div
          className={cn(
            'relative flex flex-col rounded-xl px-5 pb-4 pt-4',
            !hasSwatch && 'bg-white',
          )}
          style={hasSwatch ? swatchStyle : undefined}
        >
          {/* Top row: featured / gift */}
          {(nod.featured || nod.hasGiftCard) && (
            <div className="mb-2.5 flex items-center gap-2">
              {nod.featured && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                  ★ Featured
                </span>
              )}
              {nod.hasGiftCard && (
                <span className="text-base" role="img" aria-label="Gift attached">
                  🎁
                </span>
              )}
            </div>
          )}

          {/* Message preview — clamped by a deterministic per-nod line count */}
          <div className="relative">
            <p
              className="text-sm leading-relaxed text-foreground"
              style={clampStyle}
            >
              {nod.messagePreview}
            </p>
            {nod.likelyClamped && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-b from-transparent to-white" />
            )}
          </div>

          {nod.likelyClamped && (
            <span className="mt-2 text-[11px] font-semibold text-brand">
              Read full nod →
            </span>
          )}

          {/* Reactions */}
          {nod.reactionCount > 0 && (
            <div className="mt-2.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[11px] text-accent-foreground">
                ❤️ {nod.reactionCount}
              </span>
            </div>
          )}

          {/* Bottom: recipient */}
          <div className="mt-3 rounded-lg bg-muted/60 px-3 py-2">
            <span className="truncate text-xs text-muted-foreground">
              To {nod.recipientName ?? 'Someone special'}
            </span>
          </div>
        </div>
      </div>
    </Link>
  )
}

/* ─── Group Tile (collective nod) ───────────────────────────────────────── */

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

const AVATAR_COLORS = ['#c2553a', '#6b5cc7', '#2d8a5e', '#b58a2e']

function GroupTile({ group }: { group: WallGroup }) {
  const shown = group.contributors.slice(0, 3)
  const remaining = group.contributorCount - shown.length

  return (
    <Link to="/n/group/$groupId" params={{ groupId: group.id }} className="block">
      <div className="group relative rounded-2xl transition-shadow hover:shadow-lg">
        {/* Stacked-card edges to signal more than one voice */}
        <div className="absolute inset-0 -z-10 translate-y-1 rotate-2 rounded-2xl border border-border bg-white" />
        <div className="absolute inset-0 -z-10 translate-y-0.5 -rotate-2 rounded-2xl border border-border bg-white" />

        <div className="rounded-2xl border border-border bg-white p-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f0ecfe] px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wide text-[#6b5cc7]">
            <Users className="size-3" />
            Group nod
          </span>

          <p className="mt-3 font-heading text-[15px] font-normal leading-snug text-foreground">
            {group.title ??
              `Thank you, ${group.recipientName ?? 'someone special'}`}
          </p>

          {/* Contributor avatar cluster */}
          <div className="mt-3 flex items-center">
            {shown.map((c, i) => (
              <span
                key={i}
                className="-ml-2 flex size-7 items-center justify-center rounded-full border-2 border-white text-[10px] font-bold text-white first:ml-0"
                style={{
                  backgroundColor: AVATAR_COLORS[i % AVATAR_COLORS.length],
                  backgroundImage: c.photoUrl ? `url(${c.photoUrl})` : undefined,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              >
                {c.photoUrl ? '' : initials(c.name)}
              </span>
            ))}
            {remaining > 0 && (
              <span className="-ml-2 flex size-7 items-center justify-center rounded-full border-2 border-white bg-muted text-[10px] font-bold text-muted-foreground">
                +{remaining}
              </span>
            )}
          </div>

          <div className="mt-2 flex items-center gap-1.5 text-[11.5px] font-semibold text-[#6b5cc7]">
            <span>
              {group.contributorCount}{' '}
              {group.contributorCount === 1 ? 'person signed' : 'people signed'}
            </span>
            {group.hasGift && (
              <>
                <span className="text-muted-foreground/50">·</span>
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <Gift className="size-3" /> gift
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </Link>
  )
}

/* ─── Empty State ───────────────────────────────────────────────────────── */

function WallEmptyState({ hasSearch }: { hasSearch: boolean }) {
  return (
    <EmptyState
      className="mt-16"
      illustration={<WallIllustration />}
      title={hasSearch ? 'No nods found' : 'The wall is empty'}
      description={
        hasSearch
          ? 'Try a different search term or adjust your filters.'
          : 'Be the first to share a nod of gratitude with the world.'
      }
      action={
        !hasSearch && (
          <Link
            to="/signup"
            className="inline-flex rounded-full px-6 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--brand)' }}
          >
            Send your first nod
          </Link>
        )
      }
    />
  )
}

/* ─── Illustration ──────────────────────────────────────────────────────── */

function WallIllustration() {
  const coral = '#f07468'
  const ink = '#1c1c1c'

  return (
    <svg
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-36 w-36"
      aria-hidden="true"
    >
      {/* Wall bricks */}
      <rect x="20" y="40" width="70" height="50" rx="8" fill="#fff" stroke={ink} strokeWidth="1.5" />
      <rect x="110" y="40" width="70" height="50" rx="8" fill="#fff" stroke={ink} strokeWidth="1.5" />
      <rect x="20" y="105" width="70" height="50" rx="8" fill="#fff" stroke={ink} strokeWidth="1.5" />
      <rect x="110" y="105" width="70" height="50" rx="8" fill="#fff" stroke={ink} strokeWidth="1.5" />
      {/* Hearts on cards */}
      <path d="M 55 60 C 55 56 49 53 47 57 C 45 61 55 68 55 68 C 55 68 65 61 63 57 C 61 53 55 56 55 60 Z" fill={coral} />
      <path d="M 145 60 C 145 56 139 53 137 57 C 135 61 145 68 145 68 C 145 68 155 61 153 57 C 151 53 145 56 145 60 Z" fill={coral} />
      {/* Lines on cards */}
      <line x1="35" y1="75" x2="75" y2="75" stroke="#e5e5e5" strokeWidth="2" strokeLinecap="round" />
      <line x1="35" y1="80" x2="65" y2="80" stroke="#e5e5e5" strokeWidth="2" strokeLinecap="round" />
      <line x1="125" y1="75" x2="165" y2="75" stroke="#e5e5e5" strokeWidth="2" strokeLinecap="round" />
      <line x1="125" y1="80" x2="155" y2="80" stroke="#e5e5e5" strokeWidth="2" strokeLinecap="round" />
      {/* Stars */}
      <circle cx="100" cy="30" r="2.5" fill={coral} />
      <circle cx="30" cy="165" r="2" fill={coral} opacity="0.5" />
      <circle cx="170" cy="165" r="2" fill={coral} opacity="0.5" />
    </svg>
  )
}
