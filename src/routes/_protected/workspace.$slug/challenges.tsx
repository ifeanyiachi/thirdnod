import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  Target,
  Users,
  Trophy,
  Calendar,
  Clock,
  Loader2,
  Flame,
  UsersRound,
} from 'lucide-react'
import { getChallenges, getMyChallenges } from '@/lib/workspace-challenges.functions'
import { PageHeader } from '@/components/workspace/page-header'
import { FilterBar } from '@/components/workspace/filter-bar'
import { EmptyState } from '@/components/workspace/empty-state'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_protected/workspace/$slug/challenges')({
  loader: async ({ params }) => {
    const [challenges, myChallenges] = await Promise.all([
      getChallenges({ data: { slug: params.slug } }),
      getMyChallenges({ data: { slug: params.slug } }),
    ])
    return { challenges, myChallenges }
  },
  component: ChallengesPage,
})

type Challenge = Awaited<ReturnType<typeof getChallenges>>[number]
type TabValue = 'all' | 'active' | 'completed' | 'draft' | 'my_challenges'

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'bg-gray-100 text-gray-600' },
  active: { label: 'Active', className: 'bg-emerald-100 text-emerald-700' },
  completed: { label: 'Completed', className: 'bg-blue-100 text-blue-700' },
  archived: { label: 'Archived', className: 'bg-gray-100 text-gray-500' },
}

const TYPE_LABELS: Record<string, { label: string; icon: typeof Target }> = {
  individual: { label: 'Individual', icon: Target },
  team: { label: 'Team', icon: UsersRound },
  habit: { label: 'Habit', icon: Flame },
}

