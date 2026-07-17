import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  ArrowLeft,
  Calendar,
  Users,
  Trophy,
  Clock,
  Plus,
  Loader2,
  PlayCircle,
  FastForward,
  Gavel,
  Crown,
  ThumbsUp,
  CheckCircle2,
  Megaphone,
  UserPlus,
  UserMinus,
  Mail,
} from 'lucide-react'
import {
  getAwardProgram,
  submitNomination,
  startNewCycle,
  transitionCycleToVoting,
  transitionCycleToJudging,
  closeCycle,
  announceWinner,
  castVote,
  removeVote,
  getMyVotes,
  shortlistNomination,
  selectWinner,
  addJudge,
  removeJudge,
} from '@/lib/workspace-awards.functions'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { ShareFeedbackDialog } from '@/components/workspace/awards/share-feedback-dialog'
import { PageHeader } from '@/components/workspace/page-header'
import { EmptyState } from '@/components/workspace/empty-state'
import { cn } from '@/lib/utils'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/awards/$programId',
)({
  loader: async ({ params }) => {
    const [detail, members] = await Promise.all([
      getAwardProgram({ data: { slug: params.slug, programId: params.programId } }),
      getWorkspaceMembers({ data: { slug: params.slug } }),
    ])

    let myVotes: string[] = []
    if (detail.currentCycle?.status === 'voting_open') {
      myVotes = await getMyVotes({ data: { slug: params.slug, cycleId: detail.currentCycle.id } })
    }

    return { ...detail, members, myVotes }
  },
  component: ProgramDetailPage,
})

type ProgramDetail = Awaited<ReturnType<typeof getAwardProgram>>
type Member = Awaited<ReturnType<typeof getWorkspaceMembers>>[number]

const CYCLE_STATUS_LABELS: Record<string, string> = {
  nominations_open: 'Nominations Open',
  voting_open: 'Voting Open',
  judging: 'Judging',
  completed: 'Completed',
}

const CYCLE_STATUS_STYLES: Record<string, string> = {
  nominations_open: 'bg-blue-100 text-blue-700',
  voting_open: 'bg-violet-100 text-violet-700',
  judging: 'bg-amber-100 text-amber-700',
  completed: 'bg-emerald-100 text-emerald-700',
}

const RECURRENCE_LABELS: Record<string, string> = {
  one_time: 'One-time',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  annual: 'Annual',
}

