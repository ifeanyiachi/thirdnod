import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router'
import {
  Settings,
  Eye,
  Heart,
  Coins,
  CalendarHeart,
  Medal,
  Star,
  Zap,
  LinkIcon,
  Building2,
  Users2,
  Trash2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { effectiveRole, hasMinRole } from '@/lib/permissions'
import type { StoredWorkspaceRole } from '@/lib/permissions'

const ADMIN_NAV = [
  { label: 'General', to: '.', icon: Settings },
  { label: 'Features', to: './features', icon: Eye },
  { label: 'Values', to: './values', icon: Heart },
  { label: 'Points & Economy', to: './economy', icon: Coins },
  { label: 'Milestones', to: './milestones', icon: CalendarHeart },
  { label: 'Badges & Levels', to: './badges', icon: Medal },
  { label: 'Highlights', to: './highlights', icon: Star },
  { label: 'Bonuses', to: './bonuses', icon: Zap },
  { label: 'Departments', to: './departments', icon: Building2 },
  { label: 'Teams', to: './teams', icon: Users2 },
  { label: 'Join & Access', to: './access', icon: LinkIcon },
  { label: 'Danger Zone', to: './danger', icon: Trash2 },
] as const

export const Route = createFileRoute('/_protected/workspace/$slug/admin')({
  beforeLoad: ({ context }) => {
    const role = effectiveRole(context.member.role as StoredWorkspaceRole, context.isOwner)
    if (!hasMinRole(role, 'workspace_admin')) {
      throw redirect({ to: `/workspace/${context.workspace.slug}/dashboard` as '/' })
    }
  },
  component: AdminLayout,
})

function AdminLayout() {
  return (
    <div className="flex flex-1 overflow-hidden">
      <aside className="w-52 shrink-0 overflow-y-auto border-r border-border bg-card/50 px-3 py-6">
        <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60">
          Admin
        </p>
        <nav className="space-y-0.5">
          {ADMIN_NAV.map((item) => {
            const isDanger = item.label === 'Danger Zone'
            return (
              <Link
                key={item.label}
                from="/workspace/$slug/admin"
                to={item.to}
                activeOptions={{ exact: true }}
                activeProps={{
                  className: cn(
                    'bg-sidebar-accent font-medium',
                    isDanger ? 'text-destructive' : 'text-sidebar-primary',
                  ),
                }}
                inactiveProps={{
                  className: cn(
                    'hover:bg-sidebar-accent',
                    isDanger
                      ? 'text-destructive/70 hover:text-destructive'
                      : 'text-muted-foreground hover:text-sidebar-primary',
                  ),
                }}
                className={cn(
                  'flex items-center gap-2.5 rounded-md px-3 py-1.5 text-sm transition-colors',
                  isDanger && 'mt-4',
                )}
              >
                <item.icon className="size-4 shrink-0" />
                {item.label}
              </Link>
            )
          })}
        </nav>
      </aside>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl px-6 py-8 sm:px-8">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
