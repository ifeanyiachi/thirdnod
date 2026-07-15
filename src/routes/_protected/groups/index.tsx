import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Users, Plus, Search } from 'lucide-react'
import { getMyGroupNods } from '@/lib/group-nods.functions'
import { getCartItemCount } from '@/lib/cart.functions'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { getProfileUrl } from '@/lib/constants'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_protected/groups/')({
  loader: async () => {
    const [groupNods, cartItemCount] = await Promise.all([
      getMyGroupNods(),
      getCartItemCount(),
    ])
    return { groupNods, cartItemCount }
  },
  component: GroupNodsPage,
})

type GroupNodRow = Awaited<ReturnType<typeof getMyGroupNods>>[number]

function GroupNodsPage() {
  const { groupNods, cartItemCount } = Route.useLoaderData()
  const { user, workspaces, walletBalance, wishlistEnabled } = Route.useRouteContext()
  const [search, setSearch] = useState('')

  const profileUrl = getProfileUrl(user)

  const filtered = search.trim()
    ? groupNods.filter((g: GroupNodRow) =>
        (g.title ?? '').toLowerCase().includes(search.toLowerCase()),
      )
    : groupNods

  return (
    <AppShell
      activePage="groups"
      profileUrl={profileUrl}
      userName={user.name}
      userImage={user.image}
      cartItemCount={cartItemCount}
      walletBalance={walletBalance}
      workspaces={workspaces}
      wishlistEnabled={wishlistEnabled}
      pageTitle="Group Nods"
      pageDescription="Collaborate on nods with multiple contributors"
    >
      <div className="px-4 pb-8 pt-5 md:px-8 md:pt-7">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative flex flex-1 items-center sm:flex-initial">
              <Search className="absolute left-3 size-3.5 text-muted-foreground" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search group nods"
                className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50 sm:w-56"
              />
            </div>
            <Badge variant="count" shape="pill" className="tabular-nums">
              {filtered.length}
            </Badge>
          </div>
          <Link to="/groups/new">
            <Button
              variant="brand"
              className="h-9 gap-1.5 whitespace-nowrap rounded-full px-5 text-sm font-medium"
            >
              <Plus className="size-4" />
              <span className="hidden sm:inline">New group nod</span>
              <span className="sm:hidden">New</span>
            </Button>
          </Link>
        </div>

        <div className="mt-6 flex-1">
          {filtered.length === 0 ? (
            <GroupNodsEmptyState hasSearch={search.trim().length > 0} />
          ) : (
            <GroupNodsList nods={filtered} />
          )}
        </div>
      </div>
    </AppShell>
  )
}

/* ─── Empty State ────────────────────────────────────────────────────────── */

function GroupNodsEmptyState({ hasSearch }: { hasSearch: boolean }) {
  return (
    <div className="flex min-h-[480px] flex-col items-center justify-center rounded-2xl bg-muted/50 px-8 py-16 text-center">
      <GroupIllustration />
      <h2 className="mt-6 font-heading text-[22px] font-normal leading-tight tracking-tight text-foreground">
        {hasSearch ? 'No matching group nods' : 'No group nods yet'}
      </h2>
      <p className="mt-2.5 text-sm text-muted-foreground">
        {hasSearch
          ? 'Try a different search term'
          : 'Collaborate with others to create something special'}
      </p>
      {!hasSearch && (
        <Link to="/groups/new" className="mt-8">
          <Button
            variant="brand"
            className="h-11 rounded-full px-8 text-sm font-medium"
          >
            Create your first group nod
          </Button>
        </Link>
      )}
    </div>
  )
}

/* ─── Group Nods List ────────────────────────────────────────────────────── */

function GroupNodsList({ nods }: { nods: GroupNodRow[] }) {
  return (
    <div className="space-y-1.5">
      {nods.map((nod) => (
        <GroupNodCard key={nod.id} nod={nod} />
      ))}
    </div>
  )
}

