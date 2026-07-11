import { createFileRoute } from '@tanstack/react-router'
import { UsersRound, AlertTriangle } from 'lucide-react'
import { getMyTeam, getTeamStats } from '@/lib/workspace-team.functions'
import { PageHeader } from '@/components/workspace/page-header'
import { StatCard } from '@/components/workspace/stat-card'
import { EmptyState } from '@/components/workspace/empty-state'
import { cn } from '@/lib/utils'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/team',
)({
  loader: async ({ params }) => {
    const [team, stats] = await Promise.all([
      getMyTeam({ data: { slug: params.slug } }),
      getTeamStats({ data: { slug: params.slug } }),
    ])
    return { team, stats }
  },
  component: MyTeamPage,
})

function MyTeamPage() {
  const { team, stats } = Route.useLoaderData()

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 sm:px-8 py-8">
        <PageHeader
          title="My Team"
          subtitle="Overview of your direct reports and team activity"
          className="mb-8"
        />

        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            label="Direct Reports"
            value={stats.totalReports}
            dotColor="blue"
          />
          <StatCard
            label="Nods Sent"
            value={stats.teamNodsSentThisMonth}
            subtitle="this month"
            dotColor="green"
          />
          <StatCard
            label="Nods Received"
            value={stats.teamNodsReceivedThisMonth}
            subtitle="this month"
            dotColor="amber"
          />
          <StatCard
            label="Budget Used"
            value={`${stats.allowanceUsedPercent}%`}
            subtitle="of allowance"
            dotColor="brand"
          />
        </div>

        {stats.recognitionGaps > 0 && (
          <div className="mb-6 flex items-center gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
            <AlertTriangle className="size-4 shrink-0 text-amber-600" />
            <p className="text-sm text-amber-800">
              <span className="font-semibold">{stats.recognitionGaps}</span>{' '}
              {stats.recognitionGaps === 1 ? 'team member hasn\'t' : 'team members haven\'t'}{' '}
              been recognized in the last 14 days.
            </p>
          </div>
        )}

        {team.length === 0 ? (
          <EmptyState
            icon={UsersRound}
            title="No direct reports"
            description="Members assigned to you as their manager will appear here."
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3 text-center">Sent</th>
                  <th className="px-4 py-3 text-center">Received</th>
                  <th className="px-4 py-3 text-center">Last Recognized</th>
                  <th className="px-4 py-3 text-right">Points</th>
                </tr>
              </thead>
              <tbody>
                {team.map((m) => (
                  <TeamRow key={m.id} member={m} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

type TeamMember = Awaited<ReturnType<typeof getMyTeam>>[number]

function TeamRow({ member: m }: { member: TeamMember }) {
  const daysSinceRecognized = m.lastRecognizedAt
    ? Math.floor(
        (Date.now() - new Date(m.lastRecognizedAt).getTime()) /
          (1000 * 60 * 60 * 24),
      )
    : null

  const recencyColor =
    daysSinceRecognized === null
      ? 'text-red-600'
      : daysSinceRecognized <= 7
        ? 'text-emerald-600'
        : daysSinceRecognized <= 14
          ? 'text-amber-600'
          : 'text-red-600'

  const recencyLabel =
    daysSinceRecognized === null
      ? 'Never'
      : daysSinceRecognized === 0
        ? 'Today'
        : daysSinceRecognized === 1
          ? '1 day ago'
          : `${daysSinceRecognized}d ago`

  return (
    <tr className="border-b border-border last:border-0 hover:bg-muted/30">
      <td className="px-4 py-3">
        <div className="flex items-center gap-2.5">
          {m.userImage ? (
            <img
              src={m.userImage}
              alt=""
              loading="lazy"
              decoding="async"
              className="size-8 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
              {(m.userName ?? '?').charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">
              {m.userName ?? 'Unknown'}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {m.userEmail}
              {m.jobTitle && ` · ${m.jobTitle}`}
            </p>
          </div>
        </div>
      </td>
      <td className="px-4 py-3 text-muted-foreground">
        {m.department ?? '—'}
      </td>
      <td className="px-4 py-3 text-center tabular-nums font-medium text-foreground">
        {m.nodsSentThisMonth}
      </td>
      <td className="px-4 py-3 text-center tabular-nums font-medium text-foreground">
        {m.nodsReceivedThisMonth}
      </td>
      <td className={cn('px-4 py-3 text-center text-xs font-medium', recencyColor)}>
        {recencyLabel}
      </td>
      <td className="px-4 py-3 text-right">
        <div className="text-xs tabular-nums">
          <span className="font-medium text-foreground">
            {m.pointsRedeemableBalance}
          </span>
          <span className="text-muted-foreground"> earned</span>
        </div>
        <div className="text-xs tabular-nums">
          <span className="font-medium text-foreground">
            {m.pointsAllowanceRemaining}
          </span>
          <span className="text-muted-foreground"> allowance</span>
        </div>
      </td>
    </tr>
  )
}
