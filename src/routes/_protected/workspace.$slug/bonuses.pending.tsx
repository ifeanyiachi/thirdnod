import { createFileRoute, redirect } from '@tanstack/react-router'
import { useState } from 'react'
import { Zap, CheckCircle2, XCircle, Clock } from 'lucide-react'
import { effectiveRole, hasPermission } from '@/lib/permissions'
import type { StoredWorkspaceRole } from '@/lib/permissions'
import { getPendingBonuses, handleBonusApproval } from '@/lib/workspace-bonus.functions'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/workspace/page-header'
import { EmptyState } from '@/components/workspace/empty-state'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/bonuses/pending',
)({
  beforeLoad: ({ context }) => {
    const role = effectiveRole(context.member.role as StoredWorkspaceRole, context.isOwner)
    if (!hasPermission(role, 'bonuses.pending')) {
      throw redirect({ to: `/workspace/${context.workspace.slug}/dashboard` as '/' })
    }
  },
  loader: async ({ params }) => {
    return getPendingBonuses({ data: { slug: params.slug } })
  },
  component: BonusesPendingPage,
})

type PendingBonus = Awaited<ReturnType<typeof getPendingBonuses>>[number]

function BonusesPendingPage() {
  const initialBonuses = Route.useLoaderData()
  const { slug } = Route.useParams()
  const [bonuses, setBonuses] = useState(initialBonuses)

  function handleDecided(id: string) {
    setBonuses((prev) => prev.filter((b) => b.id !== id))
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl px-6 py-8 sm:px-8">
        <PageHeader
          title="Pending Bonuses"
          subtitle="Review bonuses that exceed the auto-approve threshold"
          className="mb-8"
        />

        {bonuses.length === 0 ? (
          <EmptyState
            icon={Zap}
            title="No pending bonuses"
            description="All bonus submissions have been reviewed."
          />
        ) : (
          <div className="space-y-4">
            {bonuses.map((b) => (
              <BonusApprovalCard
                key={b.id}
                bonus={b}
                slug={slug}
                onDecided={handleDecided}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function BonusApprovalCard({
  bonus,
  slug,
  onDecided,
}: {
  bonus: PendingBonus
  slug: string
  onDecided: (id: string) => void
}) {
  const [loading, setLoading] = useState<'approve' | 'reject' | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleAction(action: 'approve' | 'reject') {
    setLoading(action)
    setError(null)
    try {
      await handleBonusApproval({ data: { slug, bonusId: bonus.id, action } })
      onDecided(bonus.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(null)
    }
  }

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-caption font-semibold text-warning-strong">
              <Zap className="size-3 fill-current" />
              {bonus.points} pts
            </span>
            <span className="text-caption text-muted-foreground">
              <Clock className="mr-0.5 inline size-3" />
              {bonus.createdAt
                ? new Date(bonus.createdAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })
                : 'Unknown'}
            </span>
          </div>

          <div className="mt-2 flex items-center gap-1 text-body">
            <span className="font-medium text-foreground">{bonus.senderName}</span>
            <span className="text-muted-foreground">→</span>
            <span className="font-medium text-foreground">{bonus.recipientName}</span>
          </div>

          {bonus.reason && (
            <p className="mt-1.5 text-body leading-relaxed text-foreground/80">
              {bonus.reason}
            </p>
          )}
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded bg-destructive/10 px-2 py-1.5 text-caption text-destructive">
          {error}
        </p>
      )}

      <div className="mt-4 flex gap-2">
        <Button
          size="sm"
          onClick={() => handleAction('approve')}
          disabled={loading !== null}
          className="gap-1"
        >
          <CheckCircle2 className="size-3.5" />
          {loading === 'approve' ? 'Approving…' : 'Approve'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => handleAction('reject')}
          disabled={loading !== null}
          className="gap-1 text-destructive hover:text-destructive"
        >
          <XCircle className="size-3.5" />
          {loading === 'reject' ? 'Rejecting…' : 'Reject'}
        </Button>
      </div>
    </Card>
  )
}
