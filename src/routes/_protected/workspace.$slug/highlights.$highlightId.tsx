import { useState } from 'react'
import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { Star, Users, Coins, Pin, ArrowLeft, RotateCcw } from 'lucide-react'
import { formatShortDate } from '@/lib/utils'
import {
  getHighlightById,
  resubmitHighlight,
} from '@/lib/workspace-highlight.functions'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/highlights/$highlightId',
)({
  loader: async ({ params }) => {
    return getHighlightById({
      data: { slug: params.slug, highlightId: params.highlightId },
    })
  },
  component: HighlightDetailPage,
})

function HighlightDetailPage() {
  const highlight = Route.useLoaderData()
  const { slug } = Route.useParams()
  const { user } = Route.useRouteContext()
  const router = useRouter()
  const [resubmitting, setResubmitting] = useState(false)

  const isPinned =
    highlight.pinnedUntil && new Date(highlight.pinnedUntil) > new Date()
  const isOwnRejected =
    highlight.approvalStatus === 'rejected' &&
    highlight.senderId === user.id

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-2xl px-6 py-8 sm:px-8">
        <Link
          to="/workspace/$slug/feed"
          params={{ slug }}
          className="mb-6 inline-flex items-center gap-1.5 text-caption font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Back to feed
        </Link>

        <Card className="overflow-hidden p-0">
          {/* Hero image */}
          {highlight.mediaUrl && (
            <img
              src={highlight.mediaUrl}
              alt={highlight.summary ? `Highlight: ${highlight.summary}` : 'Highlight hero image'}
              className="aspect-video w-full object-cover"
            />
          )}

          <div className="p-6">
            {/* Badges */}
            <div className="mb-4 flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1 text-eyebrow uppercase text-brand-strong">
                <Star className="size-3 fill-current" />
                Highlight
              </span>
              {isPinned && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2 py-0.5 text-micro font-medium text-brand-strong">
                  <Pin className="size-2.5" />
                  Pinned
                </span>
              )}
              {highlight.status === 'draft' && (
                <Badge variant="secondary">Draft</Badge>
              )}
              {highlight.approvalStatus === 'pending' && (
                <Badge variant="secondary">Pending Approval</Badge>
              )}
              {highlight.approvalStatus === 'rejected' && (
                <Badge variant="destructive">Returned</Badge>
              )}
            </div>

            {/* Sender */}
            <div className="mb-4 flex items-center gap-3">
              <Avatar
                src={highlight.senderImage}
                name={highlight.senderDisplayName ?? highlight.senderName ?? ''}
                size="lg"
              />
              <div>
                <p className="text-body font-semibold text-foreground">
                  {highlight.senderDisplayName ?? highlight.senderName}
                </p>
                <p className="text-caption text-muted-foreground">
                  {highlight.publishedAt
                    ? new Date(highlight.publishedAt).toLocaleDateString(
                        'en-US',
                        {
                          month: 'long',
                          day: 'numeric',
                          year: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        },
                      )
                    : highlight.createdAt
                      ? `Created ${formatShortDate(highlight.createdAt)}`
                      : ''}
                </p>
              </div>
            </div>

            {/* Summary */}
            {highlight.summary && (
              <h1 className="mb-3 text-title-sm text-foreground">
                {highlight.summary}
              </h1>
            )}

            {/* Message body */}
            <div className="mb-5 text-body leading-relaxed text-foreground/90 whitespace-pre-wrap">
              {highlight.messageBody.replace(/<[^>]*>/g, '')}
            </div>

            {/* Rejection note */}
            {highlight.approvalStatus === 'rejected' &&
              highlight.approvalNote && (
                <div className="mb-5 rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3">
                  <p className="text-caption font-medium text-destructive">
                    Returned for revision
                  </p>
                  <p className="mt-1 text-body text-destructive/80">
                    {highlight.approvalNote}
                  </p>
                </div>
              )}

            {/* Resubmit action for rejected highlights */}
            {isOwnRejected && (
              <div className="mb-5">
                <Button
                  size="sm"
                  disabled={resubmitting}
                  onClick={async () => {
                    setResubmitting(true)
                    try {
                      await resubmitHighlight({
                        data: { slug, highlightId: highlight.id },
                      })
                      router.invalidate()
                    } catch {
                      setResubmitting(false)
                    }
                  }}
                  className="gap-1.5"
                >
                  <RotateCcw className="size-3.5" />
                  {resubmitting ? 'Resubmitting…' : 'Resubmit for Approval'}
                </Button>
              </div>
            )}

            {/* Recipients */}
            {highlight.recipients.length > 0 && (
              <div className="mb-5">
                <div className="mb-2 flex items-center gap-1.5 text-caption font-medium text-muted-foreground">
                  <Users className="size-3.5" />
                  Recognizing
                </div>
                <div className="flex flex-wrap gap-2">
                  {highlight.recipients.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center gap-2 rounded-full bg-muted/50 py-1 pl-1 pr-3"
                    >
                      <Avatar
                        src={r.userImage}
                        name={r.recipientName}
                        size="sm"
                      />
                      <span className="text-body font-medium text-foreground">
                        {r.recipientName}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Value tags */}
            {highlight.valueTags.length > 0 && (
              <div className="mb-5 flex flex-wrap gap-1.5">
                {highlight.valueTags.map((v) => (
                  <Badge key={v.id} variant="brand" shape="pill">
                    {v.emoji && <span>{v.emoji}</span>}
                    {v.name}
                  </Badge>
                ))}
              </div>
            )}

            {/* Points */}
            {highlight.pointsPerRecipient != null &&
              highlight.pointsPerRecipient > 0 && (
                <div className="mb-5 inline-flex items-center gap-1.5 rounded-lg bg-warning-soft px-3 py-1.5 text-caption font-medium text-warning-strong">
                  <Coins className="size-3.5" />
                  {highlight.pointsDistributionMode === 'split' &&
                  highlight.recipients.length > 1
                    ? `${highlight.pointsPerRecipient} pts split among ${highlight.recipients.length}`
                    : highlight.recipients.length > 1
                      ? `${highlight.pointsPerRecipient} pts each`
                      : `${highlight.pointsPerRecipient} pts`}
                </div>
              )}

            {/* Reactions */}
            {highlight.reactions.length > 0 && (
              <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                {highlight.reactions.map((r) => (
                  <span
                    key={r.emoji}
                    className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-caption"
                  >
                    {r.emoji}{' '}
                    <span className="font-medium tabular-nums text-muted-foreground">
                      {Number(r.count)}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}
