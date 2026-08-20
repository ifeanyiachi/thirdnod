import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { usePermissions } from '@/hooks/use-permissions'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'
import { getWorkspaceDashboardStats } from '@/lib/workspace-nods.functions'
import { getPendingHighlightCount } from '@/lib/workspace-highlight.functions'
import { getEngagementRiskSummary } from '@/lib/workspace-analytics.functions'
import { getSignableCardCount } from '@/lib/workspace-cards.functions'
import { Send, Calendar, Shield, Star, Settings, TrendingDown, PenLine } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/workspace/page-header'
import { StatCard } from '@/components/workspace/stat-card'
import { EmptyState } from '@/components/workspace/empty-state'
import { UpcomingMilestonesWidget } from '@/components/workspace/upcoming-milestones-widget'
import { MilestoneLeaderboardWidget } from '@/components/workspace/milestone-leaderboard-widget'
import { MyTasksWidget } from '@/components/workspace/my-tasks-widget'
import { useSendNod } from '@/components/workspace/send-nod-modal'

export const Route = createFileRoute('/_protected/workspace/$slug/dashboard')({
  loader: async ({ params }) => {
    const [members, stats, pendingHighlights, engagementRisk, signableCards] = await Promise.all([
      getWorkspaceMembers({ data: { slug: params.slug } }),
      getWorkspaceDashboardStats({ data: { slug: params.slug } }),
      getPendingHighlightCount({ data: { slug: params.slug } }),
      getEngagementRiskSummary({ data: { slug: params.slug } }).catch(() => null),
      getSignableCardCount({ data: { slug: params.slug } }).catch(() => ({ count: 0 })),
    ])
    return { members, stats, pendingHighlights, engagementRisk, signableCards }
  },
  component: WorkspaceDashboardPage,
})

function WorkspaceDashboardPage() {
  const { members, stats, pendingHighlights, engagementRisk, signableCards } = Route.useLoaderData()
  const { slug } = Route.useParams()
  const openSendNod = useSendNod()
  const { workspace, member, isOwner } = Route.useRouteContext()
  const { isAdmin, isManager } = usePermissions(member.role, isOwner)
  const [riskDismissed, setRiskDismissed] = useState(false)
  const totalRisk = (engagementRisk?.atRiskCount ?? 0) + (engagementRisk?.decliningCount ?? 0)

  const config = workspace.dashboardConfig ?? {}
  const show = (key: keyof typeof config) => config[key] !== false

  const statCards = [
    { label: 'Nods Sent', value: stats.nodsSent, dotColor: 'blue' as const, visible: show('showNodsSent') },
    { label: 'Nods Received', value: stats.nodsReceived, dotColor: 'green' as const, visible: show('showNodsReceived') },
    { label: 'Total Recognition', value: stats.totalNods, dotColor: 'amber' as const, visible: show('showTotalRecognition') },
    { label: 'Members', value: members.length, dotColor: 'brand' as const, visible: show('showMemberCount') },
  ]

  const visibleStats = statCards.filter((s) => s.visible)
  const showMilestones = show('showUpcomingMilestones')
  const showLeaderboard = show('showMilestoneLeaderboard')
  const showRecentNods = show('showRecentNods')

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 sm:px-8 py-8">
        <PageHeader
          title="Dashboard"
          subtitle={workspace.description ?? undefined}
          className="mb-8"
          action={
            isAdmin ? (
              <Link
                to="/workspace/$slug/admin/features"
                params={{ slug }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
              >
                <Settings className="size-3.5" />
                Customize
              </Link>
            ) : undefined
          }
        />

        {visibleStats.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {visibleStats.map((stat) => (
              <StatCard
                key={stat.label}
                value={stat.value}
                label={stat.label}
                dotColor={stat.dotColor}
              />
            ))}
          </div>
        )}

        {isAdmin && pendingHighlights.count > 0 && (
          <Link
            to="/workspace/$slug/highlights/pending"
            params={{ slug }}
            className="mt-6 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-5 py-3.5 transition-colors hover:bg-amber-100"
          >
            <div className="flex size-9 items-center justify-center rounded-full bg-amber-100">
              <Star className="size-4 text-amber-600" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-foreground">
                {pendingHighlights.count} highlight{pendingHighlights.count > 1 ? 's' : ''} pending approval
              </p>
              <p className="text-xs text-muted-foreground">
                Review and approve manager-submitted highlights
              </p>
            </div>
          </Link>
        )}

        {isManager && totalRisk > 0 && !riskDismissed && (
          <div className="mt-6 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-5 py-3.5">
            <div className="flex size-9 items-center justify-center rounded-full bg-amber-100">
              <TrendingDown className="size-4 text-amber-600" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-foreground">
                {totalRisk} team member{totalRisk > 1 ? 's' : ''} showing declining engagement
              </p>
              <p className="text-xs text-muted-foreground">
                {engagementRisk!.atRiskCount > 0 && (
                  <span>{engagementRisk!.atRiskCount} at risk</span>
                )}
                {engagementRisk!.atRiskCount > 0 && engagementRisk!.decliningCount > 0 && ' · '}
                {engagementRisk!.decliningCount > 0 && (
                  <span>{engagementRisk!.decliningCount} declining</span>
                )}
                {' · '}
                <Link
                  to="/workspace/$slug/insights"
                  params={{ slug }}
                  className="font-medium text-brand hover:text-brand/80"
                >
                  View in Insights
                </Link>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRiskDismissed(true)}
              className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-amber-100 hover:text-foreground"
            >
              Dismiss
            </button>
          </div>
        )}

        {signableCards.count > 0 && (
          <Link
            to="/workspace/$slug/celebrations"
            params={{ slug }}
            className="mt-6 flex items-center gap-3 rounded-xl border border-brand/20 bg-brand/5 px-5 py-3.5 transition-colors hover:bg-brand/10"
          >
            <div className="flex size-9 items-center justify-center rounded-full bg-brand/10">
              <PenLine className="size-4 text-brand" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-foreground">
                {signableCards.count} card{signableCards.count > 1 ? 's' : ''} to sign
              </p>
              <p className="text-xs text-muted-foreground">
                Add your message before the deadline
              </p>
            </div>
          </Link>
        )}

        {(showMilestones || showLeaderboard) && (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {showMilestones && <UpcomingMilestonesWidget slug={slug} />}
            {showLeaderboard && <MilestoneLeaderboardWidget slug={slug} />}
          </div>
        )}

        <div className="mt-6">
          <MyTasksWidget slug={slug} />
        </div>

        {showRecentNods && (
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
                    <button
                      type="button"
                      onClick={() => openSendNod()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
                    >
                      <Send className="size-3.5" />
                      Send the first nod
                    </button>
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
        )}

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
