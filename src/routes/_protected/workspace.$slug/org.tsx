import { createFileRoute, Link, Outlet } from '@tanstack/react-router'
import { Users, Users2, Building2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { usePermissions } from '@/hooks/use-permissions'

export const Route = createFileRoute('/_protected/workspace/$slug/org')({
  component: OrgLayout,
})

const TABS = [
  { label: 'People', to: './people', icon: Users, adminOnly: false },
  { label: 'Teams', to: './teams', icon: Users2, adminOnly: true },
  { label: 'Departments', to: './departments', icon: Building2, adminOnly: true },
] as const

function OrgLayout() {
  const { member, isOwner } = Route.useRouteContext()
  const { isAdmin } = usePermissions(member.role ?? 'member', isOwner)
  const tabs = TABS.filter((t) => !t.adminOnly || isAdmin)

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="shrink-0 border-b border-border bg-card px-6 sm:px-8">
        <div className="mx-auto flex max-w-5xl gap-1">
          {tabs.map((tab) => (
            <Link
              key={tab.label}
              from="/workspace/$slug/org"
              to={tab.to}
              activeProps={{
                className: 'border-brand text-foreground',
              }}
              inactiveProps={{
                className: 'border-transparent text-muted-foreground hover:text-foreground',
              }}
              className={cn(
                'flex items-center gap-2 border-b-2 px-3 py-3.5 text-body font-semibold transition-colors',
              )}
            >
              <tab.icon className="size-4" />
              {tab.label}
            </Link>
          ))}
        </div>
      </div>
      <Outlet />
    </div>
  )
}
