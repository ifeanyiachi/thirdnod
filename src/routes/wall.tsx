import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState, useSyncExternalStore } from 'react'
import { MessageCircle, Plus, Search } from 'lucide-react'
import { EmptyState } from '@/components/workspace/empty-state'
import { getWallNods } from '@/lib/wall.functions'
import { getDesignDefaults, type ResolvedDefaults } from '@/lib/assets.functions'
import { CoverBackground, useCoverFont } from '@/components/nods/group-cover'
import { PublicNav } from '@/components/layout/public-nav'
import { hasCover } from '@/lib/group-cover'
import { wallColumns } from '@/lib/wall-columns'
import { GiftMark } from '@/components/pinboard/board'
import { backgroundStyle, fontStyle, paperInk, paperStyle, resolvePaper } from '@/components/pinboard/design'
import { cn } from '@/lib/utils'

type WallSearchParams = {
  search?: string
  sort?: 'recent' | 'popular' | 'featured'
}

export const Route = createFileRoute('/wall')({
  validateSearch: (search: Record<string, unknown>): WallSearchParams => ({
    search: typeof search.search === 'string' ? search.search : undefined,
    sort: ['recent', 'popular', 'featured'].includes(search.sort as string)
      ? (search.sort as WallSearchParams['sort'])
      : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [wallData, defaults] = await Promise.all([
      getWallNods({ data: { search: deps.search, sort: deps.sort } }),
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

const SEND_NOD_SEARCH = {
  draftId: undefined,
  fromCart: undefined,
  recipientName: undefined,
  recipientEmail: undefined,
}

function WallPage() {
  const data = Route.useLoaderData()
  const searchParams = Route.useSearch()
  const navigate = useNavigate()
  const [searchInput, setSearchInput] = useState(searchParams.search ?? '')
  const currentSort = searchParams.sort ?? 'recent'

  const updateFilters = (updates: WallSearchParams) => {
    const next = { ...searchParams, ...updates }
    if (!next.search) delete next.search
    if (next.sort === 'recent') delete next.sort
    navigate({ to: '/wall', search: next, replace: true })
  }

  const handleSearch = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault()
    updateFilters({ search: searchInput.trim() || undefined })
  }

  return (
    <div className="min-h-screen bg-white text-foreground">
      <PublicNav activePage="wall" />
      <main className="mx-auto max-w-[1290px] px-4 pb-16 sm:px-[clamp(16px,4vw,56px)]">
        <header className="pb-8 pt-8 lg:pb-10 lg:pt-14">
          <h1 className="m-0 text-display">The wall of gratitude</h1>
          <p className="m-0 mt-2.5 text-body-lg text-ink-soft">Thank-you notes for everyone to read.</p>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 lg:mt-8">
            <div role="group" aria-label="Sort nods" className="flex gap-6">
              {SORTS.map((s) => {
                const active = currentSort === s.value
                return (
                  <button
                    key={s.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateFilters({ sort: s.value })}
                    className={cn(
                      'min-h-11 whitespace-nowrap border-b-2 text-body',
                      active
                        ? 'border-foreground font-semibold text-foreground'
                        : 'border-transparent font-medium text-ink-soft hover:text-foreground',
                    )}
                  >
                    {s.label}
                  </button>
                )
              })}
            </div>
            <form
              role="search"
              onSubmit={handleSearch}
              className="flex min-h-11 w-full items-center gap-2.5 border-b border-paper-edge focus-within:border-foreground sm:w-56"
            >
              <Search aria-hidden="true" className="size-[17px] shrink-0 text-ink-soft" />
              <label htmlFor="wall-search" className="sr-only">
                Search nods
              </label>
              <input
                id="wall-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search nods"
                className="min-w-0 flex-1 border-none bg-transparent text-body-lg text-foreground outline-none placeholder:text-muted-foreground"
              />
            </form>
          </div>
        </header>

        {data.items.length === 0 && !data.lead ? (
          <WallEmptyState hasSearch={!!searchParams.search} />
        ) : (
          // A new sort or search starts a fresh board, dropping the extra pages loaded for the last one.
          <WallBoard key={`${currentSort}:${searchParams.search ?? ''}`} data={data} filters={searchParams} />
        )}
      </main>
    </div>
  )
}

/* ─── Board ─────────────────────────────────────────────────────────────── */

const COLUMN_LAYOUTS = [
  { count: 2, grid: 'grid-cols-2', visible: 'grid lg:hidden' },
  { count: 3, grid: 'grid-cols-3', visible: 'hidden lg:grid xl:hidden' },
  { count: 4, grid: 'grid-cols-4', visible: 'hidden xl:grid' },
]

const LG = '(min-width: 64rem)'
const XL = '(min-width: 80rem)'

function subscribeToWidth(onChange: () => void) {
  const queries = [window.matchMedia(LG), window.matchMedia(XL)]
  queries.forEach((q) => q.addEventListener('change', onChange))
  return () => queries.forEach((q) => q.removeEventListener('change', onChange))
}

/** Columns that fit the screen; null on the server, which can't know. */
function useColumnCount(): number | null {
  return useSyncExternalStore(
    subscribeToWidth,
    () => (window.matchMedia(XL).matches ? 4 : window.matchMedia(LG).matches ? 3 : 2),
    () => null,
  )
}

/** Rough height in pixels, only to keep the columns even. */
function estimateHeight(nod: WallNod): number {
  if (nod.kind === 'group') return 280
  const [charsPerLine, lineHeight] = isScript(nod.font) ? [20, 30] : [25, 26]
  const lines = Math.min(nod.clampLines, Math.ceil(nod.messagePreview.length / charsPerLine))
  return 190 + lines * lineHeight
}

const LEAD_HEIGHT = 480

function WallBoard({
  data,
  filters,
}: {
  data: ReturnType<typeof Route.useLoaderData>
  filters: WallSearchParams
}) {
  const { lead, defaults } = data
  const [more, setMore] = useState<{ items: WallNod[]; hasMore: boolean; nextCursor: string | null } | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const columnCount = useColumnCount()

  const { hasMore, nextCursor } = more ?? data
  const nods = [...data.items, ...(more?.items ?? [])].filter((nod) => nod.id !== lead?.id)

  const loadMore = async () => {
    if (loading || !nextCursor) return
    setLoading(true)
    setFailed(false)
    try {
      const result = await getWallNods({ data: { ...filters, cursor: nextCursor } })
      setMore((prev) => ({
        items: [...(prev?.items ?? []), ...result.items],
        hasMore: result.hasMore,
        nextCursor: result.nextCursor,
      }))
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }

  const renderColumn = (column: WallNod[]) =>
    column.map((nod) =>
      nod.kind === 'group' ? (
        <GroupNote key={`group-${nod.id}`} group={nod} />
      ) : (
        <NodNote key={`individual-${nod.id}`} nod={nod} defaults={defaults} />
      ),
    )

  return (
    <>
      <section aria-label="Nods">
        {/* The server sends every layout and CSS shows the one that fits; the browser then keeps only that one. */}
        {COLUMN_LAYOUTS.filter((l) => columnCount === null || l.count === columnCount).map((layout) => {
          const [first, second, ...rest] = wallColumns(nods, layout.count, estimateHeight, lead ? LEAD_HEIGHT : 0)
          return (
            <div key={layout.count} className={cn('items-start gap-x-3.5 lg:gap-x-6', layout.visible, layout.grid)}>
              <div className="col-span-2">
                {lead && <NodNote nod={lead} defaults={defaults} lead />}
                <div className="grid grid-cols-2 items-start gap-x-3.5 lg:gap-x-6">
                  <div className="min-w-0">{renderColumn(first!)}</div>
                  <div className="min-w-0">{renderColumn(second!)}</div>
                </div>
              </div>
              {rest.map((column, i) => (
                <div key={i} className="min-w-0">
                  {renderColumn(column)}
                </div>
              ))}
            </div>
          )
        })}
      </section>

      <div className="flex flex-col items-center gap-4 pt-2">
        {failed && (
          <p role="alert" className="m-0 text-body text-destructive-strong">
            Those nods didn’t load. Try again.
          </p>
        )}
        {hasMore && (
          <button
            type="button"
            onClick={loadMore}
            disabled={loading}
            className="min-h-11 rounded-full border border-paper-edge bg-white px-5 text-body font-semibold text-foreground transition-colors hover:border-foreground disabled:opacity-50"
          >
            {loading ? 'Loading…' : 'Show more nods'}
          </button>
        )}
        {/* On phones the nav's own "Send a nod" is behind the menu. */}
        <Link
          to="/nods/new"
          search={SEND_NOD_SEARCH}
          className="inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-brand-strong px-6 text-body-lg font-semibold text-white no-underline md:hidden"
        >
          <Plus aria-hidden="true" className="size-[18px]" />
          Send a nod
        </Link>
      </div>
    </>
  )
}

/* ─── A nod on the wall: paper on its background, caption underneath ────── */

/** Script faces run small, so they get a bigger role. */
const SCRIPT_FONTS = ['Caveat', 'Dancing Script', 'Pacifico', 'Satisfy']

function isScript(font: { familyName: string } | null) {
  return !!font && SCRIPT_FONTS.includes(font.familyName)
}

const NOTE_LINK = 'group mb-7 block text-foreground no-underline lg:mb-9'
const PAPER =
  'relative shadow-[0_1px_2px_rgba(40,30,20,0.16),0_18px_30px_-18px_rgba(40,30,20,0.45)] transition-shadow duration-200 group-hover:shadow-[0_1px_2px_rgba(40,30,20,0.16),0_22px_36px_-16px_rgba(40,30,20,0.36)] motion-reduce:transition-none'
const PAPER_PADDING = 'px-3.5 py-[18px] lg:px-6 lg:py-[30px]'

/** Softens the background so the paper stands out; the outline keeps pale ones visible on the white page. */
function MountVeil() {
  return <span aria-hidden="true" className="absolute inset-0 border border-foreground/10 bg-white/70" />
}

function NodNote({ nod, defaults, lead = false }: { nod: WallIndividual; defaults: ResolvedDefaults; lead?: boolean }) {
  const font = nod.font ?? defaults.font
  useCoverFont(font)
  const script = isScript(font)
  const paper = resolvePaper({ colorHex: nod.swatchColorHex, previewUrl: nod.swatchPreviewUrl }, defaults)

  return (
    <Link to="/n/$nodId" params={{ nodId: nod.slug || nod.id }} className={NOTE_LINK}>
      <div
        className={cn('relative overflow-hidden', lead ? 'p-5 lg:p-[34px]' : 'p-2.5 lg:p-[18px]')}
        style={backgroundStyle({ colorHex: nod.backgroundColorHex, fileUrl: nod.backgroundFileUrl }, defaults)}
      >
        <MountVeil />
        <div
          className={cn(PAPER, lead ? 'px-6 py-8 lg:px-11 lg:py-[52px]' : PAPER_PADDING)}
          style={{ ...paperStyle(paper), color: paperInk(paper).ink }}
        >
          <p
            className={cn(
              // The right padding leaves room for script letters that lean past the line's end.
              'm-0 pr-1.5 font-normal wrap-break-word text-pretty',
              lead
                ? script
                  ? 'text-headline lg:text-display'
                  : 'text-title lg:text-headline'
                : script
                  ? 'text-title lg:text-title-lg'
                  : 'text-body lg:text-body-lg',
            )}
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
        </div>
      </div>
      <NoteCaption
        to={nod.recipientName}
        from={nod.senderName}
        staffPick={nod.featured}
        wide={lead}
        topEmoji={nod.topEmojis[0]}
        reactions={nod.reactionCount}
        comments={nod.commentCount}
        gift={nod.hasGiftCard}
      />
    </Link>
  )
}

function GroupNote({ group }: { group: WallGroup }) {
  const cover = hasCover(group.cover) ? group.cover : null
  const names = group.contributors.slice(0, 3).map((c) => c.name)
  const more = group.contributorCount - names.length
  const signatures = names.length > 0 ? `${names.join(', ')}${more > 0 ? ` and ${more} more` : ''} signed` : null
  const accent = cover?.accent ?? null

  return (
    <Link to="/n/group/$groupId" params={{ groupId: group.id }} className={NOTE_LINK}>
      <div
        className="gathering-surface relative isolate overflow-hidden p-2.5 lg:p-[18px]"
        data-occasion={group.occasion ?? undefined}
        style={accent ? ({ '--cover-accent': accent } as React.CSSProperties) : undefined}
      >
        <CoverBackground cover={cover} />
        <span aria-hidden="true" className="absolute inset-0 border border-foreground/10" />
        <div className={cn(PAPER, PAPER_PADDING, 'bg-white text-foreground')}>
          <p className="m-0 text-title wrap-break-word text-balance lg:text-title-lg">
            {group.title ?? `Thank you, ${group.recipientName ?? 'someone special'}`}
          </p>
          {signatures && <p className="m-0 mt-2.5 text-body wrap-break-word text-ink-soft">{signatures}</p>}
        </div>
      </div>
      <NoteCaption
        to={group.recipientName}
        from={group.contributorCount > 0 ? `${group.contributorCount} ${group.contributorCount === 1 ? 'person' : 'people'}` : null}
        topEmoji={group.topEmojis[0]}
        reactions={group.reactionCount}
        comments={group.commentCount}
        gift={group.hasGift}
      />
    </Link>
  )
}

/** Who it is to and from, and how people responded. Two-column phones have no room for the sender. */
function NoteCaption({
  to,
  from,
  staffPick = false,
  wide = false,
  topEmoji,
  reactions,
  comments,
  gift,
}: {
  to: string | null
  from: string | null
  staffPick?: boolean
  wide?: boolean
  topEmoji?: string
  reactions: number
  comments: number
  gift: boolean
}) {
  return (
    <div className={cn('mt-2.5 flex justify-between gap-x-3 gap-y-0.5 lg:mt-3', !wide && 'flex-col sm:flex-row')}>
      <div className="min-w-0">
        <p className="m-0 text-body font-semibold wrap-break-word">To {to || 'someone special'}</p>
        <p className={cn('m-0 text-body wrap-break-word text-ink-soft', !wide && !staffPick && 'hidden sm:block')}>
          {from && <span className={cn('mr-2', !wide && 'hidden sm:inline')}>From {from}</span>}
          {staffPick && <span className="whitespace-nowrap text-body-sm font-semibold text-brand-strong">Staff pick</span>}
        </p>
      </div>
      <div className="flex h-[21px] shrink-0 items-center gap-3 text-body text-ink-soft">
        {gift && <GiftMark />}
        {reactions > 0 && (
          <span className="inline-flex items-center gap-1.5">
            {topEmoji && <span aria-hidden="true">{topEmoji}</span>}
            {reactions}
            <span className="sr-only">{reactions === 1 ? 'reaction' : 'reactions'}</span>
          </span>
        )}
        {comments > 0 && (
          <span className="inline-flex items-center gap-1">
            <MessageCircle aria-hidden="true" className="size-[15px]" />
            {comments}
            <span className="sr-only">{comments === 1 ? 'comment' : 'comments'}</span>
          </span>
        )}
      </div>
    </div>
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
