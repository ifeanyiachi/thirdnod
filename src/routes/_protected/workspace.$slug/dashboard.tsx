import { createFileRoute, Link } from '@tanstack/react-router'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'
import { getWorkspaceDashboardStats } from '@/lib/workspace-nods.functions'
import { getPendingSpotlightCount } from '@/lib/workspace-spotlight.functions'
import { Send, Calendar, Shield, Star } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/workspace/page-header'
import { StatCard } from '@/components/workspace/stat-card'
import { EmptyState } from '@/components/workspace/empty-state'
import { UpcomingMilestonesWidget } from '@/components/workspace/upcoming-milestones-widget'
import { ActiveChallengesWidget } from '@/components/workspace/active-challenges-widget'

export const Route = createFileRoute('/_protected/workspace/$slug/dashboard')({
  loader: async ({ params }) => {
    const [members, stats, pendingSpotlights] = await Promise.all([
      getWorkspaceMembers({ data: { slug: params.slug } }),
      getWorkspaceDashboardStats({ data: { slug: params.slug } }),
      getPendingSpotlightCount({ data: { slug: params.slug } }),
    ])
    return { members, stats, pendingSpotlights }
  },
  component: WorkspaceDashboardPage,
})

function WorkspaceDashboardPage() {
  const { members, stats, pendingSpotlights } = Route.useLoaderData()
  const { slug } = Route.useParams()
  const { workspace, member } = Route.useRouteContext()
  const isAdmin = member.role === 'workspace_admin'

  const statCards = [
    { label: 'Nods Sent', value: stats.nodsSent, dotColor: 'blue' as const },
    { label: 'Nods Received', value: stats.nodsReceived, dotColor: 'green' as const },
    { label: 'Total Recognition', value: stats.totalNods, dotColor: 'amber' as const },
    { label: 'Members', value: members.length, dotColor: 'brand' as const },
  ]

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 sm:px-8 py-8">
        <PageHeader
          title="Dashboard"
          subtitle={workspace.description ?? undefined}
          className="mb-8"
        />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {statCards.map((stat) => (
            <StatCard
              key={stat.label}
              value={stat.value}
              label={stat.label}
              dotColor={stat.dotColor}
            />
          ))}
        </div>

        {isAdmin && pendingSpotlights.count > 0 && (
          <Link
            to="/workspace/$slug/spotlights/pending"
            params={{ slug }}
            className="mt-6 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-5 py-3.5 transition-colors hover:bg-amber-100"
          >
            <div className="flex size-9 items-center justify-center rounded-full bg-amber-100">
              <Star className="size-4 text-amber-600" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-foreground">
                {pendingSpotlights.count} spotlight{pendingSpotlights.count > 1 ? 's' : ''} pending approval
              </p>
              <p className="text-xs text-muted-foreground">
                Review and approve manager-submitted spotlights
              </p>
            </div>
          </Link>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <UpcomingMilestonesWidget slug={slug} />
          <ActiveChallengesWidget slug={slug} />
        </div>

        <div className="mt-8">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Recent Nods
            </h2>
            <Link
              to="/workspace/$slug/feed"
              params={{ slug }}
              className="text-xs font-medium text-brand transition-opacity hover:opacity-80"
            >
              View all
            </Link>
          </div>

          {stats.recentNods.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={Send}
                title="No nods yet"
                description="Be the first to recognize a teammate!"
                action={
                  <Link
                    to="/workspace/$slug/nods/new"
                    params={{ slug }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
                  >
                    <Send className="size-3.5" />
                    Send the first nod
                  </Link>
                }
              />
            </div>
          ) : (
            <Card className="mt-3 divide-y divide-border py-0">
              {stats.recentNods.map((nod) => (
                <Link
                  key={nod.id}
                  to="/workspace/$slug/nods/$nodId"
                  params={{ slug, nodId: nod.id }}
                  className="flex items-center justify-between px-5 py-3.5 transition-colors hover:bg-muted/50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {nod.summary}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {nod.senderName && <>by {nod.senderName}</>}
                      {nod.senderName && nod.recipientName && ' → '}
                      {nod.recipientName && <>for {nod.recipientName}</>}
                    </p>
                  </div>
                  {nod.publishedAt && (
                    <span className="ml-4 shrink-0 text-[11px] tabular-nums text-muted-foreground">
                      {new Date(nod.publishedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  )}
                </Link>
              ))}
            </Card>
          )}
        </div>

        <div className="mt-8 flex items-center gap-6 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Shield className="size-3.5" />
            {(member.role ?? 'member').replace('_', ' ')}
          </span>
          {workspace.createdAt && (
            <span className="flex items-center gap-1.5">
              <Calendar className="size-3.5" />
              Created{' '}
              {new Date(workspace.createdAt).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
