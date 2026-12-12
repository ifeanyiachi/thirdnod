import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import { MessageCircle, Plus, Search } from 'lucide-react'
import { EmptyState } from '@/components/workspace/empty-state'
import { getWallNods } from '@/lib/wall.functions'
import { getDesignDefaults, type ResolvedDefaults } from '@/lib/assets.functions'
import { CoverBackground, useCoverFont } from '@/components/nods/group-cover'
import { hasCover } from '@/lib/group-cover'
import { GiftMark, PinboardPage, StaffPick, Tape } from '@/components/pinboard/board'
import {
  backgroundStyle,
  fontStyle,
  paperInk,
  paperStyle,
  resolvePaper,
  tiltFor,
} from '@/components/pinboard/design'
import { cn } from '@/lib/utils'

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

const SORTS = [
  { value: 'recent', label: 'Most recent' },
  { value: 'popular', label: 'Most loved' },
  { value: 'featured', label: 'Featured' },
] as const

const TIMES = [
  { value: 'all', label: 'All time' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
] as const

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

  const handleSearch = (e: React.SyntheticEvent<HTMLFormElement>) => {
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
    <PinboardPage>
      <main className="mx-auto max-w-[1240px] px-[clamp(16px,4vw,40px)]">
        {/* Hero */}
        <section className="flex flex-wrap items-end justify-between gap-8 pb-9 pt-14">
          <div className="flex max-w-[640px] flex-col gap-2.5">
            <h1 className="m-0 text-display-lg font-bold">
              The wall of <span className="text-brand">gratitude</span>
            </h1>
            <p className="m-0 text-title-sm leading-relaxed text-ink-soft font-normal">
              Thank-you notes pinned up for everyone to read. Leave a reaction, write back, or pin one of your own.
            </p>
          </div>
          <Link
            to="/nods/new"
            search={{ draftId: undefined, fromCart: undefined, recipientName: undefined, recipientEmail: undefined }}
            className="inline-flex -rotate-2 items-center gap-2.5 rounded bg-highlight px-6 py-4 text-body-lg font-semibold text-foreground no-underline shadow-[0_8px_18px_-8px_rgba(60,40,20,0.45)]"
          >
            <Plus className="size-[18px]" />
            Pin a nod
          </Link>
        </section>

        {/* Filters */}
        <section
          aria-label="Filter nods"
          className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] bg-background px-5 py-[18px] shadow-[0_1px_0_#d8cab9]"
        >
          <div className="flex flex-wrap items-center gap-2">
            {SORTS.map((s) => {
              const active = currentSort === s.value
              return (
                <button
                  key={s.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateFilters({ sort: s.value })}
                  className={cn(
                    'rounded-full px-[18px] py-3 text-body',
                    active
                      ? 'bg-foreground font-semibold text-white'
                      : 'border border-paper-edge bg-white text-foreground',
                  )}
                >
                  {s.label}
                </button>
              )
            })}
            <span aria-hidden="true" className="mx-1.5 h-6 w-px bg-paper-edge" />
            {TIMES.map((t) => {
              const active = currentTime === t.value
              return (
                <button
                  key={t.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateFilters({ time: t.value })}
                  className={cn(
                    'rounded-full border px-4 py-3 text-body',
                    active
                      ? 'border-brand-edge bg-brand-soft font-semibold text-brand-deep'
                      : 'border-transparent text-ink-soft',
                  )}
                >
                  {t.label}
                </button>
              )
            })}
          </div>
          <form
            onSubmit={handleSearch}
            className="flex min-h-[46px] flex-[0_1_300px] items-center gap-2.5 rounded-full border border-paper-edge bg-white px-4"
          >
            <Search aria-hidden="true" className="size-[18px] text-ink-soft" />
            <label htmlFor="wall-search" className="sr-only">
              Search nods
            </label>
            <input
              id="wall-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search nods, tags"
              className="min-w-0 flex-1 border-none bg-transparent text-body-lg text-foreground outline-none placeholder:text-muted-foreground"
            />
          </form>
        </section>

        {/* Board */}
        {nods.length === 0 ? (
          <WallEmptyState hasSearch={!!searchParams.search} />
        ) : (
          <>
            <section aria-label="Nods" className="columns-1 gap-9 px-2 pb-6 pt-12 sm:columns-2 lg:columns-4">
              {nods.map((nod) =>
                nod.kind === 'group' ? (
                  <GroupNote key={`group-${nod.id}`} group={nod} />
                ) : (
                  <NodNote key={`individual-${nod.id}`} nod={nod} defaults={defaults} />
                ),
              )}
            </section>

            {hasMore && (
              <div className="flex justify-center pb-[88px] pt-2">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loading}
                  className="rounded-full border border-paper-edge bg-background px-8 py-3.5 text-body-lg font-semibold text-foreground shadow-[0_6px_14px_-8px_rgba(60,40,20,0.4)] disabled:opacity-50"
                >
                  {loading ? 'Loading…' : 'Show more notes'}
                </button>
              </div>
            )}
          </>
        )}
        {!hasMore && <div className="pb-16" />}
      </main>
    </PinboardPage>
  )
}

/* ─── Note footer: reactions, gift, comments ───────────────────────────── */