function ChallengesPage() {
  const { challenges, myChallenges } = Route.useLoaderData()
  const { member } = Route.useRouteContext()
  const { slug } = Route.useParams()
  const [tab, setTab] = useState<TabValue>('all')

  const isAdmin = member.role === 'workspace_admin'

  const filtered = challenges.filter((c) => {
    if (tab === 'all') return true
    if (tab === 'my_challenges') return true
    return c.status === tab
  })

  const tabOptions: { value: TabValue; label: string }[] = [
    { value: 'all', label: `All (${challenges.length})` },
    { value: 'active', label: 'Active' },
    { value: 'completed', label: 'Completed' },
    ...(isAdmin ? [{ value: 'draft' as const, label: 'Draft' }] : []),
    { value: 'my_challenges', label: 'My Challenges' },
  ]

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 sm:px-8 py-8">
        <PageHeader
          title="Challenges"
          subtitle="Join challenges and track your progress"
          count={challenges.length}
          action={
            isAdmin ? (
              <Link
                to="/workspace/$slug/challenges"
                params={{ slug }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-brand/90"
              >
                + Create Challenge
              </Link>
            ) : undefined
          }
          className="mb-8"
        />

        <div className="mb-6">
          <FilterBar options={tabOptions} value={tab} onChange={setTab} />
        </div>

        {tab === 'my_challenges' ? (
          <MyChallengesSection challenges={myChallenges} slug={slug} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Target}
            title={tab === 'all' ? 'No challenges yet' : `No ${tab} challenges`}
            description={
              isAdmin
                ? 'Create your first challenge to motivate your team.'
                : 'No challenges are available right now. Check back soon!'
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {filtered.map((challenge) => (
              <ChallengeCard key={challenge.id} challenge={challenge} slug={slug} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function ChallengeCard({ challenge, slug }: { challenge: Challenge; slug: string }) {
  const statusStyle = STATUS_STYLES[challenge.status ?? 'draft']
  const typeInfo = TYPE_LABELS[challenge.challengeType ?? 'individual']

  const now = new Date()
  const endDate = challenge.endDate ? new Date(challenge.endDate) : null
  const startDate = new Date(challenge.startDate)
  const isUpcoming = startDate > now
  const daysLeft = endDate ? Math.max(0, Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))) : null

  return (
    <Link
      to="/workspace/$slug/challenges/$challengeId"
      params={{ slug, challengeId: challenge.id }}
      className="block rounded-xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {challenge.imageUrl ? (
            <img
              src={challenge.imageUrl}
              alt=""
              className="size-10 shrink-0 rounded-lg object-cover"
            />
          ) : (
            <span className="flex size-10 items-center justify-center rounded-lg bg-muted">
              <Target className="size-5 text-muted-foreground" />
            </span>
          )}
          <div className="min-w-0">
            <h3 className="font-semibold text-foreground">{challenge.name}</h3>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {typeInfo && (
                <>
                  <typeInfo.icon className="size-3" />
                  <span>{typeInfo.label}</span>
                </>
              )}
            </div>
          </div>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
            statusStyle?.className,
          )}
        >
          {statusStyle?.label}
        </span>
      </div>

      {challenge.description && (
        <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">
          {challenge.description}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <Calendar className="size-3.5" />
          {isUpcoming
            ? `Starts ${formatDate(startDate)}`
            : endDate
              ? `${formatDate(startDate)} – ${formatDate(endDate)}`
              : 'Ongoing'}
        </span>
        <span className="flex items-center gap-1">
          <Users className="size-3.5" />
          {challenge.totalParticipants} participant{challenge.totalParticipants !== 1 ? 's' : ''}
        </span>
        {challenge.status === 'active' && daysLeft !== null && (
          <span className="flex items-center gap-1">
            <Clock className="size-3.5" />
            {daysLeft === 0 ? 'Ends today' : `${daysLeft} day${daysLeft !== 1 ? 's' : ''} left`}
          </span>
        )}
      </div>

      <div className="mt-3 flex items-center gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <Target className="size-3.5 text-brand" />
          {challenge.goalTarget} {challenge.goalMetric ?? 'units'}
        </span>
        {(challenge.pointsReward ?? 0) > 0 && (
          <span className="flex items-center gap-1">
            <Trophy className="size-3.5 text-brand" />
            {challenge.pointsReward} pts
          </span>
        )}
        {challenge.completedParticipants > 0 && (
          <span className="text-emerald-600">
            {challenge.completedParticipants} completed
          </span>
        )}
      </div>
    </Link>
  )
}

type MyChallenge = Awaited<ReturnType<typeof getMyChallenges>>[number]

function MyChallengesSection({
  challenges,
  slug,
}: {
  challenges: MyChallenge[]
  slug: string
}) {
  if (challenges.length === 0) {
    return (
      <EmptyState
        icon={Target}
        title="You haven't joined any challenges"
        description="Browse active challenges and join one to start tracking your progress."
      />
    )
  }

  return (
    <div className="space-y-3">
      {challenges.map((c) => (
        <Link
          key={c.participantId}
          to="/workspace/$slug/challenges/$challengeId"
          params={{ slug, challengeId: c.challengeId }}
          className="block rounded-xl border border-border bg-card p-4 transition-shadow hover:shadow-md"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {c.imageUrl ? (
                <img src={c.imageUrl} alt="" className="size-9 shrink-0 rounded-lg object-cover" />
              ) : (
                <span className="flex size-9 items-center justify-center rounded-lg bg-muted">
                  <Target className="size-4 text-muted-foreground" />
                </span>
              )}
              <div className="min-w-0">
                <h4 className="text-sm font-semibold text-foreground">{c.challengeName}</h4>
                <p className="text-xs text-muted-foreground">
                  {c.currentProgress} / {c.goalTarget} {c.goalMetric ?? 'units'}
                </p>
              </div>
            </div>
            <span
              className={cn(
                'shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                c.participantStatus === 'active'
                  ? 'bg-emerald-100 text-emerald-700'
                  : c.participantStatus === 'completed'
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-gray-100 text-gray-500',
              )}
            >
              {c.participantStatus === 'active' ? 'Active' : c.participantStatus === 'completed' ? 'Completed' : 'Withdrawn'}
            </span>
          </div>

          <div className="mt-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{c.progressPercent}%</span>
              {(c.pointsReward ?? 0) > 0 && (
                <span className="flex items-center gap-1">
                  <Trophy className="size-3 text-brand" />
                  {c.pointsReward} pts
                </span>
              )}
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  c.participantStatus === 'completed' ? 'bg-emerald-500' : 'bg-brand',
                )}
                style={{ width: `${c.progressPercent}%` }}
              />
            </div>
          </div>
        </Link>
      ))}
    </div>
  )
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
