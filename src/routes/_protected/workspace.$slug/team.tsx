import { useState } from 'react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import {
  UsersRound,
  AlertTriangle,
  Users2,
  ChevronDown,
  ChevronRight,
  Flame,
  TrendingUp,
  TrendingDown,
  Minus,
  Send,
  FileText,
  Lightbulb,
  X,
} from 'lucide-react'
import {
  getMyTeam,
  getTeamStats,
  getTeamEngagement,
  getOneOnOnePrep,
  getOrgTeamStats,
  getOrgTeamMembersDetail,
} from '@/lib/workspace-team.functions'
import { Avatar } from '@/components/ui/avatar'
import { useSendNod } from '@/components/workspace/send-nod-modal'
import { PageHeader } from '@/components/workspace/page-header'
import { StatCard } from '@/components/workspace/stat-card'
import { EmptyState } from '@/components/workspace/empty-state'
import { cn } from '@/lib/utils'
import { effectiveRole, hasMinRole } from '@/lib/permissions'
import type { StoredWorkspaceRole } from '@/lib/permissions'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/team',
)({
  beforeLoad: ({ context }) => {
    const role = effectiveRole(context.member.role as StoredWorkspaceRole, context.isOwner)
    if (!hasMinRole(role, 'manager')) {
      throw redirect({ to: `/workspace/${context.workspace.slug}/dashboard` as '/' })
    }
  },
  loader: async ({ params, context }) => {
    const slug = params.slug
    const ledTeams = (context.member.teams ?? []).filter(
      (t: { role: string | null }) => t.role === 'lead',
    )

    const [team, stats, engagement, ...orgTeamData] = await Promise.all([
      getMyTeam({ data: { slug } }),
      getTeamStats({ data: { slug } }),
      getTeamEngagement({ data: { slug } }),
      ...ledTeams.flatMap((t: { teamId: string }) => [
        getOrgTeamStats({ data: { slug, teamId: t.teamId } }),
        getOrgTeamMembersDetail({ data: { slug, teamId: t.teamId } }),
      ]),
    ])

    const orgTeams: Array<{
      teamId: string
      stats: Awaited<ReturnType<typeof getOrgTeamStats>>
      detail: Awaited<ReturnType<typeof getOrgTeamMembersDetail>>
    }> = []
    for (let i = 0; i < ledTeams.length; i++) {
      orgTeams.push({
        teamId: ledTeams[i].teamId,
        stats: orgTeamData[i * 2] as Awaited<ReturnType<typeof getOrgTeamStats>>,
        detail: orgTeamData[i * 2 + 1] as Awaited<ReturnType<typeof getOrgTeamMembersDetail>>,
      })
    }

    return { team, stats, engagement, orgTeams }
  },
  component: MyTeamPage,
})

// ── Types ─────────────────────────────────────────────────────────────

type TeamMember = Awaited<ReturnType<typeof getMyTeam>>[number]
type EngagementData = Awaited<ReturnType<typeof getTeamEngagement>>[number]
type PrepData = Awaited<ReturnType<typeof getOneOnOnePrep>>
type OrgTeamStatsData = Awaited<ReturnType<typeof getOrgTeamStats>>
type OrgTeamDetailData = Awaited<ReturnType<typeof getOrgTeamMembersDetail>>
type OrgTeamMember = OrgTeamDetailData['members'][number]

// ── Coaching Nudge Logic ──────────────────────────────────────────────

function getCoachingNudge(
  team: TeamMember[],
  engagement: EngagementData[],
): { type: 'overdue' | 'dropped' | 'streak'; message: string } | null {
  const engMap = new Map(engagement.map((e) => [e.userId, e]))

  // Priority 1: most overdue recognition
  let mostOverdue: { name: string; days: number } | null = null
  for (const m of team) {
    const eng = engMap.get(m.userId)
    const days = eng?.daysSinceRecognized
    if (days !== null && days !== undefined && days > 7) {
      if (!mostOverdue || days > mostOverdue.days) {
        mostOverdue = { name: m.userName ?? 'a team member', days }
      }
    } else if (eng?.daysSinceRecognized === null) {
      if (!mostOverdue || 999 > mostOverdue.days) {
        mostOverdue = { name: m.userName ?? 'a team member', days: 999 }
      }
    }
  }

  // Priority 2: engagement dropped
  const droppedCount = engagement.filter((e) => e.trend === 'down').length
  if (droppedCount > 0 && !mostOverdue) {
    return {
      type: 'dropped',
      message: `${droppedCount} team ${droppedCount === 1 ? "member's" : "members'"} engagement dropped this month.`,
    }
  }

  // Priority 3: streak celebration
  const streaker = engagement.find((e) => e.streak >= 4)
  if (streaker && !mostOverdue && droppedCount === 0) {
    const name = team.find((m) => m.userId === streaker.userId)?.userName ?? 'A team member'
    return {
      type: 'streak',
      message: `${name} earned a ${streaker.streak}-week streak! Consider a highlight.`,
    }
  }

  if (mostOverdue) {
    return {
      type: 'overdue',
      message: mostOverdue.days >= 999
        ? `You haven't recognized ${mostOverdue.name} yet.`
        : `You haven't recognized ${mostOverdue.name} in ${mostOverdue.days} days.`,
    }
  }

  return null
}

