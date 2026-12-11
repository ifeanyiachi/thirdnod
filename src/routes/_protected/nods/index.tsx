import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState, useMemo, memo } from 'react'
import {
  Search,
  Mic,
  FileEdit,
  Gift,
  Plus,
} from 'lucide-react'

import { FALLBACK_BG_COLOR, getProfileUrl } from '@/lib/constants'
import { getDashboardData } from '@/lib/dashboard.functions'
import { getActiveAssets } from '@/lib/assets.functions'
import { getCartItemCount } from '@/lib/cart.functions'
import { type NoteFilter } from '@/components/dashboard/sidebar'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_protected/nods/')({
  validateSearch: (search: Record<string, unknown>): { filter?: NoteFilter } => ({
    filter: ['sent', 'drafts', 'received', 'archived'].includes(
      search.filter as string,
    )
      ? (search.filter as NoteFilter)
      : undefined,
  }),
  loader: async () => {
    const [data, cartItemCount, assets] = await Promise.all([
      getDashboardData(),
      getCartItemCount(),
      getActiveAssets(),
    ])
    return { ...data, cartItemCount, assets }
  },
  component: NotesPage,
})

import type { Customization } from '@/lib/schemas'

type NodRow = {
  id: string
  slug: string | null
  kind: 'sent' | 'received' | 'draft'
  displayName: string
  summary: string
  date: Date | string | null
  status?: string | null
  hasGiftCard?: boolean
  hasAudio?: boolean
  customization?: Customization
}

function buildNodRows(
  sentNods: Array<{
    id: string
    slug: string | null
    recipientName: string
    summary: string
    status: string | null
    hasGiftCard: boolean
    hasAudio: boolean
    customization: Customization
    date: Date | string | null
  }>,
  drafts: Array<{
    id: string
    recipientName: string
    summary: string
    hasAudio: boolean
    customization: Customization
    updatedAt: Date | string | null
  }>,
  receivedNods: Array<{
    id: string
    nodId: string | null
    slug: string | null
    senderName: string
    summary: string
    hasAudio: boolean
    customization: Customization
    publishedAt: Date | string | null
  }>,
  archivedNods: Array<{
    id: string
    slug: string | null
    recipientName: string
    summary: string
    status: string | null
    hasGiftCard: boolean
    hasAudio: boolean
    customization: Customization
    date: Date | string | null
  }>,
  filter: NoteFilter,
  search: string,
): NodRow[] {
  let rows: NodRow[] = []

  if (filter === 'all' || filter === 'sent') {
    rows.push(
      ...sentNods.map((n) => ({
        id: n.id,
        slug: n.slug ?? null,
        kind: 'sent' as const,
        displayName: n.recipientName,
        summary: n.summary,
        date: n.date,
        status: n.status,
        hasGiftCard: n.hasGiftCard,
        hasAudio: n.hasAudio,
        customization: n.customization,
      })),
    )
  }

  if (filter === 'all' || filter === 'drafts') {
    rows.push(
      ...drafts.map((n) => ({
        id: n.id,
        slug: null,
        kind: 'draft' as const,
        displayName: n.recipientName,
        summary: n.summary,
        date: n.updatedAt,
        status: 'draft' as const,
        hasAudio: n.hasAudio,
        customization: n.customization,
      })),
    )
  }

  if (filter === 'all' || filter === 'received') {
    rows.push(
      ...receivedNods.map((n) => ({
        id: n.id,
        slug: n.slug ?? null,
        kind: 'received' as const,
        displayName: `From ${n.senderName}`,
        summary: n.summary,
        date: n.publishedAt,
        hasAudio: n.hasAudio,
        customization: n.customization,
      })),
    )
  }

  if (filter === 'archived') {
    rows.push(
      ...archivedNods.map((n) => ({
        id: n.id,
        slug: n.slug ?? null,
        kind: 'sent' as const,
        displayName: n.recipientName,
        summary: n.summary,
        date: n.date,
        status: n.status,
        hasGiftCard: n.hasGiftCard,
        hasAudio: n.hasAudio,
        customization: n.customization,
      })),
    )
  }

  if (search.trim()) {
    const q = search.toLowerCase()
    rows = rows.filter(
      (r) =>
        r.displayName.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q),
    )
  }

  rows.sort((a, b) => {
    const da = a.date ? new Date(a.date).getTime() : 0
    const db = b.date ? new Date(b.date).getTime() : 0
    return db - da
  })

  return rows
}

