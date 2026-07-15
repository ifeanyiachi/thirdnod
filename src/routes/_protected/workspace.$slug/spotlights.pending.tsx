import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Star, CheckCircle2, XCircle, Clock, Users, Coins } from 'lucide-react'
import { getPendingSpotlights, handleSpotlightApproval } from '@/lib/workspace-spotlight.functions'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/workspace/page-header'
import { EmptyState } from '@/components/workspace/empty-state'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/spotlights/pending',
)({
  loader: async ({ params }) => {
    return getPendingSpotlights({ data: { slug: params.slug } })
  },
  component: SpotlightsPendingPage,
})

type PendingSpotlight = Awaited<ReturnType<typeof getPendingSpotlights>>[number]

function SpotlightsPendingPage() {
  const initialSpotlights = Route.useLoaderData()
  const { slug } = Route.useParams()
  const [spotlights, setSpotlights] = useState(initialSpotlights)

  function handleDecided(id: string) {
    setSpotlights((prev) => prev.filter((s) => s.id !== id))
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl px-6 py-8 sm:px-8">
        <PageHeader
          title="Pending Spotlights"
          subtitle="Review and approve spotlight recognitions submitted by managers"
          className="mb-8"
        />

        {spotlights.length === 0 ? (
          <EmptyState
            icon={Star}
            title="No pending spotlights"
            description="All spotlight submissions have been reviewed."
          />
        ) : (
          <div className="space-y-4">
            {spotlights.map((s) => (
              <ApprovalCard
                key={s.id}
                spotlight={s}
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

function ApprovalCard({
  spotlight,
  slug,
  onDecided,
}: {
  spotlight: PendingSpotlight
  slug: string
  onDecided: (id: string) => void
}) {
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectNote, setRejectNote] = useState('')
  const [loading, setLoading] = useState<'approve' | 'reject' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const preview = spotlight.messageBody
    ? spotlight.messageBody.replace(/<[^>]*>/g, '').slice(0, 200)
    : ''

  async function handleAction(action: 'approve' | 'reject') {
    setLoading(action)
    setError(null)
    try {
      await handleSpotlightApproval({
        data: {
          slug,
          spotlightId: spotlight.id,
          action,
          note: action === 'reject' ? rejectNote.trim() || undefined : undefined,
        },
      })
      onDecided(spotlight.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(null)
    }
  }

  return (
    <Card className="overflow-hidden p-0">
      {spotlight.mediaUrl && (
        <img
          src={spotlight.mediaUrl}
          alt=""
          className="aspect-[3/1] w-full object-cover"
        />
      )}
      <div className="p-5">
        {/* Creator info */}
        <div className="mb-3 flex items-center gap-3">
          <Avatar
            src={spotlight.senderImage}
            name={spotlight.senderDisplayName ?? spotlight.senderName ?? ''}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">
              {spotlight.senderDisplayName ?? spotlight.senderName}
            </p>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Clock className="size-3" />
              {spotlight.createdAt
                ? new Date(spotlight.createdAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })
                : 'Unknown date'}
            </div>
          </div>
        </div>

        {/* Summary */}
        {spotlight.summary && (
          <p className="mb-1 text-sm font-semibold text-foreground">
            {spotlight.summary}
          </p>
        )}

        {/* Message preview */}
        <p className="mb-3 text-sm leading-relaxed text-foreground/80">
          {preview}
          {preview.length >= 200 && '…'}
        </p>

        {/* Recipients */}
        {spotlight.recipients.length > 0 && (
          <div className="mb-3 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Users className="size-3.5" />
            <span>
              {spotlight.recipients.length} recipient
              {spotlight.recipients.length > 1 ? 's' : ''}:
            </span>
            <span className="font-medium text-foreground">
              {spotlight.recipients
                .slice(0, 3)
                .map((r) => r.recipientName)
                .join(', ')}
              {spotlight.recipients.length > 3 &&
                ` +${spotlight.recipients.length - 3} more`}
            </span>
          </div>
        )}

        {/* Points */}
        {spotlight.pointsPerRecipient != null && spotlight.pointsPerRecipient > 0 && (
          <div className="mb-3 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Coins className="size-3.5" />
            <span>
              {spotlight.pointsPerRecipient} pts
              {spotlight.pointsDistributionMode === 'split'
                ? ` split among ${spotlight.recipients.length}`
                : spotlight.recipients.length > 1
                  ? ' each'
                  : ''}
            </span>
          </div>
        )}

        {/* Scheduled */}
        {spotlight.scheduledAt && (
          <div className="mb-3 flex items-center gap-1.5 text-xs text-amber-600">
            <Clock className="size-3.5" />
            Scheduled for{' '}
            {new Date(spotlight.scheduledAt).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            })}
          </div>
        )}

        {/* Error */}
        {error && (
          <p className="mb-3 rounded bg-destructive/10 px-2 py-1.5 text-xs text-destructive">
            {error}
          </p>
        )}

        {/* Actions */}
        {rejectOpen ? (
          <div className="space-y-2">
            <textarea
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="Reason for returning (optional)…"
              rows={2}
              maxLength={500}
              className="w-full resize-none rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="destructive"
                onClick={() => handleAction('reject')}
                disabled={loading !== null}
                className="gap-1"
              >
                <XCircle className="size-3.5" />
                {loading === 'reject' ? 'Returning…' : 'Confirm Return'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setRejectOpen(false)
                  setRejectNote('')
                }}
                disabled={loading !== null}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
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
              onClick={() => setRejectOpen(true)}
              disabled={loading !== null}
              className="gap-1 text-destructive hover:text-destructive"
            >
              <XCircle className="size-3.5" />
              Return
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}
