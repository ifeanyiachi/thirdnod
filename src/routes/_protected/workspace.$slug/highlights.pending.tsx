import { createFileRoute, redirect } from '@tanstack/react-router'
import { useState } from 'react'
import { Star, CheckCircle2, XCircle, Clock, Users, Coins } from 'lucide-react'
import { effectiveRole, hasPermission } from '@/lib/permissions'
import type { StoredWorkspaceRole } from '@/lib/permissions'
import { getPendingHighlights, handleHighlightApproval } from '@/lib/workspace-highlight.functions'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/workspace/page-header'
import { EmptyState } from '@/components/workspace/empty-state'
import { Textarea } from '@/components/ui/textarea'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/highlights/pending',
)({
  beforeLoad: ({ context }) => {
    const role = effectiveRole(context.member.role as StoredWorkspaceRole, context.isOwner)
    if (!hasPermission(role, 'highlights.pending')) {
      throw redirect({ to: `/workspace/${context.workspace.slug}/dashboard` as '/' })
    }
  },
  loader: async ({ params }) => {
    return getPendingHighlights({ data: { slug: params.slug } })
  },
  component: HighlightsPendingPage,
})

type PendingHighlight = Awaited<ReturnType<typeof getPendingHighlights>>[number]

function HighlightsPendingPage() {
  const initialHighlights = Route.useLoaderData()
  const { slug } = Route.useParams()
  const [highlights, setHighlights] = useState(initialHighlights)

  function handleDecided(id: string) {
    setHighlights((prev) => prev.filter((s) => s.id !== id))
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl px-6 py-8 sm:px-8">
        <PageHeader
          title="Pending Highlights"
          subtitle="Review and approve highlight recognitions submitted by managers"
          className="mb-8"
        />

        {highlights.length === 0 ? (
          <EmptyState
            icon={Star}
            title="No pending highlights"
            description="All highlight submissions have been reviewed."
          />
        ) : (
          <div className="space-y-4">
            {highlights.map((s) => (
              <ApprovalCard
                key={s.id}
                highlight={s}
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
  highlight,
  slug,
  onDecided,
}: {
  highlight: PendingHighlight
  slug: string
  onDecided: (id: string) => void
}) {
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectNote, setRejectNote] = useState('')
  const [loading, setLoading] = useState<'approve' | 'reject' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const preview = highlight.messageBody
    ? highlight.messageBody.replace(/<[^>]*>/g, '').slice(0, 200)
    : ''

  async function handleAction(action: 'approve' | 'reject') {
    setLoading(action)
    setError(null)
    try {
      await handleHighlightApproval({
        data: {
          slug,
          highlightId: highlight.id,
          action,
          note: action === 'reject' ? rejectNote.trim() || undefined : undefined,
        },
      })
      onDecided(highlight.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(null)
    }
  }

  return (
    <Card className="overflow-hidden p-0">
      {highlight.mediaUrl && (
        <img
          src={highlight.mediaUrl}
          alt=""
          className="aspect-[3/1] w-full object-cover"
        />
      )}
      <div className="p-5">
        {/* Creator info */}
        <div className="mb-3 flex items-center gap-3">
          <Avatar
            src={highlight.senderImage}
            name={highlight.senderDisplayName ?? highlight.senderName ?? ''}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-semibold text-foreground">
              {highlight.senderDisplayName ?? highlight.senderName}
            </p>
            <div className="flex items-center gap-2 text-caption text-muted-foreground">
              <Clock className="size-3" />
              {highlight.createdAt
                ? new Date(highlight.createdAt).toLocaleDateString('en-US', {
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
        {highlight.summary && (
          <p className="mb-1 text-body font-semibold text-foreground">
            {highlight.summary}
          </p>
        )}

        {/* Message preview */}
        <p className="mb-3 text-body leading-relaxed text-foreground/80">
          {preview}
          {preview.length >= 200 && '…'}
        </p>

        {/* Recipients */}
        {highlight.recipients.length > 0 && (
          <div className="mb-3 flex items-center gap-1.5 text-caption text-muted-foreground">
            <Users className="size-3.5" />
            <span>
              {highlight.recipients.length} recipient
              {highlight.recipients.length > 1 ? 's' : ''}:
            </span>
            <span className="font-medium text-foreground">
              {highlight.recipients
                .slice(0, 3)
                .map((r) => r.recipientName)
                .join(', ')}
              {highlight.recipients.length > 3 &&
                ` +${highlight.recipients.length - 3} more`}
            </span>
          </div>
        )}

        {/* Points */}
        {highlight.pointsPerRecipient != null && highlight.pointsPerRecipient > 0 && (
          <div className="mb-3 flex items-center gap-1.5 text-caption text-muted-foreground">
            <Coins className="size-3.5" />
            <span>
              {highlight.pointsPerRecipient} pts
              {highlight.pointsDistributionMode === 'split'
                ? ` split among ${highlight.recipients.length}`
                : highlight.recipients.length > 1
                  ? ' each'
                  : ''}
            </span>
          </div>
        )}

        {/* Scheduled */}
        {highlight.scheduledAt && (
          <div className="mb-3 flex items-center gap-1.5 text-caption text-warning-strong">
            <Clock className="size-3.5" />
            Scheduled for{' '}
            {new Date(highlight.scheduledAt).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            })}
          </div>
        )}

        {/* Error */}
        {error && (
          <p className="mb-3 rounded bg-destructive/10 px-2 py-1.5 text-caption text-destructive">
            {error}
          </p>
        )}

        {/* Actions */}
        {rejectOpen ? (
          <div className="space-y-2">
            <Textarea
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="Reason for returning (optional)…"
              rows={2}
              maxLength={500}
              className="resize-none"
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