type AssetMap = {
  backgrounds: Map<string, { colorHex: string | null; fileUrl: string | null }>
  swatches: Map<string, { previewUrl: string | null }>
  defaultBg: { colorHex: string | null; fileUrl: string | null } | null
  defaultSwatch: { previewUrl: string | null } | null
}

function NotesPage() {
  const { sentNods, drafts, receivedNods, archivedNods, cartItemCount, assets } = Route.useLoaderData()
  const { user, workspaces, walletBalance, wishlistEnabled } = Route.useRouteContext()
  const { filter: filterParam } = Route.useSearch()
  const filter: NoteFilter = filterParam ?? 'all'
  const navigate = useNavigate()
  const [search, setSearch] = useState('')

  const nods = useMemo(
    () => buildNodRows(sentNods, drafts, receivedNods, archivedNods, filter, search),
    [sentNods, drafts, receivedNods, archivedNods, filter, search],
  )
  const profileUrl = getProfileUrl(user)

  const assetMap: AssetMap = useMemo(() => ({
    backgrounds: new Map(
      assets.backgrounds.map((b) => [b.id, { colorHex: b.colorHex, fileUrl: b.fileUrl }]),
    ),
    swatches: new Map(
      assets.swatches.map((s) => [s.id, { previewUrl: s.previewUrl }]),
    ),
    defaultBg: assets.defaults.background
      ? { colorHex: assets.defaults.background.colorHex, fileUrl: assets.defaults.background.fileUrl }
      : null,
    defaultSwatch: assets.defaults.swatch
      ? { previewUrl: assets.defaults.swatch.previewUrl }
      : null,
  }), [assets])

  const handleFilterChange = (f: NoteFilter) => {
    navigate({ to: '/nods', search: f === 'all' ? {} : { filter: f } })
  }

  return (
    <AppShell
      activePage="nods"
      profileUrl={profileUrl}
      userName={user.name}
      userImage={user.image}
      cartItemCount={cartItemCount}
      walletBalance={walletBalance}
      workspaces={workspaces}
      wishlistEnabled={wishlistEnabled}
      pageTitle="Nods"
      pageDescription="Create, customize, and share appreciation nods"
    >
      <div className="px-4 pb-8 pt-5 md:px-8 md:pt-7">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <NotesHeader
              filter={filter}
              onFilterChange={handleFilterChange}
              search={search}
              onSearch={setSearch}
            />
          </div>
          <Link to="/nods/new" search={{ draftId: undefined, fromCart: undefined, recipientName: undefined, recipientEmail: undefined }}>
            <Button
              variant="brand"
              className="h-10 gap-2 text-body-sm font-medium"
            >
              <Plus className="size-4" />
              Create new
            </Button>
          </Link>
        </div>
        <div className="mt-6 flex-1">
          {nods.length === 0 ? (
            <NotesEmptyState filter={filter} />
          ) : (
            <NodsGrid nods={nods} assetMap={assetMap} />
          )}
        </div>
      </div>
    </AppShell>
  )
}

/* ─── Header ─────────────────────────────────────────────────────────────── */

const FILTER_TABS: { label: string; value: NoteFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Sent', value: 'sent' },
  { label: 'Drafts', value: 'drafts' },
  { label: 'Received', value: 'received' },
  { label: 'Archived', value: 'archived' },
]

