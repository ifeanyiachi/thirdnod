import { useState } from 'react'
import { createFileRoute, useRouter, redirect } from '@tanstack/react-router'
import { Plus, Zap, Coins, ChevronRight } from 'lucide-react'
import { getManagerBudget, getMyBonuses } from '@/lib/workspace-bonus.functions'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'
import { BonusModal } from '@/components/workspace/bonus-modal'
import { BonusDetailModal } from '@/components/workspace/bonus-detail-modal'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/avatar'
import { EmptyState } from '@/components/workspace/empty-state'
import { PageHeader } from '@/components/workspace/page-header'
import { cn } from '@/lib/utils'
import { effectiveRole, hasPermission } from '@/lib/permissions'
import type { StoredWorkspaceRole } from '@/lib/permissions'

export const Route = createFileRoute('/_protected/workspace/$slug/bonus')({
  beforeLoad: ({ context }) => {
    const role = effectiveRole(
      context.member.role as StoredWorkspaceRole,
      context.isOwner,
    )
    if (!hasPermission(role, 'bonuses.create')) {
      throw redirect({
        to: `/workspace/${context.workspace.slug}/dashboard` as '/',
      })
    }
  },
  loader: async ({ params }) => {
    const [budget, bonuses, members] = await Promise.all([
      getManagerBudget({ data: { slug: params.slug } }),
      getMyBonuses({ data: { slug: params.slug, limit: 50 } }),
      getWorkspaceMembers({ data: { slug: params.slug } }),
    ])
    return { budget, bonuses, members }
  },
  component: BonusPage,
})

type Tab = 'given' | 'received' | 'team' | 'approvals'

function periodLabel(period?: string) {
  const now = new Date()
  if (period === 'quarterly')
    return `Q${Math.floor(now.getMonth() / 3) + 1} ${now.getFullYear()}`
  if (period === 'annual') return `${now.getFullYear()}`
  return now.toLocaleDateString('en-US', { month: 'long' })
}

function BonusPage() {
  const { budget, bonuses, members } = Route.useLoaderData()
  const { slug } = Route.useParams()
  const { user, member, isOwner } = Route.useRouteContext()
  const router = useRouter()

  const role = effectiveRole(member.role as StoredWorkspaceRole, isOwner)
  const canApprove = hasPermission(role, 'bonuses.pending')

  const [tab, setTab] = useState<Tab>('given')
  const [showGive, setShowGive] = useState(false)
  const [selectedBonusId, setSelectedBonusId] = useState<string | null>(null)

  const memberIdMap: Record<string, string> = {}
  for (const m of members) memberIdMap[m.userId] = m.id

  // Period stats derived from the loaded "given" bonuses
  const periodStart = budget ? new Date(budget.periodStart) : null
  const periodBonuses = periodStart
    ? bonuses.filter((b) => b.createdAt && new Date(b.createdAt) >= periodStart)
    : []
  const peopleCount = new Set(
    periodBonuses.map((b) => b.recipientDisplayName || b.recipientName),
  ).size
  const avgBonus = periodBonuses.length
    ? Math.round(
        periodBonuses.reduce((s, b) => s + b.points, 0) / periodBonuses.length,
      )
    : 0
  const daysLeft = budget
    ? Math.max(
        0,
        Math.ceil(
          (new Date(budget.periodEnd).getTime() - Date.now()) / 86_400_000,
        ),
      )
    : 0

  const tabs: Array<{ id: Tab; label: string; show: boolean }> = [
    { id: 'given', label: 'Given', show: true },
    { id: 'received', label: 'Received', show: true },
    { id: 'team', label: 'Team', show: canApprove },
    { id: 'approvals', label: 'Approvals', show: canApprove },
  ]

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 py-8 sm:px-8">
        <PageHeader title="Bonuses" className="mb-6" />

        {/* Budget hero */}
        <Card className="mb-6 p-6">
          <div className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Your budget · {periodLabel(budget?.period)}
              </p>
              {budget ? (
                <>
                  <p className="mt-1 flex items-baseline gap-2 font-heading text-4xl text-foreground">
                    <span className="tabular-nums">{budget.remaining}</span>
                    <span className="text-base font-normal text-muted-foreground">
                      / {budget.allocated} pts left
                    </span>
                  </p>
                  <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all"
                      style={{
                        width: `${Math.min((budget.used / budget.allocated) * 100, 100)}%`,
                      }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Resets in{' '}
                    <span className="font-medium text-foreground">
                      {daysLeft} {daysLeft === 1 ? 'day' : 'days'}
                    </span>{' '}
                    · you’ve given{' '}
                    <span className="font-medium text-foreground">
                      {budget.used} pts
                    </span>
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  No budget allocated for this period yet.
                </p>
              )}
              <Button
                variant="brand"
                className="mt-4 gap-1.5"
                onClick={() => setShowGive(true)}
                disabled={!budget || budget.remaining <= 0}
              >
                <Plus className="size-4" />
                Give a bonus
              </Button>
            </div>

            {/* This period */}
            <div className="flex flex-col justify-center gap-3 border-t border-border pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                This period
              </p>
              <div className="flex gap-6">
                <Stat value={periodBonuses.length} label="bonuses" />
                <Stat value={peopleCount} label="people" />
                <Stat value={avgBonus} label="avg pts" />
              </div>
            </div>
          </div>
        </Card>

        {/* Tabs */}
        <div className="mb-5 flex gap-1 border-b border-border">
          {tabs
            .filter((t) => t.show)
            .map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  'border-b-2 px-3.5 py-2.5 text-sm transition-colors',
                  tab === t.id
                    ? 'border-brand font-semibold text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {t.label}
              </button>
            ))}
        </div>

        {/* Tab content */}
        {tab === 'given' ? (
          <GivenTable bonuses={bonuses} onSelect={setSelectedBonusId} />
        ) : (
          <EmptyState
            icon={Zap}
            title="Coming soon"
            description="This section is being built."
          />
        )}
      </div>

      {showGive && (
        <BonusModal
          slug={slug}
          currentUserId={user.id}
          members={members}
          memberIdMap={memberIdMap}
          onClose={() => {
            setShowGive(false)
            router.invalidate()
          }}
        />
      )}

      {selectedBonusId && (
        <BonusDetailModal
          slug={slug}
          bonusId={selectedBonusId}
          onClose={() => setSelectedBonusId(null)}
        />
      )}
    </div>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <div className="font-heading text-2xl tabular-nums text-foreground">
        {value}
      </div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  )
}