function NoteFooter({
  topEmojis,
  reactions,
  comments,
  gift,
  soft,
  rule,
}: {
  topEmojis: string[]
  reactions: number
  comments: number
  gift: boolean
  soft: string
  rule: string
}) {
  return (
    <div
      className="mt-3.5 flex items-center justify-between gap-2 border-t border-dashed pt-3 font-sans text-body-sm"
      style={{ color: soft, borderColor: rule }}
    >
      <span className="inline-flex items-center gap-1.5">
        {topEmojis.length > 0 && (
          <span aria-hidden="true" className="text-body-lg">
            {topEmojis.join('')}
          </span>
        )}
        <span aria-label={`${reactions} reactions`}>{reactions}</span>
      </span>
      <span className="inline-flex items-center gap-2.5">
        {gift && <GiftMark />}
        <span className="inline-flex items-center gap-1" aria-label={`${comments} comments`}>
          <MessageCircle aria-hidden="true" className="size-3.5" />
          {comments}
        </span>
      </span>
    </div>
  )
}

/* ─── Individual nod: its background, its paper, its font ──────────────── */

function NodNote({ nod, defaults }: { nod: WallIndividual; defaults: ResolvedDefaults }) {
  const font = nod.font ?? defaults.font
  useCoverFont(font)
  const tilt = tiltFor(nod.id)
  const paper = resolvePaper({ colorHex: nod.swatchColorHex, previewUrl: nod.swatchPreviewUrl }, defaults)
  const { ink, soft, rule } = paperInk(paper)

  return (
    <Link
      to="/n/$nodId"
      params={{ nodId: nod.slug || nod.id }}
      className="group relative mb-11 block break-inside-avoid rounded-lg p-3 no-underline shadow-[0_10px_20px_-12px_rgba(60,40,20,0.5)] transition-[rotate,translate,box-shadow] duration-200 hover:-translate-y-1 hover:!rotate-0 hover:shadow-[0_18px_30px_-12px_rgba(60,40,20,0.35)]"
      style={{
        ...backgroundStyle(
          { colorHex: nod.backgroundColorHex, fileUrl: nod.backgroundFileUrl },
          defaults,
        ),
        rotate: `${tilt.rotate}deg`,
      }}
    >
      <Tape rotate={tilt.tape} className="-top-3 h-[26px] w-[88px]" />
      {nod.featured && <StaffPick className="-right-3.5 -top-4 size-16 text-title-sm font-normal" />}
      <div className="rounded-[5px] px-5 pb-4 pt-[26px]" style={{ ...paperStyle(paper), color: ink }}>
        <p
          className="m-0 text-body-lg leading-relaxed"
          style={{
            ...fontStyle(font),
            display: '-webkit-box',
            WebkitBoxOrient: 'vertical',
            WebkitLineClamp: nod.clampLines,
            overflow: 'hidden',
          }}
        >
          {nod.messagePreview}
        </p>
        <NoteFooter
          topEmojis={nod.topEmojis}
          reactions={nod.reactionCount}
          comments={nod.commentCount}
          gift={nod.hasGiftCard}
          soft={soft}
          rule={rule}
        />
      </div>
    </Link>
  )
}

/* ─── Group card: its cover around a white card ─────────────────────────── */

function GroupNote({ group }: { group: WallGroup }) {
  const tilt = tiltFor(group.id)
  const cover = hasCover(group.cover) ? group.cover : null
  const names = group.contributors.map((c) => c.name)
  const more = group.contributorCount - names.length
  const signatures = names.join(' · ') + (more > 0 ? ` and ${more} more` : '')
  const accent = cover?.accent ?? null

  return (
    <Link
      to="/n/group/$groupId"
      params={{ groupId: group.id }}
      className="gathering-surface relative isolate mb-11 block break-inside-avoid overflow-visible rounded-lg p-3 no-underline shadow-[0_10px_20px_-12px_rgba(60,40,20,0.5)] transition-[rotate,translate,box-shadow] duration-200 hover:-translate-y-1 hover:!rotate-0"
      data-occasion={group.occasion ?? undefined}
      style={{
        rotate: `${tilt.rotate}deg`,
        ...(accent ? ({ '--cover-accent': accent } as React.CSSProperties) : {}),
      }}
    >
      <span aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden rounded-lg">
        <CoverBackground cover={cover} />
      </span>
      <Tape rotate={tilt.tape} className="-top-3 h-[26px] w-[88px]" />
      <div className="rounded-[5px] bg-white px-5 pb-4 pt-[26px] text-foreground">
        <div className="flex flex-col gap-3">
          <span
            className="self-start rounded-full bg-gather-accent px-2.5 py-[5px] text-eyebrow uppercase text-white"
            style={accent ? { backgroundColor: `color-mix(in srgb, ${accent} 70%, #1e1a17)` } : undefined}
          >
            Group card · {group.contributorCount} signed
          </span>
          <p className="m-0 text-title-lg">
            {group.title ?? `Thank you, ${group.recipientName ?? 'someone special'}`}
          </p>
          {signatures && <p className="m-0 text-title-lg text-ink-soft">{signatures}</p>}
        </div>
        <NoteFooter
          topEmojis={group.topEmojis}
          reactions={group.reactionCount}
          comments={group.commentCount}
          gift={group.hasGift}
          soft="#4d443c"
          rule="rgba(30,26,23,.25)"
        />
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
            className="inline-flex rounded-full px-6 py-2.5 text-body font-medium text-white transition-opacity hover:opacity-90"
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