function ProgramDetailPage() {
  const { program, currentCycle, nominations, judges, pastCycles, members, myVotes } =
    Route.useLoaderData()
  const { member } = Route.useRouteContext()
  const { slug } = Route.useParams()
  const router = useRouter()
  const [showNominateDialog, setShowNominateDialog] = useState(false)
  const [showStartCycleDialog, setShowStartCycleDialog] = useState(false)
  const [showAnnounceDialog, setShowAnnounceDialog] = useState(false)
  const [showAddJudgeDialog, setShowAddJudgeDialog] = useState(false)
  const [showShareFeedbackDialog, setShowShareFeedbackDialog] = useState(false)
  const [transitioning, setTransitioning] = useState(false)

  const isAdmin = member.role === 'workspace_admin'
  const canNominate = currentCycle?.status === 'nominations_open'
  const isVotingOpen = currentCycle?.status === 'voting_open'
  const isJudging = currentCycle?.status === 'judging'
  const isCompleted = currentCycle?.status === 'completed'
  const winnerNotAnnounced = isCompleted && currentCycle?.winnerId && !currentCycle?.winnerAnnouncedAt

  const isJudge = judges.some((j) => j.memberId === member.id)

  async function handleTransition(action: 'to_voting' | 'to_judging') {
    if (!currentCycle) return
    setTransitioning(true)
    try {
      if (action === 'to_voting') {
        await transitionCycleToVoting({ data: { slug, cycleId: currentCycle.id } })
      } else {
        await transitionCycleToJudging({ data: { slug, cycleId: currentCycle.id } })
      }
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Transition failed')
    } finally {
      setTransitioning(false)
    }
  }

  async function handleCloseVoting() {
    if (!currentCycle) return
    setTransitioning(true)
    try {
      await closeCycle({ data: { slug, cycleId: currentCycle.id } })
      router.invalidate()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to close voting'
      if (msg.includes('Tie detected')) {
        alert('Tie detected! Please select a winner manually from the nominees below.')
      } else {
        alert(msg)
      }
    } finally {
      setTransitioning(false)
    }
  }

  async function handleVote(nominationId: string) {
    try {
      await castVote({ data: { slug, nominationId } })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Vote failed')
    }
  }

  async function handleUnvote(nominationId: string) {
    try {
      await removeVote({ data: { slug, nominationId } })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to remove vote')
    }
  }

  async function handleShortlist(nominationId: string, shortlisted: boolean) {
    try {
      await shortlistNomination({ data: { slug, nominationId, shortlisted } })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update shortlist')
    }
  }

  async function handleSelectWinner(nominationId: string) {
    if (!currentCycle) return
    if (!confirm('Are you sure you want to select this nominee as the winner?')) return
    try {
      await selectWinner({ data: { slug, cycleId: currentCycle.id, nominationId } })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to select winner')
    }
  }

  async function handleCloseTieBreaker(winnerId: string) {
    if (!currentCycle) return
    setTransitioning(true)
    try {
      await closeCycle({ data: { slug, cycleId: currentCycle.id, winnerId } })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to close voting')
    } finally {
      setTransitioning(false)
    }
  }

  async function handleRemoveJudge(memberId: string) {
    if (!currentCycle) return
    if (!confirm('Remove this judge?')) return
    try {
      await removeJudge({ data: { slug, cycleId: currentCycle.id, memberId } })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to remove judge')
    }
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 sm:px-8 py-8">
        <Link
          to="/workspace/$slug/awards"
          params={{ slug }}
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Back to Awards
        </Link>

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex size-12 items-center justify-center rounded-xl bg-muted text-xl">
              {program.emoji || '🏆'}
            </span>
            <div>
              <h1 className="text-xl font-semibold text-foreground">{program.name}</h1>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {RECURRENCE_LABELS[program.recurrence ?? 'one_time']} &middot;{' '}
                {program.selectionMode === 'judge_panel' ? 'Judge Panel' : 'Open Vote'}
              </p>
            </div>
          </div>

          {canNominate && (
            <Button variant="brand" size="sm" onClick={() => setShowNominateDialog(true)}>
              <Plus className="size-4" />
              Nominate
            </Button>
          )}
        </div>

        {program.description && (
          <p className="mt-4 text-sm text-muted-foreground">{program.description}</p>
        )}

        {((program.pointsForWinner ?? 0) > 0 || (program.pointsForNominees ?? 0) > 0) && (
          <div className="mt-4 flex items-center gap-4 text-sm text-muted-foreground">
            {(program.pointsForWinner ?? 0) > 0 && (
              <span className="flex items-center gap-1">
                <Trophy className="size-4 text-brand" />
                {program.pointsForWinner} pts for winner
              </span>
            )}
            {(program.pointsForNominees ?? 0) > 0 && (
              <span className="flex items-center gap-1">
                <Users className="size-4 text-muted-foreground" />
                {program.pointsForNominees} pts for nominees
              </span>
            )}
          </div>
        )}

        {/* Current Cycle Section */}
        <section className="mt-8">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-foreground">
              {currentCycle ? `Cycle ${currentCycle.cycleNumber}` : 'No Active Cycle'}
            </h2>
            {currentCycle && (
              <span
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                  CYCLE_STATUS_STYLES[currentCycle.status ?? ''] ?? 'bg-gray-100 text-gray-600',
                )}
              >
                {CYCLE_STATUS_LABELS[currentCycle.status ?? ''] ?? currentCycle.status}
              </span>
            )}
          </div>

          {currentCycle ? (
            <div className="mt-3 rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Calendar className="size-3.5" />
                  Nominations: {formatDate(currentCycle.nominationStartDate)} – {formatDate(currentCycle.nominationEndDate)}
                </span>
                {currentCycle.votingStartDate && (
                  <span className="flex items-center gap-1.5">
                    <Clock className="size-3.5" />
                    Voting: {formatDate(currentCycle.votingStartDate)} – {formatDate(currentCycle.votingEndDate)}
                  </span>
                )}
              </div>

              {/* Voting deadline countdown */}
              {isVotingOpen && currentCycle.votingEndDate && (
                <div className="mt-2 text-xs text-violet-600">
                  <Clock className="mr-1 inline-block size-3" />
                  Voting ends {formatDate(currentCycle.votingEndDate)}
                </div>
              )}

              {/* Admin cycle controls */}
              {isAdmin && currentCycle.status !== 'completed' && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  {currentCycle.status === 'nominations_open' && (
                    <>
                      {program.selectionMode === 'open_vote' ? (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => handleTransition('to_voting')}
                          disabled={transitioning}
                        >
                          <FastForward className="size-3" />
                          Move to Voting
                        </Button>
                      ) : (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => handleTransition('to_judging')}
                          disabled={transitioning}
                        >
                          <Gavel className="size-3" />
                          Move to Judging
                        </Button>
                      )}
                    </>
                  )}
                  {isVotingOpen && (
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={handleCloseVoting}
                      disabled={transitioning}
                    >
                      <CheckCircle2 className="size-3" />
                      End Voting & Pick Winner
                    </Button>
                  )}
                  {transitioning && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
                </div>
              )}

              {/* Winner announcement button */}
              {isAdmin && winnerNotAnnounced && (
                <div className="mt-3 border-t border-border pt-3">
                  <Button
                    size="sm"
                    variant="brand"
                    onClick={() => setShowAnnounceDialog(true)}
                  >
                    <Megaphone className="size-4" />
                    Announce Winner
                  </Button>
                </div>
              )}

              {/* Already announced */}
              {isCompleted && currentCycle?.winnerAnnouncedAt && (
                <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                  <p className="text-xs text-emerald-600">
                    <CheckCircle2 className="mr-1 inline-block size-3" />
                    Winner announced on {formatDate(currentCycle.winnerAnnouncedAt)}
                  </p>
                  {isAdmin && program.feedbackShareMode !== 'disabled' && (
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => setShowShareFeedbackDialog(true)}
                    >
                      <Mail className="size-3" />
                      Share Feedback
                    </Button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="mt-3">
              {isAdmin ? (
                <Button variant="brand" size="sm" onClick={() => setShowStartCycleDialog(true)}>
                  <PlayCircle className="size-4" />
                  Start New Cycle
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No active cycle. The admin will start one soon.
                </p>
              )}
            </div>
          )}
        </section>

        {/* Nominations / Voting / Judging */}
        {nominations.length > 0 && (
          <section className="mt-8">
            <PageHeader
              title={isVotingOpen ? 'Vote for a Nominee' : isJudging ? 'Judge Nominations' : 'Nominations'}
              count={nominations.length}
              className="mb-4"
            />
            {isVotingOpen && !isAdmin && (
              <p className="mb-4 text-sm text-muted-foreground">
                Click the vote button next to a nominee to cast your vote. You can vote for multiple nominees.
              </p>
            )}
            <div className="space-y-3">
              {nominations.map((nom) => (
                <NomineeCard
                  key={nom.id}
                  nomination={nom}
                  cycleStatus={currentCycle?.status ?? null}
                  isAdmin={isAdmin}
                  isJudge={isJudge}
                  hasVoted={myVotes.includes(nom.id)}
                  selectionMode={program.selectionMode ?? 'open_vote'}
                  onVote={() => handleVote(nom.id)}
                  onUnvote={() => handleUnvote(nom.id)}
                  onShortlist={(shortlisted) => handleShortlist(nom.id, shortlisted)}
                  onSelectWinner={() => handleSelectWinner(nom.id)}
                  onTieBreak={() => handleCloseTieBreaker(nom.nomineeMemberId)}
                />
              ))}
            </div>
          </section>
        )}

        {currentCycle && nominations.length === 0 && (
          <section className="mt-8">
            <EmptyState
              icon={Users}
              title="No nominations yet"
              description={
                canNominate
                  ? 'Be the first to nominate someone for this award!'
                  : 'Nominations will appear here once submitted.'
              }
              action={
                canNominate ? (
                  <Button variant="brand" size="sm" onClick={() => setShowNominateDialog(true)}>
                    <Plus className="size-4" />
                    Nominate Someone
                  </Button>
                ) : undefined
              }
            />
          </section>
        )}

        {/* Judges (for judge_panel mode) */}
        {(judges.length > 0 || (isAdmin && program.selectionMode === 'judge_panel' && currentCycle && currentCycle.status !== 'completed')) && (
          <section className="mt-8">
            <PageHeader
              title="Judges"
              count={judges.length}
              action={
                isAdmin && currentCycle && currentCycle.status !== 'completed' ? (
                  <Button size="xs" variant="outline" onClick={() => setShowAddJudgeDialog(true)}>
                    <UserPlus className="size-3" />
                    Add Judge
                  </Button>
                ) : undefined
              }
              className="mb-4"
            />
            {judges.length > 0 ? (
              <div className="flex flex-wrap gap-3">
                {judges.map((judge) => (
                  <div
                    key={judge.id}
                    className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2"
                  >
                    {judge.memberAvatar ? (
                      <img src={judge.memberAvatar} alt="" className="size-6 rounded-full object-cover" />
                    ) : (
                      <span className="flex size-6 items-center justify-center rounded-full bg-muted text-[10px] font-bold">
                        {(judge.memberName ?? 'J').charAt(0)}
                      </span>
                    )}
                    <span className="text-sm font-medium text-foreground">{judge.memberName}</span>
                    {isAdmin && currentCycle && currentCycle.status !== 'completed' && (
                      <button
                        onClick={() => handleRemoveJudge(judge.memberId)}
                        className="ml-1 text-muted-foreground hover:text-red-500"
                        title="Remove judge"
                      >
                        <UserMinus className="size-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No judges assigned yet.</p>
            )}
          </section>
        )}

        {/* Past Cycles */}
        {pastCycles.length > 0 && (
          <section className="mt-8">
            <PageHeader title="Past Cycles" count={pastCycles.length} className="mb-4" />
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/50 text-xs font-medium text-muted-foreground">
                    <th className="px-4 py-3">Cycle</th>
                    <th className="px-4 py-3">Nominations</th>
                    <th className="px-4 py-3">Voting</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pastCycles.map((c) => (
                    <tr key={c.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-medium text-foreground">
                        Cycle {c.cycleNumber}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {formatDate(c.nominationStartDate)} – {formatDate(c.nominationEndDate)}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {c.votingStartDate ? `${formatDate(c.votingStartDate)} – ${formatDate(c.votingEndDate)}` : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                          Completed
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Dialogs */}
        {showNominateDialog && currentCycle && (
          <NominateDialog
            slug={slug}
            cycleId={currentCycle.id}
            members={members}
            currentMemberId={member.id}
            selfNominationAllowed={program.selfNominationAllowed ?? false}
            onClose={() => setShowNominateDialog(false)}
          />
        )}

        {showStartCycleDialog && (
          <StartCycleDialog
            slug={slug}
            programId={program.id}
            selectionMode={program.selectionMode ?? 'open_vote'}
            onClose={() => setShowStartCycleDialog(false)}
          />
        )}

        {showAnnounceDialog && currentCycle && (
          <AnnounceWinnerDialog
            slug={slug}
            cycleId={currentCycle.id}
            winnerName={nominations.find((n) => n.status === 'winner')?.nomineeName ?? 'the winner'}
            programName={program.name}
            onClose={() => setShowAnnounceDialog(false)}
          />
        )}

        {showAddJudgeDialog && currentCycle && (
          <AddJudgeDialog
            slug={slug}
            cycleId={currentCycle.id}
            members={members}
            existingJudgeIds={judges.map((j) => j.memberId)}
            nomineeIds={nominations.map((n) => n.nomineeMemberId)}
            onClose={() => setShowAddJudgeDialog(false)}
          />
        )}

        {showShareFeedbackDialog && currentCycle && (
          <ShareFeedbackDialog
            slug={slug}
            cycleId={currentCycle.id}
            onClose={() => setShowShareFeedbackDialog(false)}
          />
        )}
      </div>
    </div>
  )
}

function NomineeCard({
  nomination,
  cycleStatus,
  isAdmin,
  isJudge,
  hasVoted,
  selectionMode,
  onVote,
  onUnvote,
  onShortlist,
  onSelectWinner,
  onTieBreak: _onTieBreak,
}: {
  nomination: ProgramDetail['nominations'][number]
  cycleStatus: string | null
  isAdmin: boolean
  isJudge: boolean
  hasVoted: boolean
  selectionMode: string
  onVote: () => void
  onUnvote: () => void
  onShortlist: (shortlisted: boolean) => void | Promise<void>
  onSelectWinner: () => void | Promise<void>
  onTieBreak: () => void | Promise<void>
}) {
  const [acting, setActing] = useState(false)
  const statusStyles: Record<string, { label: string; className: string }> = {
    pending: { label: 'Pending', className: 'bg-gray-100 text-gray-600' },
    shortlisted: { label: 'Shortlisted', className: 'bg-blue-100 text-blue-700' },
    winner: { label: 'Winner', className: 'bg-amber-100 text-amber-700' },
    rejected: { label: 'Rejected', className: 'bg-red-100 text-red-500' },
  }
  const status = statusStyles[nomination.status ?? 'pending']

  const isVotingOpen = cycleStatus === 'voting_open'
  const isJudging = cycleStatus === 'judging'
  const canJudge = isJudging && (isAdmin || isJudge)
  const isShortlisted = nomination.status === 'shortlisted'
  const isWinner = nomination.status === 'winner'

  async function handleAction(fn: () => void | Promise<void>) {
    setActing(true)
    try { await fn() } finally { setActing(false) }
  }

  return (
    <div className={cn(
      'rounded-xl border bg-card p-4',
      isWinner ? 'border-amber-300 bg-amber-50/30' : 'border-border',
    )}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {nomination.nomineeAvatar ? (
            <img
              src={nomination.nomineeAvatar}
              alt=""
              className="size-10 rounded-full object-cover"
            />
          ) : (
            <span className="flex size-10 items-center justify-center rounded-full bg-muted text-sm font-bold">
              {(nomination.nomineeName ?? 'N').charAt(0)}
            </span>
          )}
          <div>
            <p className="font-medium text-foreground">
              {nomination.nomineeName}
              {isWinner && <Crown className="ml-1 inline-block size-4 text-amber-500" />}
            </p>
            <p className="text-xs text-muted-foreground">
              {nomination.nomineeJobTitle}
              {nomination.nomineeJobTitle && nomination.nomineeDepartment && ' · '}
              {nomination.nomineeDepartment}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {nomination.nominationCount > 1 && (
            <span className="text-xs text-muted-foreground">
              {nomination.nominationCount} nominations
            </span>
          )}
          {nomination.voteCount > 0 && (isAdmin || cycleStatus === 'completed') && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Trophy className="size-3" />
              {nomination.voteCount} vote{nomination.voteCount !== 1 ? 's' : ''}
            </span>
          )}
          <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-medium', status?.className)}>
            {status?.label}
          </span>
        </div>
      </div>

      <p className="mt-3 text-sm text-muted-foreground whitespace-pre-line">
        {nomination.reason.split('\n---\n')[0]}
      </p>

      <p className="mt-2 text-xs text-muted-foreground">
        Nominated by {nomination.nominatorName}
        {nomination.createdAt && (
          <> · {new Date(nomination.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</>
        )}
        {nomination.feedbackShared && (
          <span className="ml-2 inline-flex items-center gap-0.5 text-emerald-600" title="Feedback shared with nominee">
            <Mail className="inline-block size-3" /> Shared
          </span>
        )}
      </p>

      {/* Voting actions */}
      {isVotingOpen && (
        <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
          {hasVoted ? (
            <Button
              size="xs"
              variant="outline"
              onClick={() => handleAction(onUnvote)}
              disabled={acting}
              className="text-violet-600 border-violet-200 bg-violet-50"
            >
              <ThumbsUp className="size-3 fill-current" />
              Voted
            </Button>
          ) : (
            <Button
              size="xs"
              variant="outline"
              onClick={() => handleAction(onVote)}
              disabled={acting}
            >
              <ThumbsUp className="size-3" />
              Vote
            </Button>
          )}
          {isAdmin && (
            <Button
              size="xs"
              variant="ghost"
              onClick={() => handleAction(() => {
                if (!confirm('Select this nominee as the winner (tie-breaker)?')) return
                _onTieBreak()
              })}
              disabled={acting}
              className="text-xs text-muted-foreground"
            >
              <Crown className="size-3" />
              Pick as Winner
            </Button>
          )}
          {acting && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
        </div>
      )}

      {/* Judging actions */}
      {canJudge && (
        <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
          <Button
            size="xs"
            variant="outline"
            onClick={() => handleAction(() => onShortlist(!isShortlisted))}
            disabled={acting}
            className={isShortlisted ? 'text-blue-600 border-blue-200 bg-blue-50' : ''}
          >
            {isShortlisted ? (
              <><CheckCircle2 className="size-3" /> Shortlisted</>
            ) : (
              <><CheckCircle2 className="size-3" /> Shortlist</>
            )}
          </Button>
          {isAdmin && selectionMode === 'judge_panel' && (
            <Button
              size="xs"
              variant="outline"
              onClick={() => handleAction(() => onSelectWinner())}
              disabled={acting}
              className="text-amber-600 border-amber-200"
            >
              <Crown className="size-3" />
              Select as Winner
            </Button>
          )}
          {acting && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
        </div>
      )}
    </div>
  )
}

function NominateDialog({
  slug,
  cycleId,
  members,
  currentMemberId,
  selfNominationAllowed,
  onClose,
}: {
  slug: string
  cycleId: string
  members: Member[]
  currentMemberId: string
  selfNominationAllowed: boolean
  onClose: () => void
}) {
  const router = useRouter()
  const [nomineeMemberId, setNomineeMemberId] = useState('')
  const [reason, setReason] = useState('')
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const eligibleMembers = members.filter((m) => {
    if (!selfNominationAllowed && m.id === currentMemberId) return false
    if (m.status !== 'active') return false
    if (search && !(m.userName ?? '').toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  const selectedMember = members.find((m) => m.id === nomineeMemberId)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!nomineeMemberId) { setError('Please select a nominee'); return }
    if (reason.trim().length < 10) { setError('Reason must be at least 10 characters'); return }

    setSaving(true)
    setError(null)
    try {
      await submitNomination({
        data: { slug, cycleId, nomineeMemberId, reason: reason.trim() },
      })
      setSuccess(true)
      setTimeout(() => {
        onClose()
        router.invalidate()
      }, 1500)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit nomination')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent onClose={onClose} className="max-h-[90vh] max-w-md overflow-y-auto">
        {success ? (
          <div className="py-6 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-100">
              <Trophy className="size-6 text-emerald-600" />
            </div>
            <p className="mt-3 font-semibold text-foreground">Nomination Submitted!</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Your nomination has been recorded.
            </p>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Nominate Someone</DialogTitle>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Nominee <span className="text-red-500">*</span>
                </label>
                {selectedMember ? (
                  <div className="flex items-center justify-between rounded-lg border border-brand bg-brand/5 p-2.5">
                    <div className="flex items-center gap-2">
                      {selectedMember.userImage ? (
                        <img src={selectedMember.userImage} alt="" className="size-7 rounded-full object-cover" />
                      ) : (
                        <span className="flex size-7 items-center justify-center rounded-full bg-muted text-xs font-bold">
                          {(selectedMember.userName ?? 'U').charAt(0)}
                        </span>
                      )}
                      <div>
                        <p className="text-sm font-medium text-foreground">{selectedMember.userName}</p>
                        <p className="text-xs text-muted-foreground">{selectedMember.jobTitle}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNomineeMemberId('')}
                      className="text-xs text-muted-foreground hover:text-foreground"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <div>
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search members..."
                      className="mb-2"
                    />
                    <div className="max-h-40 overflow-y-auto rounded-lg border border-border">
                      {eligibleMembers.length === 0 ? (
                        <p className="px-3 py-2 text-xs text-muted-foreground">No members found</p>
                      ) : (
                        eligibleMembers.slice(0, 20).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => { setNomineeMemberId(m.id); setSearch('') }}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50"
                          >
                            {m.userImage ? (
                              <img src={m.userImage} alt="" className="size-6 rounded-full object-cover" />
                            ) : (
                              <span className="flex size-6 items-center justify-center rounded-full bg-muted text-[10px] font-bold">
                                {(m.userName ?? 'U').charAt(0)}
                              </span>
                            )}
                            <div>
                              <p className="font-medium text-foreground">{m.userName}</p>
                              {m.jobTitle && <p className="text-xs text-muted-foreground">{m.jobTitle}</p>}
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Reason <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Why does this person deserve this award? (min 10 characters)"
                  maxLength={2000}
                  rows={4}
                  className="w-full rounded-lg border-[1.5px] border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus-visible:border-brand focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand/20"
                />
                <p className="mt-1 text-right text-xs text-muted-foreground">
                  {reason.length}/2000
                </p>
              </div>

              {error && <p className="text-sm text-red-600">{error}</p>}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                <Button type="submit" variant="brand" disabled={saving}>
                  {saving ? 'Submitting...' : 'Submit Nomination'}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function StartCycleDialog({
  slug,
  programId,
  selectionMode,
  onClose,
}: {
  slug: string
  programId: string
  selectionMode: string
  onClose: () => void
}) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const twoWeeks = new Date()
  twoWeeks.setDate(twoWeeks.getDate() + 14)
  const fourWeeks = new Date()
  fourWeeks.setDate(fourWeeks.getDate() + 28)

  const [nomStart, setNomStart] = useState(toDateInputValue(new Date()))
  const [nomEnd, setNomEnd] = useState(toDateInputValue(twoWeeks))
  const [voteStart, setVoteStart] = useState(toDateInputValue(twoWeeks))
  const [voteEnd, setVoteEnd] = useState(toDateInputValue(fourWeeks))

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await startNewCycle({
        data: {
          slug,
          programId,
          nominationStartDate: new Date(nomStart).toISOString(),
          nominationEndDate: new Date(nomEnd).toISOString(),
          ...(selectionMode === 'open_vote'
            ? {
                votingStartDate: new Date(voteStart).toISOString(),
                votingEndDate: new Date(voteEnd).toISOString(),
              }
            : {}),
        },
      })
      onClose()
      router.invalidate()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start cycle')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent onClose={onClose} className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Start New Cycle</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Nominations Start</label>
              <Input type="date" value={nomStart} onChange={(e) => setNomStart(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Nominations End</label>
              <Input type="date" value={nomEnd} onChange={(e) => setNomEnd(e.target.value)} required />
            </div>
          </div>

          {selectionMode === 'open_vote' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Voting Start</label>
                <Input type="date" value={voteStart} onChange={(e) => setVoteStart(e.target.value)} required />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Voting End</label>
                <Input type="date" value={voteEnd} onChange={(e) => setVoteEnd(e.target.value)} required />
              </div>
            </div>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="brand" disabled={saving}>
              {saving ? 'Starting...' : 'Start Cycle'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function AnnounceWinnerDialog({
  slug,
  cycleId,
  winnerName,
  programName,
  onClose,
}: {
  slug: string
  cycleId: string
  winnerName: string
  programName: string
  onClose: () => void
}) {
  const router = useRouter()
  const [customMessage, setCustomMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleAnnounce() {
    setSaving(true)
    setError(null)
    try {
      await announceWinner({
        data: {
          slug,
          cycleId,
          customMessage: customMessage.trim() || undefined,
        },
      })
      onClose()
      router.invalidate()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to announce winner')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent onClose={onClose} className="max-w-md">
        <DialogHeader>
          <DialogTitle>Announce Winner</DialogTitle>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p className="text-sm text-foreground">
              <Crown className="mr-1 inline-block size-4 text-amber-500" />
              <strong>{winnerName}</strong> will be announced as the winner of{' '}
              <strong>{programName}</strong>.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              This will create a feed post, award points, and notify all workspace members.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Custom Message (optional)
            </label>
            <textarea
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              placeholder="Add a congratulatory message..."
              maxLength={2000}
              rows={3}
              className="w-full rounded-lg border-[1.5px] border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus-visible:border-brand focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand/20"
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button variant="brand" onClick={handleAnnounce} disabled={saving}>
              {saving ? (
                <><Loader2 className="size-4 animate-spin" /> Announcing...</>
              ) : (
                <><Megaphone className="size-4" /> Announce</>
              )}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function AddJudgeDialog({
  slug,
  cycleId,
  members,
  existingJudgeIds,
  nomineeIds,
  onClose,
}: {
  slug: string
  cycleId: string
  members: Member[]
  existingJudgeIds: string[]
  nomineeIds: string[]
  onClose: () => void
}) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const eligible = members.filter((m) => {
    if (m.status !== 'active') return false
    if (existingJudgeIds.includes(m.id)) return false
    if (nomineeIds.includes(m.id)) return false
    if (search && !(m.userName ?? '').toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  async function handleAdd(memberId: string) {
    setSaving(true)
    setError(null)
    try {
      await addJudge({ data: { slug, cycleId, memberId } })
      onClose()
      router.invalidate()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add judge')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent onClose={onClose} className="max-h-[90vh] max-w-sm overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add Judge</DialogTitle>
        </DialogHeader>

        <div className="mt-4 space-y-3">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search members..."
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="max-h-60 overflow-y-auto rounded-lg border border-border">
            {eligible.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-muted-foreground">No eligible members</p>
            ) : (
              eligible.slice(0, 20).map((m) => (
                <button
                  key={m.id}
                  onClick={() => handleAdd(m.id)}
                  disabled={saving}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50 disabled:opacity-50"
                >
                  {m.userImage ? (
                    <img src={m.userImage} alt="" className="size-6 rounded-full object-cover" />
                  ) : (
                    <span className="flex size-6 items-center justify-center rounded-full bg-muted text-[10px] font-bold">
                      {(m.userName ?? 'U').charAt(0)}
                    </span>
                  )}
                  <div>
                    <p className="font-medium text-foreground">{m.userName}</p>
                    {m.jobTitle && <p className="text-xs text-muted-foreground">{m.jobTitle}</p>}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function formatDate(date: Date | string | null): string {
  if (!date) return '—'
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function toDateInputValue(date: Date): string {
  return date.toISOString().split('T')[0]
}
