import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  ArrowLeft,
  Target,
  Users,
  Trophy,
  Calendar,
  Clock,
  CheckCircle2,
  Loader2,
  Flame,
  UsersRound,
  TrendingUp,
  LogIn,
  LogOut,
} from 'lucide-react'
import {
  getChallenge,
  joinChallenge,
  withdrawFromChallenge,
  getTeamProgress,
} from '@/lib/workspace-challenges.functions'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/workspace/page-header'
import { EmptyState } from '@/components/workspace/empty-state'
import { cn } from '@/lib/utils'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/challenges/$challengeId',
)({
  loader: async ({ params }) => {
    const [detail, teamLeaderboard] = await Promise.all([
      getChallenge({ data: { slug: params.slug, challengeId: params.challengeId } }),
      getTeamProgress({ data: { slug: params.slug, challengeId: params.challengeId } }).catch(() => []),
    ])
    return { detail, teamLeaderboard }
  },
  component: ChallengeDetailPage,
})

type ChallengeDetail = Awaited<ReturnType<typeof getChallenge>>

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'bg-gray-100 text-gray-600' },
  active: { label: 'Active', className: 'bg-emerald-100 text-emerald-700' },
  completed: { label: 'Completed', className: 'bg-blue-100 text-blue-700' },
  archived: { label: 'Archived', className: 'bg-gray-100 text-gray-500' },
}

const TYPE_INFO: Record<string, { label: string; icon: typeof Target }> = {
  individual: { label: 'Individual', icon: Target },
  team: { label: 'Team', icon: UsersRound },
  habit: { label: 'Habit', icon: Flame },
}

const TRACKING_LABELS: Record<string, string> = {
  self_report: 'Self-report',
  admin_verify: 'Admin verified',
  automatic: 'Automatic',
}