function GroupNodCard({ nod }: { nod: GroupNodRow }) {
  const formattedDate = nod.createdAt
    ? new Date(nod.createdAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : null

  const content = (
    <div className="group flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3.5 transition-colors hover:bg-muted/40 md:gap-4 md:px-5 md:py-4">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-purple-50 text-purple-600">
        <Users className="size-4" />
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {nod.title || 'Untitled group nod'}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Users className="size-3" />
            {nod.contributorCount ?? 0}
          </span>
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[11px] font-medium',
              nod.role === 'organizer'
                ? 'bg-blue-100 text-blue-700'
                : 'bg-purple-100 text-purple-700',
            )}
          >
            {nod.role === 'organizer' ? 'Organizer' : 'Contributor'}
          </span>
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[11px] font-medium',
              nod.status === 'draft' && 'bg-amber-100 text-amber-700',
              nod.status === 'published' && 'bg-green-100 text-green-700',
              nod.status !== 'draft' &&
                nod.status !== 'published' &&
                'bg-gray-100 text-gray-600',
            )}
          >
            {nod.status === 'draft'
              ? 'Draft'
              : nod.status === 'published'
                ? 'Published'
                : (nod.status ?? 'Open')}
          </span>
          {formattedDate && (
            <span className="hidden text-xs tabular-nums text-muted-foreground sm:inline">
              {formattedDate}
            </span>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <Link to="/groups/$groupId" params={{ groupId: nod.id }} className="block">
      {content}
    </Link>
  )
}

/* ─── Group Illustration ─────────────────────────────────────────────────── */

function GroupIllustration() {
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
      {/* Left person */}
      <circle cx="70" cy="80" r="18" fill="#f5dcc8" stroke={ink} strokeWidth="1.5" />
      <circle cx="65" cy="78" r="1.5" fill={ink} />
      <circle cx="75" cy="78" r="1.5" fill={ink} />
      <path d="M 64 85 Q 70 89 76 85" stroke={ink} strokeWidth="1.2" strokeLinecap="round" fill="none" />
      <path d="M 52 80 Q 54 60 70 60 Q 86 60 88 76" fill={ink} stroke={ink} strokeWidth="1" />

      {/* Right person */}
      <circle cx="130" cy="80" r="18" fill="#f5dcc8" stroke={ink} strokeWidth="1.5" />
      <circle cx="125" cy="78" r="1.5" fill={ink} />
      <circle cx="135" cy="78" r="1.5" fill={ink} />
      <path d="M 124 85 Q 130 89 136 85" stroke={ink} strokeWidth="1.2" strokeLinecap="round" fill="none" />
      <path d="M 112 80 Q 114 60 130 60 Q 146 60 148 76" fill={ink} stroke={ink} strokeWidth="1" />

      {/* Heart between them */}
      <path
        d="M 100 110 C 100 102 88 95 84 103 C 80 111 100 124 100 124 C 100 124 120 111 116 103 C 112 95 100 102 100 110 Z"
        fill={coral}
        stroke={ink}
        strokeWidth="1.5"
      />

      {/* Bodies */}
      <path d="M 52 100 Q 50 140 70 145 Q 90 140 88 100" stroke={ink} strokeWidth="2" fill="white" />
      <path d="M 112 100 Q 110 140 130 145 Q 150 140 148 100" stroke={ink} strokeWidth="2" fill="white" />

      {/* Arms reaching toward heart */}
      <path d="M 88 115 Q 94 112 98 115" stroke={ink} strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M 112 115 Q 106 112 102 115" stroke={ink} strokeWidth="2" strokeLinecap="round" fill="none" />

      {/* Stars */}
      <circle cx="50" cy="50" r="2.5" fill={coral} />
      <circle cx="155" cy="55" r="2" fill={coral} />
      <circle cx="100" cy="45" r="2" fill={coral} opacity="0.5" />
    </svg>
  )
}