function NotesHeader({
  filter,
  onFilterChange,
  search,
  onSearch,
}: {
  filter: NoteFilter
  onFilterChange: (f: NoteFilter) => void
  search: string
  onSearch: (v: string) => void
}) {
  return (
    <>
      <div className="relative w-48 shrink-0">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search nods..."
          className="w-full rounded-lg border border-border bg-transparent py-2 pl-9 pr-3 text-body text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
        />
      </div>
      <div className="flex items-center gap-2 overflow-x-auto">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => onFilterChange(tab.value)}
            className={cn(
              'shrink-0 rounded-full px-4 py-1.5 text-caption font-medium transition-colors',
              filter === tab.value
                ? 'border border-brand text-brand-strong'
                : 'border border-border text-foreground hover:bg-muted',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </>
  )
}

/* ─── Empty State ────────────────────────────────────────────────────────── */

const EMPTY_MESSAGES: Record<NoteFilter, { title: string; description: string }> = {
  all: {
    title: 'Tell someone how amazing they are',
    description: 'Nods you send or receive will appear here',
  },
  sent: {
    title: 'No sent nods yet',
    description: 'Nods you send will appear here',
  },
  drafts: {
    title: 'No drafts yet',
    description: 'Nods you save as drafts will appear here',
  },
  received: {
    title: 'No received nods yet',
    description: 'Nods people send you will appear here',
  },
  archived: {
    title: 'No archived nods',
    description: 'Nods you archive will appear here',
  },
}

function NotesEmptyState({ filter }: { filter: NoteFilter }) {
  const msg = EMPTY_MESSAGES[filter]

  return (
    <div className="flex min-h-[480px] flex-col items-center justify-center rounded-2xl bg-muted/50 px-8 py-16 text-center">
      <EmptyNodIllustration />
      <h2 className="mt-6 text-title-lg leading-tight text-foreground">
        {msg.title}
      </h2>
      <p className="mt-2.5 text-body text-muted-foreground">
        {msg.description}
      </p>
      <Link to="/nods/new" search={{ draftId: undefined, fromCart: undefined, recipientName: undefined, recipientEmail: undefined }} className="mt-8">
        <Button
          variant="brand"
          className="h-11 rounded-full px-8 text-body font-medium"
        >
          {filter === 'drafts' ? 'Start a new nod' : 'Send your first nod'}
        </Button>
      </Link>
    </div>
  )
}

/* ─── Nods Grid ─────────────────────────────────────────────────────────── */


function NodsGrid({ nods, assetMap }: { nods: NodRow[]; assetMap: AssetMap }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {nods.map((nod) => (
        <NodCard key={`${nod.kind}-${nod.id}`} nod={nod} assetMap={assetMap} />
      ))}
    </div>
  )
}

