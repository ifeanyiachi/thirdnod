import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import { Search } from 'lucide-react'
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
          offset: 0,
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

function WallPage() {
  const initialData = Route.useLoaderData()
  const searchParams = Route.useSearch()
  const navigate = useNavigate()

  const [nods, setNods] = useState<WallNod[]>(initialData.items)
  const [hasMore, setHasMore] = useState(initialData.hasMore)
  const [nextOffset, setNextOffset] = useState(initialData.nextOffset)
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
    if (loading || !hasMore || nextOffset == null) return
    setLoading(true)
    try {
      const result = await getWallNods({
        data: {
          search: searchParams.search,
          time: searchParams.time,
          sort: searchParams.sort,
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
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {nods.map((nod) => (
                <WallCard key={nod.id} nod={nod} defaults={defaults} />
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

/* ─── Wall Card ─────────────────────────────────────────────────────────── */

function getBackgroundStyle(
  nod: WallNod,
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
  nod: WallNod,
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
  nod: WallNod
  defaults: ResolvedDefaults
}) {
  const bgStyle = getBackgroundStyle(nod, defaults)
  const swatchStyle = getSwatchStyle(nod, defaults)
  const hasSwatch = !!swatchStyle

  return (
    <Link
      to="/n/$nodId"
      params={{ nodId: nod.slug || nod.id }}
      className="block"
    >
      <div
        className="group overflow-hidden rounded-2xl p-2.5 transition-shadow hover:shadow-lg"
        style={bgStyle}
      >
        <div
          className={cn(
            'relative flex min-h-[220px] flex-col rounded-xl px-5 pb-4 pt-5',
            !hasSwatch && 'bg-white',
          )}
          style={hasSwatch ? swatchStyle : undefined}
        >
          {/* Top row: gift icon */}
          <div className="mb-3 flex items-center">
            {nod.hasGiftCard && (
              <span className="text-lg" role="img" aria-label="Gift attached">
                🎁
              </span>
            )}
          </div>

          {/* Centered message */}
          <div className="flex flex-1 items-center justify-center px-1">
            <p className="line-clamp-6 text-center text-sm font-medium leading-relaxed text-foreground">
              {nod.summary || nod.messagePreview || 'A nod of appreciation'}
            </p>
          </div>

          {/* Bottom: recipient */}
          <div className="mt-4 rounded-lg bg-muted/60 px-3 py-2">
            <span className="truncate text-xs text-muted-foreground">
              To {nod.recipientName ?? 'Someone special'}
            </span>
          </div>
        </div>
      </div>
    </Link>
  )
}

/* ─── Empty State ───────────────────────────────────────────────────────── */

function WallEmptyState({ hasSearch }: { hasSearch: boolean }) {
  return (
    <div className="mt-16 flex flex-col items-center justify-center text-center">
      <WallIllustration />
      <h2 className="mt-6 font-heading text-xl font-normal tracking-tight text-foreground">
        {hasSearch ? 'No nods found' : 'The wall is empty'}
      </h2>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        {hasSearch
          ? 'Try a different search term or adjust your filters.'
          : 'Be the first to share a nod of gratitude with the world.'}
      </p>
      {!hasSearch && (
        <Link
          to="/signup"
          className="mt-6 inline-flex rounded-full px-6 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: 'var(--brand)' }}
        >
          Send your first nod
        </Link>
      )}
    </div>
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