// ── Main Page ─────────────────────────────────────────────────────────

function MyTeamPage() {
  const { team, stats, engagement, orgTeams } = Route.useLoaderData()
  const [nudgeDismissed, setNudgeDismissed] = useState(false)

  const nudge = getCoachingNudge(team, engagement)
  const engMap = new Map(engagement.map((e) => [e.userId, e]))

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 sm:px-8 py-8">
        <PageHeader
          title="My Team"
          subtitle="Overview of your direct reports and team activity"
          className="mb-8"
        />

        {nudge && !nudgeDismissed && (
          <div className={cn(
            'mb-6 flex items-center gap-2.5 rounded-lg px-4 py-3',
            nudge.type === 'overdue' && 'border border-warning/30 bg-warning-soft',
            nudge.type === 'dropped' && 'border border-destructive/30 bg-destructive-soft',
            nudge.type === 'streak' && 'border border-success/30 bg-success-soft',
          )}>
            <Lightbulb className={cn(
              'size-4 shrink-0',
              nudge.type === 'overdue' && 'text-warning-strong',
              nudge.type === 'dropped' && 'text-destructive-strong',
              nudge.type === 'streak' && 'text-success-strong',
            )} />
            <p className={cn(
              'flex-1 text-body',
              nudge.type === 'overdue' && 'text-warning-strong',
              nudge.type === 'dropped' && 'text-destructive-strong',
              nudge.type === 'streak' && 'text-success-strong',
            )}>
              {nudge.message}
            </p>
            <button type="button" onClick={() => setNudgeDismissed(true)} className="p-0.5 hover:opacity-70">
              <X className="size-3.5 text-muted-foreground" />
            </button>
          </div>
        )}

        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Direct Reports" value={stats.totalReports} dotColor="blue" />
          <StatCard label="Nods Sent" value={stats.teamNodsSentThisMonth} subtitle="this month" dotColor="green" />
          <StatCard label="Nods Received" value={stats.teamNodsReceivedThisMonth} subtitle="this month" dotColor="amber" />
          <StatCard label="Budget Used" value={`${stats.allowanceUsedPercent}%`} subtitle="of allowance" dotColor="brand" />
        </div>

        {stats.recognitionGaps > 0 && (
          <div className="mb-6 flex items-center gap-2.5 rounded-lg border border-warning/30 bg-warning-soft px-4 py-3">
            <AlertTriangle className="size-4 shrink-0 text-warning-strong" />
            <p className="text-body text-warning-strong">
              <span className="font-semibold">{stats.recognitionGaps}</span>{' '}
              {stats.recognitionGaps === 1 ? "team member hasn't" : "team members haven't"}{' '}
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
            <div className="overflow-x-auto">
              <table className="w-full text-left text-body">
                <thead>
                  <tr className="border-b border-border bg-muted/50 text-caption font-medium text-muted-foreground">
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3 text-center">Engagement</th>
                    <th className="px-4 py-3 text-center">Streak</th>
                    <th className="px-4 py-3 text-center">Sent</th>
                    <th className="px-4 py-3 text-center">Received</th>
                    <th className="px-4 py-3 text-center">Last Recognized</th>
                    <th className="px-4 py-3 text-right">Lifetime Pts</th>
                    <th className="px-4 py-3 text-center">1:1</th>
                  </tr>
                </thead>
                <tbody>
                  {team.map((m) => (
                    <TeamRow key={m.id} member={m} engagement={engMap.get(m.userId)} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {orgTeams.length > 0 && (
          <div className="mt-10">
            <h2 className="mb-4 text-title-sm font-semibold text-foreground">My Teams</h2>
            <div className="space-y-4">
              {orgTeams.map((ot) => (
                <OrgTeamCard key={ot.teamId} stats={ot.stats} detail={ot.detail} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Direct Reports Row ──────────────────────────────────────────────────

function TeamRow({ member: m, engagement: eng }: { member: TeamMember; engagement?: EngagementData }) {
  const [showPrep, setShowPrep] = useState(false)
  const { slug } = Route.useParams()

  const daysSinceRecognized = m.lastRecognizedAt
    ? Math.floor((Date.now() - new Date(m.lastRecognizedAt).getTime()) / (1000 * 60 * 60 * 24))
    : null

  const recencyColor =
    daysSinceRecognized === null ? 'text-destructive-strong'
      : daysSinceRecognized <= 7 ? 'text-success-strong'
        : daysSinceRecognized <= 14 ? 'text-warning-strong' : 'text-destructive-strong'

  const recencyLabel =
    daysSinceRecognized === null ? 'Never'
      : daysSinceRecognized === 0 ? 'Today'
        : daysSinceRecognized === 1 ? '1 day ago' : `${daysSinceRecognized}d ago`

  const scoreColor =
    !eng ? 'text-muted-foreground'
      : eng.engagementScore >= 70 ? 'text-success-strong'
        : eng.engagementScore >= 40 ? 'text-warning-strong' : 'text-destructive-strong'

  const TrendIcon = eng?.trend === 'up' ? TrendingUp : eng?.trend === 'down' ? TrendingDown : Minus

  return (
    <>
      <tr className="border-b border-border last:border-0 hover:bg-muted/30">
        <td className="px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Avatar src={m.userImage} name={m.userName} size="md" />
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">{m.userName ?? 'Unknown'}</p>
              <p className="truncate text-caption text-muted-foreground">
                {m.department ?? m.userEmail}
                {m.jobTitle && ` · ${m.jobTitle}`}
              </p>
            </div>
          </div>
        </td>
        <td className="px-4 py-3 text-center">
          <div className="flex items-center justify-center gap-1">
            <span className={cn('tabular-nums font-semibold', scoreColor)}>
              {eng?.engagementScore ?? '—'}
            </span>
            {eng && (
              <TrendIcon className={cn(
                'size-3.5',
                eng.trend === 'up' && 'text-success-strong',
                eng.trend === 'down' && 'text-destructive-strong',
                eng.trend === 'flat' && 'text-muted-foreground',
              )} />
            )}
          </div>
        </td>
        <td className="px-4 py-3 text-center">
          {eng && eng.streak > 0 ? (
            <div className="flex items-center justify-center gap-1">
              <Flame className={cn('size-3.5', eng.streak >= 4 ? 'text-orange-500' : 'text-warning')} />
              <span className="tabular-nums font-medium text-foreground">{eng.streak}</span>
            </div>
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </td>
        <td className="px-4 py-3 text-center tabular-nums font-medium text-foreground">
          {m.nodsSentThisMonth}
        </td>
        <td className="px-4 py-3 text-center tabular-nums font-medium text-foreground">
          {m.nodsReceivedThisMonth}
        </td>
        <td className={cn('px-4 py-3 text-center text-caption font-medium', recencyColor)}>
          {recencyLabel}
        </td>
        <td className="px-4 py-3 text-right tabular-nums font-medium text-foreground">
          {eng?.pointsEarnedLifetime ?? m.pointsRedeemableBalance}
        </td>
        <td className="px-4 py-3 text-center">
          <button
            type="button"
            onClick={() => setShowPrep(!showPrep)}
            className={cn(
              'rounded-md p-1.5 transition-colors',
              showPrep ? 'bg-brand/10 text-brand-strong' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
            title="1:1 Prep"
          >
            <FileText className="size-4" />
          </button>
        </td>
      </tr>
      {showPrep && (
        <tr>
          <td colSpan={8} className="border-b border-border bg-muted/20 p-0">
            <OneOnOnePrepCard userId={m.userId} userName={m.userName ?? 'Unknown'} slug={slug} engagement={eng} />
          </td>
        </tr>
      )}
    </>
  )
}

// ── 1:1 Prep Card ─────────────────────────────────────────────────────

function OneOnOnePrepCard({
  userId,
  userName,
  slug,
  engagement: eng,
}: {
  userId: string
  userName: string
  slug: string
  engagement?: EngagementData
}) {
  const openSendNod = useSendNod()
  const [prepData, setPrepData] = useState<PrepData | null>(null)
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)

  if (!loaded && !loading) {
    setLoading(true)
    getOneOnOnePrep({ data: { slug, userId } })
      .then((data) => {
        setPrepData(data)
        setLoaded(true)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }

  const coachingPrompts: string[] = []
  if (eng) {
    if (eng.daysSinceRecognized === null) {
      coachingPrompts.push(`${userName} has never been recognized.`)
    } else if (eng.daysSinceRecognized > 7) {
      coachingPrompts.push(`${userName} hasn't been recognized in ${eng.daysSinceRecognized} days.`)
    }
    if (eng.topValuesGiven.length > 0 && eng.topValuesReceived.length > 0) {
      const topGiven = eng.topValuesGiven[0].name
      const receivedNames = eng.topValuesReceived.map((v) => v.name)
      if (!receivedNames.includes(topGiven)) {
        coachingPrompts.push(`${userName}'s top value is "${topGiven}" but they rarely receive it.`)
      }
    }
    if (eng.streak >= 4) {
      coachingPrompts.push(`${userName} has a ${eng.streak}-week streak — consider a highlight!`)
    }
  }

  return (
    <div className="px-6 py-4 space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-body font-semibold text-foreground">1:1 Prep — {userName}</h4>
        <button
          type="button"
          onClick={() => openSendNod({ recipientUserId: userId })}
          className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-caption font-medium text-white transition-colors hover:bg-brand/90"
        >
          <Send className="size-3" />
          Send Nod to {userName}
        </button>
      </div>

      {coachingPrompts.length > 0 && (
        <div className="space-y-1.5">
          {coachingPrompts.map((prompt, i) => (
            <div key={i} className="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2 text-caption text-warning-strong">
              <Lightbulb className="size-3.5 shrink-0 mt-0.5 text-warning-strong" />
              {prompt}
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {eng && eng.topValuesGiven.length > 0 && (
          <div>
            <p className="mb-1.5 text-caption font-medium text-muted-foreground">Top Values Given</p>
            <div className="flex flex-wrap gap-1.5">
              {eng.topValuesGiven.map((v) => (
                <span key={v.name} className="rounded-full bg-success-soft px-2.5 py-1 text-caption font-medium text-success-strong">
                  {v.emoji && `${v.emoji} `}{v.name} ({v.count})
                </span>
              ))}
            </div>
          </div>
        )}
        {eng && eng.topValuesReceived.length > 0 && (
          <div>
            <p className="mb-1.5 text-caption font-medium text-muted-foreground">Top Values Received</p>
            <div className="flex flex-wrap gap-1.5">
              {eng.topValuesReceived.map((v) => (
                <span key={v.name} className="rounded-full bg-info-soft px-2.5 py-1 text-caption font-medium text-info-strong">
                  {v.emoji && `${v.emoji} `}{v.name} ({v.count})
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {loading && <p className="text-caption text-muted-foreground">Loading recent activity...</p>}

      {prepData && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-caption font-medium text-muted-foreground">Recent Nods Sent</p>
            {prepData.recentSent.length === 0 ? (
              <p className="text-caption text-muted-foreground italic">No recent nods sent.</p>
            ) : (
              <div className="space-y-2">
                {prepData.recentSent.map((n) => (
                  <div key={n.id} className="rounded-md border border-border bg-background px-3 py-2">
                    <p className="text-caption text-muted-foreground">
                      To {n.recipientName} · {n.publishedAt ? new Date(n.publishedAt).toLocaleDateString() : ''}
                    </p>
                    <p className="mt-0.5 text-caption text-foreground line-clamp-2">{n.messageBody}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <p className="mb-2 text-caption font-medium text-muted-foreground">Recent Nods Received</p>
            {prepData.recentReceived.length === 0 ? (
              <p className="text-caption text-muted-foreground italic">No recent nods received.</p>
            ) : (
              <div className="space-y-2">
                {prepData.recentReceived.map((n) => (
                  <div key={n.id} className="rounded-md border border-border bg-background px-3 py-2">
                    <p className="text-caption text-muted-foreground">
                      From {n.senderName} · {n.publishedAt ? new Date(n.publishedAt).toLocaleDateString() : ''}
                    </p>
                    <p className="mt-0.5 text-caption text-foreground line-clamp-2">{n.messageBody}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Org Team Card ──────────────────────────────────────────────────────

function OrgTeamCard({
  stats,
  detail,
}: {
  stats: OrgTeamStatsData
  detail: OrgTeamDetailData
}) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between px-5 py-4 text-left hover:bg-muted/30 transition-colors"
      >
        <div className="flex items-center gap-3">
          <Users2 className="size-5 text-muted-foreground" />
          <div>
            <p className="font-semibold text-foreground">{stats.teamName}</p>
            <p className="text-caption text-muted-foreground">
              {stats.totalMembers} {stats.totalMembers === 1 ? 'member' : 'members'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <div className="hidden sm:flex items-center gap-6 text-body">
            <div className="text-center">
              <p className="tabular-nums font-medium text-foreground">{stats.nodsSentThisMonth}</p>
              <p className="text-micro text-muted-foreground">Sent</p>
            </div>
            <div className="text-center">
              <p className="tabular-nums font-medium text-foreground">{stats.nodsReceivedThisMonth}</p>
              <p className="text-micro text-muted-foreground">Received</p>
            </div>
            {stats.recognitionGaps > 0 && (
              <div className="text-center">
                <p className="tabular-nums font-medium text-warning-strong">{stats.recognitionGaps}</p>
                <p className="text-micro text-muted-foreground">Gaps</p>
              </div>
            )}
          </div>
          {expanded ? (
            <ChevronDown className="size-4 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-4 text-muted-foreground" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-border">
          <div className="grid grid-cols-3 gap-4 px-5 py-4 sm:hidden">
            <StatCard label="Sent" value={stats.nodsSentThisMonth} dotColor="green" />
            <StatCard label="Received" value={stats.nodsReceivedThisMonth} dotColor="amber" />
            <StatCard label="Gaps" value={stats.recognitionGaps} dotColor="red" />
          </div>
          {detail.members.length === 0 ? (
            <p className="px-5 py-4 text-body text-muted-foreground">No members in this team.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-body">
                <thead>
                  <tr className="border-b border-border bg-muted/30 text-caption font-medium text-muted-foreground">
                    <th className="px-5 py-2.5">Member</th>
                    <th className="px-5 py-2.5">Department</th>
                    <th className="px-5 py-2.5 text-center">Last Recognized</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.members.map((m) => (
                    <OrgTeamMemberRow key={m.memberId} member={m} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function OrgTeamMemberRow({ member: m }: { member: OrgTeamMember }) {
  const daysSinceRecognized = m.lastRecognizedAt
    ? Math.floor((Date.now() - new Date(m.lastRecognizedAt).getTime()) / (1000 * 60 * 60 * 24))
    : null

  const recencyColor =
    daysSinceRecognized === null ? 'text-destructive-strong'
      : daysSinceRecognized <= 7 ? 'text-success-strong'
        : daysSinceRecognized <= 14 ? 'text-warning-strong' : 'text-destructive-strong'

  const recencyLabel =
    daysSinceRecognized === null ? 'Never'
      : daysSinceRecognized === 0 ? 'Today'
        : daysSinceRecognized === 1 ? '1 day ago' : `${daysSinceRecognized}d ago`

  return (
    <tr className="border-b border-border last:border-0 hover:bg-muted/20">
      <td className="px-5 py-2.5">
        <div className="flex items-center gap-2.5">
          <Avatar src={m.userImage} name={m.userName} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-body font-medium text-foreground">{m.userName ?? 'Unknown'}</p>
            <p className="truncate text-caption text-muted-foreground">
              {m.userEmail}
              {m.jobTitle && ` · ${m.jobTitle}`}
            </p>
          </div>
          {m.role === 'lead' && (
            <span className="shrink-0 rounded-full bg-brand/10 px-1.5 py-0.5 text-micro font-medium text-brand-strong">
              Lead
            </span>
          )}
        </div>
      </td>
      <td className="px-5 py-2.5 text-body text-muted-foreground">
        {m.department ?? '—'}
      </td>
      <td className={cn('px-5 py-2.5 text-center text-caption font-medium', recencyColor)}>
        {recencyLabel}
      </td>
    </tr>
  )
}