type BonusRow = Awaited<ReturnType<typeof getMyBonuses>>[number]

function statusMeta(status: string) {
  if (status === 'pending')
    return { label: 'Pending', cls: 'bg-amber-100 text-amber-700' }
  if (status === 'rejected')
    return { label: 'Rejected', cls: 'bg-red-100 text-red-700' }
  return { label: 'Given', cls: 'bg-emerald-100 text-emerald-700' }
}

function GivenTable({
  bonuses,
  onSelect,
}: {
  bonuses: BonusRow[]
  onSelect: (id: string) => void
}) {
  if (bonuses.length === 0) {
    return (
      <EmptyState
        icon={Zap}
        title="No bonuses yet"
        description="When you give bonuses, they’ll appear here."
      />
    )
  }
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between px-5 pb-2 pt-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Bonuses you gave
        </p>
        <span className="text-xs text-muted-foreground">
          Click a row for details
        </span>
      </div>
      <table className="w-full">
        <thead>
          <tr className="text-left text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            <th className="px-5 pb-2.5 font-medium">Recipient</th>
            <th className="px-3 pb-2.5 font-medium">Points</th>
            <th className="px-3 pb-2.5 font-medium">Status</th>
            <th className="px-3 pb-2.5 font-medium">When</th>
            <th className="px-3 pb-2.5"></th>
          </tr>
        </thead>
        <tbody>
          {bonuses.map((b) => {
            const name = b.recipientDisplayName || b.recipientName
            const st = statusMeta(b.approvalStatus)
            return (
              <tr
                key={b.id}
                onClick={() => onSelect(b.id)}
                className="cursor-pointer border-t border-border/60 transition-colors hover:bg-muted/40"
              >
                <td className="px-5 py-3">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={name} size="sm" />
                    <span className="text-sm font-medium text-foreground">
                      {name}
                    </span>
                  </div>
                </td>
                <td className="px-3 py-3">
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                    <Coins className="size-3" />
                    {b.points}
                  </span>
                </td>
                <td className="px-3 py-3">
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px] font-medium',
                      st.cls,
                    )}
                  >
                    {st.label}
                  </span>
                </td>
                <td className="px-3 py-3 text-xs text-muted-foreground">
                  {b.createdAt
                    ? new Date(b.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })
                    : ''}
                </td>
                <td className="px-3 py-3 pr-5 text-right">
                  <ChevronRight className="ml-auto size-4 text-muted-foreground" />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </Card>
  )
}
