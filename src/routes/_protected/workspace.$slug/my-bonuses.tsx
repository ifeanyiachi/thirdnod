import { useState } from 'react'
import { createFileRoute, useRouter, redirect } from '@tanstack/react-router'
import { Zap, Coins, Share2 } from 'lucide-react'
import {
  getMyBonuses,
  getManagerBudget,
  getMyDelegations,
  delegateBudget,
} from '@/lib/workspace-bonus.functions'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/workspace/page-header'
import { EmptyState } from '@/components/workspace/empty-state'
import { MemberPicker } from '@/components/workspace/member-picker'
import type { PickableMember } from '@/components/workspace/member-picker'
import { effectiveRole, hasMinRole } from '@/lib/permissions'
import type { StoredWorkspaceRole } from '@/lib/permissions'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/my-bonuses',
)({
  beforeLoad: ({ context }) => {
    const role = effectiveRole(context.member.role as StoredWorkspaceRole, context.isOwner)
    if (!hasMinRole(role, 'manager')) {
      throw redirect({ to: `/workspace/${context.workspace.slug}/dashboard` as '/' })
    }
  },
  loader: async ({ params }) => {
    const [bonuses, budget, delegations, members] = await Promise.all([
      getMyBonuses({ data: { slug: params.slug, limit: 50 } }),
      getManagerBudget({ data: { slug: params.slug } }),
      getMyDelegations({ data: { slug: params.slug } }),
      getWorkspaceMembers({ data: { slug: params.slug } }),
    ])
    return { bonuses, budget, delegations, members }
  },
  component: MyBonusesPage,
})

function MyBonusesPage() {
  const { bonuses, budget, delegations, members } = Route.useLoaderData()
  const { slug } = Route.useParams()
  const { user } = Route.useRouteContext()
  const router = useRouter()

  const [showDelegate, setShowDelegate] = useState(false)
  const [delegateTarget, setDelegateTarget] = useState<PickableMember | null>(null)
  const [delegatePoints, setDelegatePoints] = useState(50)
  const [delegating, setDelegating] = useState(false)
  const [delegateError, setDelegateError] = useState<string | null>(null)

  async function handleDelegate() {
    if (!delegateTarget) return
    setDelegateError(null)
    setDelegating(true)
    try {
      const memberIdMap: Record<string, string> = {}
      for (const m of members) memberIdMap[m.userId] = m.id
      const memberId = memberIdMap[delegateTarget.userId]
      if (!memberId) throw new Error('Could not resolve member')
      await delegateBudget({ data: { slug, toMemberId: memberId, points: delegatePoints } })
      setShowDelegate(false)
      setDelegateTarget(null)
      setDelegatePoints(50)
      router.invalidate()
    } catch (e: any) {
      setDelegateError(e.message ?? 'Failed to delegate')
    } finally {
      setDelegating(false)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl px-6 py-8 sm:px-8">
        <PageHeader
          title="My Bonuses"
          subtitle="Track your bonus giving history and budget usage"
          className="mb-8"
        />

        {/* Budget gauge */}
        {budget && (
          <Card className="mb-6 p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Budget This {budget.period === 'monthly' ? 'Month' : budget.period === 'quarterly' ? 'Quarter' : 'Year'}
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                  {budget.remaining}
                  <span className="text-sm font-normal text-muted-foreground">
                    {' '}/ {budget.allocated} pts remaining
                  </span>
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowDelegate(!showDelegate)}
                  className="gap-1.5"
                >
                  <Share2 className="size-3.5" />
                  Delegate
                </Button>
                <div className="flex size-12 items-center justify-center rounded-full bg-amber-100">
                  <Coins className="size-5 text-amber-600" />
                </div>
              </div>
            </div>

            {/* Progress bar */}
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-amber-500 transition-all"
                style={{ width: `${Math.min((budget.used / budget.allocated) * 100, 100)}%` }}
              />
            </div>
            <p className="mt-1.5 text-[10px] text-muted-foreground">
              {budget.used} of {budget.allocated} points used
            </p>
          </Card>
        )}

        {/* Delegate form */}
        {showDelegate && budget && (
          <Card className="mb-6 p-5">
            <h3 className="text-sm font-semibold text-foreground">Delegate Budget</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Transfer part of your budget to a team lead or manager.
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Delegate to
                </label>
                <MemberPicker
                  members={members}
                  currentUserId={user.id}
                  selected={delegateTarget}
                  onSelect={setDelegateTarget}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Points to delegate
                </label>
                <Input
                  type="number"
                  min={1}
                  max={budget.remaining}
                  value={delegatePoints}
                  onChange={(e) => setDelegatePoints(Number(e.target.value))}
                  className="max-w-[150px]"
                />
              </div>
              {delegateError && (
                <p className="text-xs text-red-600">{delegateError}</p>
              )}
              <Button
                variant="brand"
                size="sm"
                onClick={handleDelegate}
                disabled={delegating || !delegateTarget || delegatePoints < 1}
              >
                {delegating ? 'Delegating...' : `Delegate ${delegatePoints} pts`}
              </Button>
            </div>
          </Card>
        )}

        {/* Delegations this period */}
        {delegations.length > 0 && (
          <Card className="mb-6 p-5">
            <h3 className="text-sm font-semibold text-foreground">Delegations This Period</h3>
            <div className="mt-3 space-y-2">
              {delegations.map((d) => (
                <div key={d.id} className="flex items-center justify-between text-sm">
                  <span className="text-foreground">{d.toName}</span>
                  <span className="font-medium text-amber-700">{d.points} pts</span>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Bonus history */}
        {bonuses.length === 0 ? (
          <EmptyState
            icon={Zap}
            title="No bonuses yet"
            description="When you give bonuses, they'll appear here."
          />
        ) : (
          <div className="space-y-3">
            {bonuses.map((b) => (
              <Card key={b.id} className="flex items-center gap-4 px-5 py-3.5">
                <div className="flex size-9 items-center justify-center rounded-full bg-amber-100">
                  <Zap className="size-4 text-amber-600" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">
                    {b.recipientDisplayName || b.recipientName}
                  </p>
                  {b.reason && (
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {b.reason}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold tabular-nums text-amber-700">
                    {b.points} pts
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {b.createdAt
                      ? new Date(b.createdAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })
                      : ''}
                  </p>
                </div>
                {b.approvalStatus === 'pending' && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                    Pending
                  </span>
                )}
                {b.approvalStatus === 'rejected' && (
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-700">
                    Rejected
                  </span>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
