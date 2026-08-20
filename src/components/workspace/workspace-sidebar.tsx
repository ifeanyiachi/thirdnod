import { Link } from '@tanstack/react-router'
import { usePermissions } from '@/hooks/use-permissions'
import {
  LayoutDashboard,
  Heart,
  Star,
  Zap,
  Trophy,
  Award,
  CalendarHeart,
  Users,
  UsersRound,
  Users2,
  BarChart3,
  ShoppingBag,
  ClipboardList,
  FolderKanban,
  Settings as SettingsIcon,
  CircleDot,
  ArrowLeft,
} from 'lucide-react'

type NavItem = {
  label: string
  to: string
  icon: typeof LayoutDashboard
  adminOnly?: boolean
  managerOnly?: boolean
  key?: 'wall' | 'leaderboard' | 'store' | 'fulfillment'
}

type NavGroup = {
  label: string
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Main',
    items: [
      { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
      { label: 'Feed', to: '/feed', icon: Heart, key: 'wall' },
      { label: 'Highlight', to: '/highlights/new', icon: Star, managerOnly: true },
      { label: 'Bonus', to: '/bonus', icon: Zap, managerOnly: true },
    ],
  },
  {
    label: 'Team',
    items: [
      { label: 'Members', to: '/members', icon: Users },
      { label: 'My Team', to: '/team', icon: UsersRound, managerOnly: true },
      { label: 'Leaderboard', to: '/leaderboard', icon: Trophy, key: 'leaderboard' },
      { label: 'Awards', to: '/awards', icon: Award },
      { label: 'Projects', to: '/projects', icon: FolderKanban },
      { label: 'Celebrations', to: '/celebrations', icon: CalendarHeart },
    ],
  },
  {
    label: 'Rewards',
    items: [
      { label: 'Store', to: '/store', icon: ShoppingBag, key: 'store' },
      { label: 'Fulfillment', to: '/fulfillment', icon: ClipboardList, adminOnly: true, key: 'fulfillment' },
    ],
  },
  {
    label: 'Manage',
    items: [
      { label: 'Insights', to: '/insights', icon: BarChart3, adminOnly: true },
      { label: 'My Bonuses', to: '/my-bonuses', icon: Zap, managerOnly: true },
      { label: 'Pending Highlights', to: '/highlights/pending', icon: CircleDot, adminOnly: true },
      { label: 'Pending Bonuses', to: '/bonuses/pending', icon: Zap, adminOnly: true },
      { label: 'Admin', to: '/admin', icon: SettingsIcon, adminOnly: true },
    ],
  },
]

type MemberTeam = {
  teamId: string
  teamName: string
  role: string | null
}

export function WorkspaceSidebar({
  workspace,
  memberRole,
  isOwner,
  memberTeams,
}: {
  workspace: {
    name: string
    slug: string
    logoUrl: string | null
    brandColor: string | null
    allowPublicWall: boolean | null
    showLeaderboard: boolean | null
    recognitionMode: string | null
  }
  memberRole: string
  isOwner: boolean
  memberTeams?: MemberTeam[]
}) {
  const basePath = `/workspace/${workspace.slug}`
  const { isAdmin, isManager } = usePermissions(memberRole, isOwner)
  const initial = workspace.name.charAt(0).toUpperCase()

  function isItemVisible(item: NavItem) {
    if (item.managerOnly && !isManager) return false
    if (item.adminOnly && !isAdmin) return false
    if (item.key === 'wall' && workspace.allowPublicWall === false) return false
    if (item.key === 'leaderboard' && workspace.showLeaderboard === false) return false
    if (item.key === 'store' && workspace.recognitionMode === 'cash') return false
    if (item.key === 'fulfillment' && workspace.recognitionMode === 'cash') return false
    return true
  }

  return (
    <aside className="flex w-56 shrink-0 flex-col bg-sidebar">
      <div className="flex h-14 shrink-0 items-center gap-2.5 px-5">
        {workspace.logoUrl ? (
          <img
            src={workspace.logoUrl}
            alt=""
            className="size-7 shrink-0 rounded-md object-cover"
          />
        ) : (
          <span
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-bold text-white"
            style={{ background: workspace.brandColor ?? 'var(--brand)' }}
          >
            {initial}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-[15px] font-bold tracking-tight text-sidebar-primary">
            {workspace.name}
          </p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-2">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(isItemVisible)
          if (visibleItems.length === 0) return null
          return (
            <div key={group.label} className="mb-4">
              <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/60">
                {group.label}
              </p>
              {visibleItems.map((item) => (
                <Link
                  key={item.label}
                  to={`${basePath}${item.to}`}
                  activeProps={{
                    className: 'bg-sidebar-accent font-medium text-sidebar-primary',
                  }}
                  inactiveProps={{
                    className:
                      'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-primary',
                  }}
                  className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors"
                >
                  <item.icon className="size-4 shrink-0" />
                  {item.label}
                </Link>
              ))}
            </div>
          )
        })}

        {memberTeams && memberTeams.length > 0 && (
          <div className="mb-4">
            <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/60">
              My Teams
            </p>
            {memberTeams.map((team) => {
              const teamLink = `${basePath}/members` as '/'
              return (
                <Link
                  key={team.teamId}
                  to={teamLink}
                  className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-primary"
                >
                  <Users2 className="size-4 shrink-0" />
                  <span className="truncate">{team.teamName}</span>
                  {team.role === 'lead' && (
                    <span className="ml-auto rounded-full bg-brand/10 px-1.5 py-0.5 text-[9px] font-medium text-brand">
                      Lead
                    </span>
                  )}
                </Link>
              )
            })}
          </div>
        )}
      </nav>

      <div className="shrink-0 border-t border-sidebar-border px-4 py-3">
        <Link
          to="/nods"
          className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-primary"
        >
          <ArrowLeft className="size-3.5" />
          Back to personal
        </Link>
      </div>
    </aside>
  )
}