function defaultBgStyle(assetMap: AssetMap): React.CSSProperties {
  const d = assetMap.defaultBg
  if (d?.colorHex) return { backgroundColor: d.colorHex }
  if (d?.fileUrl) return { backgroundImage: `url(${d.fileUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
  return { backgroundColor: FALLBACK_BG_COLOR }
}

function defaultSwatchStyle(assetMap: AssetMap): React.CSSProperties {
  const d = assetMap.defaultSwatch
  if (d?.previewUrl) return { backgroundImage: `url(${d.previewUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
  return {}
}

function getBackgroundStyle(
  customization: Customization | undefined,
  assetMap: AssetMap,
): React.CSSProperties {
  const bgId = customization?.backgroundId
  if (!bgId) return defaultBgStyle(assetMap)
  const bg = assetMap.backgrounds.get(bgId)
  if (!bg) return defaultBgStyle(assetMap)
  if (bg.colorHex) return { backgroundColor: bg.colorHex }
  if (bg.fileUrl) return { backgroundImage: `url(${bg.fileUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
  return defaultBgStyle(assetMap)
}

function getSwatchStyle(
  customization: Customization | undefined,
  assetMap: AssetMap,
): React.CSSProperties {
  const swId = customization?.swatchId
  if (!swId) return defaultSwatchStyle(assetMap)
  const sw = assetMap.swatches.get(swId)
  if (!sw?.previewUrl) return defaultSwatchStyle(assetMap)
  return { backgroundImage: `url(${sw.previewUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
}

const NodCard = memo(function NodCard({ nod, assetMap }: { nod: NodRow; assetMap: AssetMap }) {
  const bgStyle = getBackgroundStyle(nod.customization, assetMap)
  const swatchStyle = getSwatchStyle(nod.customization, assetMap)
  const hasSwatch = !!nod.customization?.swatchId && !!assetMap.swatches.get(nod.customization.swatchId)?.previewUrl

  const card = (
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
        {/* Top row: icons */}
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {nod.hasGiftCard && (
              <span className="flex size-6 items-center justify-center rounded-full bg-brand/10">
                <Gift className="size-3.5 text-brand" />
              </span>
            )}
            {nod.hasAudio && (
              <span className="flex size-6 items-center justify-center rounded-full bg-black/5">
                <Mic className="size-3.5 text-foreground/70" />
              </span>
            )}
          </div>
          {nod.kind === 'draft' && (
            <span className="flex size-6 items-center justify-center rounded-full bg-warning-soft">
              <FileEdit className="size-3 text-warning-strong" />
            </span>
          )}
        </div>

        {/* Message body */}
        <div className="flex flex-1 items-center justify-center px-1">
          <p className="line-clamp-6 text-center text-body font-medium leading-relaxed text-foreground">
            {nod.summary || 'Untitled nod'}
          </p>
        </div>

        {/* Bottom row */}
        <div className="mt-4 flex items-center justify-between">
          <span className="truncate text-caption text-muted-foreground">
            {nod.kind === 'received' ? nod.displayName : `To ${nod.displayName}`}
          </span>
          <span className="shrink-0 rounded-full border border-brand/30 px-3 py-1 text-micro font-medium text-brand-strong transition-colors group-hover:border-brand group-hover:bg-brand/5">
            {nod.kind === 'draft' ? 'Continue editing' : 'Read full nod'}
          </span>
        </div>
      </div>
    </div>
  )

  if (nod.kind === 'draft') {
    return (
      <Link to="/nods/new" search={{ draftId: nod.id, fromCart: undefined, recipientName: undefined, recipientEmail: undefined }} className="block">
        {card}
      </Link>
    )
  }

  if (nod.kind === 'sent') {
    return (
      <Link to="/nods/$nodId" params={{ nodId: nod.slug ?? nod.id }} className="block">
        {card}
      </Link>
    )
  }

  return card
})

/* ─── Empty Nod Illustration ─────────────────────────────────────────────── */

function EmptyNodIllustration() {
  const coral = '#f07468'
  const ink = '#1c1c1c'

  return (
    <svg
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-40 w-40"
      aria-hidden="true"
    >
      {/* Envelope back */}
      <rect
        x="30"
        y="60"
        width="140"
        height="100"
        rx="8"
        fill="white"
        stroke={ink}
        strokeWidth="2"
      />
      {/* Envelope flap */}
      <path
        d="M 30 68 L 100 120 L 170 68"
        stroke={ink}
        strokeWidth="2"
        strokeLinejoin="round"
        fill="none"
      />
      {/* Heart */}
      <path
        d="M 100 105 C 100 95 85 85 80 95 C 75 105 100 120 100 120 C 100 120 125 105 120 95 C 115 85 100 95 100 105 Z"
        fill={coral}
        stroke={ink}
        strokeWidth="1.5"
      />
      {/* Stars */}
      <circle cx="55" cy="45" r="3" fill={coral} />
      <circle cx="150" cy="50" r="2.5" fill={coral} />
      <circle cx="45" cy="55" r="2" fill={coral} opacity="0.5" />
      <circle cx="160" cy="42" r="1.5" fill={coral} opacity="0.5" />
    </svg>
  )
}
