import { Link, useMatches, useNavigate } from '@tanstack/react-router'
import { ChevronDown, Send, Star } from 'lucide-react'

import { Avatar } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useSendNod } from '@/components/workspace/send-nod-modal'
import { usePermissions } from '@/hooks/use-permissions'

const ROUTE_PREFIX = '/_protected/workspace/$slug/'

// Exact sub-path → title (checked before the first-segment fallback below).
const EXACT_TITLES: Record<string, string> = {
  'awards/hall-of-fame': 'Hall of Fame',
  'highlights/new': 'Create Highlight',
  'highlights/pending': 'Pending Highlights',
  'bonuses/pending': 'Pending Bonuses',
}

// First path segment → title (covers index and detail routes in a section).
const SECTION_TITLES: Record<string, string> = {
  dashboard: 'Dashboard',
  feed: 'Recognition Feed',
  members: 'Members',
  team: 'My Team',
  leaderboard: 'Leaderboard',
  awards: 'Awards',
  projects: 'Projects',
  celebrations: 'Celebrations',
  store: 'Company Store',
  fulfillment: 'Fulfillment Queue',
  insights: 'Insights',
  nods: 'Nod',
  highlights: 'Highlights',
  bonus: 'Bonus',
  'my-bonuses': 'My Bonuses',
  bonuses: 'Bonuses',
  admin: 'Settings',
}

function usePageTitle(): string {
  const matches = useMatches()
  const leaf = matches[matches.length - 1]
  const subPath = leaf?.routeId?.startsWith(ROUTE_PREFIX)
    ? leaf.routeId.slice(ROUTE_PREFIX.length)
    : ''
  if (!subPath) return ''
  return EXACT_TITLES[subPath] ?? SECTION_TITLES[subPath.split('/')[0]] ?? ''
}

export function WorkspaceTopBar({
  slug,
  memberRole,
  isOwner,
  userName,
  userImage,
  userEmail,
  points,
}: {
  slug: string
  memberRole: string
  isOwner: boolean
  userName?: string | null
  userImage?: string | null
  userEmail: string
  points: {
    allowanceRemaining: number
    monthlyAllowance: number
    recognitionMode: string | null
  }
}) {
  const openSendNod = useSendNod()
  const navigate = useNavigate()
  const pageTitle = usePageTitle()
  const showAllowance = points.recognitionMode !== 'cash'
  const { can } = usePermissions(memberRole, isOwner)
  const canHighlight = can('highlights.create')

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card/60 px-6">
      <p className="font-heading text-[15px] font-normal text-foreground">
        {pageTitle}
      </p>

      <div className="flex items-center gap-3">
        {showAllowance && (
          <div className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs">
            <span className="text-muted-foreground">Allowance: </span>
            <span className="font-semibold text-foreground">
              {points.allowanceRemaining}
            </span>
            <span className="text-muted-foreground">
              {' '}
              / {points.monthlyAllowance} pts
            </span>
          </div>
        )}

        {canHighlight ? (
          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:shadow-md hover:brightness-110">
              <Send className="size-3" />
              Send Nod
              <ChevronDown className="size-3" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-52">
              <DropdownMenuItem onClick={() => openSendNod()}>
                <Send className="size-4 text-muted-foreground" />
                Send peer nod
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  navigate({
                    to: '/workspace/$slug/highlights/new',
                    params: { slug },
                  })
                }
              >
                <Star className="size-4 text-muted-foreground" />
                Highlight an employee
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <button
            type="button"
            onClick={() => openSendNod()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:shadow-md hover:brightness-110"
          >
            <Send className="size-3" />
            Send Nod
          </button>
        )}

        <div className="h-5 w-px bg-border" />

        <Link
          to="/nods"
          className="group flex items-center gap-2"
        >
          <Avatar
            src={userImage}
            name={userName ?? userEmail}
            size="md"
            className="ring-2 ring-border transition-all group-hover:ring-brand/30"
          />
        </Link>
      </div>
    </header>
  )
}