function ChallengeDetailPage() {
  const { detail, teamLeaderboard } = Route.useLoaderData()
  const { member } = Route.useRouteContext()
  const { slug } = Route.useParams()
  const router = useRouter()

  const [activeTab, setActiveTab] = useState<'participants' | 'teams' | 'activity'>('participants')
  const [acting, setActing] = useState(false)

  const isAdmin = member.role === 'workspace_admin'
  const isParticipating = !!detail.myParticipation
  const isActive = detail.status === 'active'
  const canJoin = isActive && !isParticipating
  const canWithdraw = isParticipating && detail.myParticipation?.status === 'active'

  const statusStyle = STATUS_STYLES[detail.status ?? 'draft']
  const typeInfo = TYPE_INFO[detail.challengeType ?? 'individual']

  const now = new Date()
  const endDate = detail.endDate ? new Date(detail.endDate) : null
  const startDate = new Date(detail.startDate)
  const daysLeft = endDate ? Math.max(0, Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))) : null

  async function handleJoin() {
    setActing(true)
    try {
      await joinChallenge({ data: { slug, challengeId: detail.id } })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to join')
    } finally {
      setActing(false)
    }
  }

  async function handleWithdraw() {
    if (!confirm('Are you sure you want to withdraw from this challenge?')) return
    setActing(true)
    try {
      await withdrawFromChallenge({ data: { slug, challengeId: detail.id } })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to withdraw')
    } finally {
      setActing(false)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 sm:px-8 py-8">
        <Link
          to="/workspace/$slug/challenges"
          params={{ slug }}
          className="mb-6 inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Back to Challenges
        </Link>

        {/* Hero */}
        <div className="mb-8 rounded-xl border border-border bg-card p-6">
          <div className="flex items-start gap-4">
            {detail.imageUrl ? (
              <img
                src={detail.imageUrl}
                alt=""
                className="size-16 shrink-0 rounded-xl object-cover"
              />
            ) : (
              <span className="flex size-16 items-center justify-center rounded-xl bg-muted">
                <Target className="size-8 text-muted-foreground" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h1 className="text-xl font-semibold text-foreground">{detail.name}</h1>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                        statusStyle?.className,
                      )}
                    >
                      {statusStyle?.label}
                    </span>
                    {typeInfo && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <typeInfo.icon className="size-3" />
                        {typeInfo.label}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {canJoin && (
                    <Button variant="brand" size="sm" onClick={handleJoin} disabled={acting}>
                      {acting ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
                      Join Challenge
                    </Button>
                  )}
                  {canWithdraw && (
                    <Button variant="outline" size="sm" onClick={handleWithdraw} disabled={acting}>
                      {acting ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
                      Withdraw
                    </Button>
                  )}
                </div>
              </div>
              {detail.description && (
                <p className="mt-3 text-sm text-muted-foreground">{detail.description}</p>
              )}
            </div>
          </div>
        </div>

        {/* Stats Row */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatBox
            icon={Users}
            label="Participants"
            value={String(detail.totalParticipants)}
          />
          <StatBox
            icon={CheckCircle2}
            label="Completed"
            value={String(detail.completedParticipants)}
          />
          <StatBox
            icon={Calendar}
            label="Dates"
            value={
              detail.isOngoing
                ? 'Ongoing'
                : endDate
                  ? `${formatDate(startDate)} – ${formatDate(endDate)}`
                  : formatDate(startDate)
            }
          />
          <StatBox
            icon={Clock}
            label="Time Left"
            value={
              detail.status === 'completed'
                ? 'Ended'
                : detail.isOngoing
                  ? 'No limit'
                  : daysLeft !== null
                    ? daysLeft === 0
                      ? 'Ends today'
                      : `${daysLeft} day${daysLeft !== 1 ? 's' : ''}`
                    : '—'
            }
          />
        </div>

        {/* My Progress */}
        {isParticipating && detail.myParticipation && (
          <MyProgressPanel
            participation={detail.myParticipation}
            goalTarget={detail.goalTarget}
            goalMetric={detail.goalMetric}
            slug={slug}
            challengeId={detail.id}
          />
        )}

        {/* Rules */}
        <div className="mb-6 rounded-xl border border-border bg-card p-5">
          <h2 className="mb-3 text-sm font-semibold text-foreground">Rules & Rewards</h2>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            {detail.goalDescription && (
              <div>
                <span className="text-xs font-medium text-muted-foreground">Goal</span>
                <p className="text-foreground">{detail.goalDescription}</p>
              </div>
            )}
            <div>
              <span className="text-xs font-medium text-muted-foreground">Target</span>
              <p className="text-foreground">{detail.goalTarget} {detail.goalMetric ?? 'units'}</p>
            </div>
            <div>
              <span className="text-xs font-medium text-muted-foreground">Tracking</span>
              <p className="text-foreground">
                {TRACKING_LABELS[detail.trackingMode ?? 'self_report']}
                {detail.approvalRequired ? ' (approval required)' : ''}
              </p>
            </div>
            <div>
              <span className="text-xs font-medium text-muted-foreground">Completion Reward</span>
              <p className="text-foreground">{detail.pointsReward} pts</p>
            </div>
            {(detail.participationPoints ?? 0) > 0 && (
              <div>
                <span className="text-xs font-medium text-muted-foreground">Participation Reward</span>
                <p className="text-foreground">{detail.participationPoints} pts</p>
              </div>
            )}
            {detail.challengeType === 'team' && (detail.teamWinnerBonusPoints ?? 0) > 0 && (
              <div>
                <span className="text-xs font-medium text-muted-foreground">Team Winner Bonus</span>
                <p className="text-foreground">{detail.teamWinnerBonusPoints} pts</p>
              </div>
            )}
            {detail.maxParticipants && (
              <div>
                <span className="text-xs font-medium text-muted-foreground">Max Participants</span>
                <p className="text-foreground">{detail.maxParticipants}</p>
              </div>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="mb-4 flex gap-1 rounded-lg border border-border bg-background p-0.5">
          {(['participants', ...(detail.challengeType === 'team' ? ['teams'] : [])] as const).map(
            (tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab as typeof activeTab)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  activeTab === tab
                    ? 'bg-foreground text-background'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {tab === 'participants' ? 'Participants' : 'Teams'}
              </button>
            ),
          )}
        </div>

        {/* Tab Content */}
        {activeTab === 'participants' && (
          <ParticipantsTab participants={detail.participants} goalTarget={detail.goalTarget} goalMetric={detail.goalMetric} />
        )}
        {activeTab === 'teams' && (
          <TeamsTab teams={teamLeaderboard} goalMetric={detail.goalMetric} />
        )}
      </div>
    </div>
  )
}

function StatBox({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Users
  label: string
  value: string
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <Icon className="size-4 text-muted-foreground" />
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
      <p className="mt-1 text-sm font-semibold text-foreground">{value}</p>
    </div>
  )
}

function MyProgressPanel({
  participation,
  goalTarget,
  goalMetric,
  slug,
  challengeId,
}: {
  participation: NonNullable<ChallengeDetail['myParticipation']>
  goalTarget: number
  goalMetric: string | null
  slug: string
  challengeId: string
}) {
  const progressPercent = goalTarget > 0
    ? Math.min(Math.round((participation.currentProgress / goalTarget) * 100), 100)
    : 0

  const isCompleted = participation.status === 'completed'

  return (
    <div className="mb-6 rounded-xl border-2 border-brand/20 bg-brand/5 p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <TrendingUp className="size-4 text-brand" />
          My Progress
        </h2>
        {isCompleted && (
          <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
            <CheckCircle2 className="size-3" />
            Completed
          </span>
        )}
      </div>
      <div className="mt-3">
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-medium text-foreground">
            {participation.currentProgress} / {goalTarget} {goalMetric ?? 'units'}
          </span>
          <span className="text-muted-foreground">{progressPercent}%</span>
        </div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-white">
          <div
            className={cn(
              'h-full rounded-full transition-all',
              isCompleted ? 'bg-emerald-500' : 'bg-brand',
            )}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    </div>
  )
}

function ParticipantsTab({
  participants,
  goalTarget,
  goalMetric,
}: {
  participants: ChallengeDetail['participants']
  goalTarget: number
  goalMetric: string | null
}) {
  if (participants.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No participants yet"
        description="Be the first to join this challenge!"
      />
    )
  }

  return (
    <div className="space-y-2">
      {participants.map((p, i) => {
        const progressPercent = goalTarget > 0
          ? Math.min(Math.round((p.currentProgress / goalTarget) * 100), 100)
          : 0

        return (
          <div
            key={p.id}
            className="flex items-center gap-3 rounded-xl border border-border bg-card p-3"
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
              {i + 1}
            </span>
            {p.userAvatar ? (
              <img src={p.userAvatar} alt="" className="size-8 shrink-0 rounded-full object-cover" />
            ) : (
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold text-muted-foreground">
                {(p.userDisplayName ?? p.userName ?? '?').charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">
                {p.userDisplayName ?? p.userName}
              </p>
              <div className="mt-1 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      'h-full rounded-full',
                      p.status === 'completed' ? 'bg-emerald-500' : 'bg-brand',
                    )}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {p.currentProgress}/{goalTarget}
                </span>
              </div>
            </div>
            {p.status === 'completed' && (
              <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
            )}
          </div>
        )
      })}
    </div>
  )
}

type TeamLeaderboard = Awaited<ReturnType<typeof getTeamProgress>>

function TeamsTab({
  teams,
  goalMetric,
}: {
  teams: TeamLeaderboard
  goalMetric: string | null
}) {
  if (teams.length === 0) {
    return (
      <EmptyState
        icon={UsersRound}
        title="No teams yet"
        description="Teams will appear here once they are created."
      />
    )
  }

  return (
    <div className="space-y-3">
      {teams.map((team, i) => (
        <div
          key={team.id}
          className="rounded-xl border border-border bg-card p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                  i === 0
                    ? 'bg-amber-100 text-amber-700'
                    : i === 1
                      ? 'bg-gray-200 text-gray-600'
                      : i === 2
                        ? 'bg-orange-100 text-orange-700'
                        : 'bg-muted text-muted-foreground',
                )}
              >
                {team.rank}
              </span>
              <div>
                <h4 className="text-sm font-semibold text-foreground">{team.teamName}</h4>
                {team.department && (
                  <p className="text-xs text-muted-foreground">{team.department}</p>
                )}
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold text-foreground">
                {team.totalProgress} {goalMetric ?? 'pts'}
              </p>
              <p className="text-xs text-muted-foreground">
                {team.members.length} member{team.members.length !== 1 ? 's' : ''}
              </p>
            </div>
          </div>

          {team.members.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-3">
              {team.members.map((m) => (
                <span
                  key={m.memberId}
                  className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground"
                >
                  {m.userAvatar ? (
                    <img src={m.userAvatar} alt="" className="size-3.5 rounded-full object-cover" />
                  ) : null}
                  {m.userDisplayName ?? m.userName ?? 'Member'}
                </span>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
