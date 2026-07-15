import { useState } from 'react'
import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { Star, Users, Coins, Pin, ArrowLeft, RotateCcw } from 'lucide-react'
import {
  getSpotlightById,
  resubmitSpotlight,
} from '@/lib/workspace-spotlight.functions'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/spotlights/$spotlightId',
)({
  loader: async ({ params }) => {
    return getSpotlightById({
      data: { slug: params.slug, spotlightId: params.spotlightId },
    })
  },
  component: SpotlightDetailPage,
})

function SpotlightDetailPage() {
  const spotlight = Route.useLoaderData()
  const { slug } = Route.useParams()
  const { user } = Route.useRouteContext()
  const router = useRouter()
  const [resubmitting, setResubmitting] = useState(false)

  const isPinned =
    spotlight.pinnedUntil && new Date(spotlight.pinnedUntil) > new Date()
  const isOwnRejected =
    spotlight.approvalStatus === 'rejected' &&
    spotlight.senderId === user.id

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-2xl px-6 py-8 sm:px-8">
        <Link
          to="/workspace/$slug/feed"
          params={{ slug }}
          className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Back to feed
        </Link>

        <Card className="overflow-hidden p-0">
          {/* Hero image */}
          {spotlight.mediaUrl && (
            <img
              src={spotlight.mediaUrl}
              alt={spotlight.summary ? `Spotlight: ${spotlight.summary}` : 'Spotlight hero image'}
              className="aspect-video w-full object-cover"
            />
          )}

          <div className="p-6">
            {/* Badges */}
            <div className="mb-4 flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-brand">
                <Star className="size-3 fill-current" />
                Spotlight
              </span>
              {isPinned && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-medium text-brand">
                  <Pin className="size-2.5" />
                  Pinned
                </span>
              )}
              {spotlight.status === 'draft' && (
                <Badge variant="secondary">Draft</Badge>
              )}
              {spotlight.approvalStatus === 'pending' && (
                <Badge variant="secondary">Pending Approval</Badge>
              )}
              {spotlight.approvalStatus === 'rejected' && (
                <Badge variant="destructive">Returned</Badge>
              )}
            </div>

            {/* Sender */}
            <div className="mb-4 flex items-center gap-3">
              <Avatar
                src={spotlight.senderImage}
                name={spotlight.senderDisplayName ?? spotlight.senderName ?? ''}
                size="lg"
              />
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {spotlight.senderDisplayName ?? spotlight.senderName}
                </p>
                <p className="text-xs text-muted-foreground">
                  {spotlight.publishedAt
                    ? new Date(spotlight.publishedAt).toLocaleDateString(
                        'en-US',
                        {
                          month: 'long',
                          day: 'numeric',
                          year: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        },
                      )
                    : spotlight.createdAt
                      ? `Created ${new Date(spotlight.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
                      : ''}
                </p>
              </div>
            </div>

            {/* Summary */}
            {spotlight.summary && (
              <h1 className="mb-3 font-heading text-lg font-normal text-foreground">
                {spotlight.summary}
              </h1>
            )}

            {/* Message body */}
            <div className="mb-5 text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">
              {spotlight.messageBody.replace(/<[^>]*>/g, '')}
            </div>

            {/* Rejection note */}
            {spotlight.approvalStatus === 'rejected' &&
              spotlight.approvalNote && (
                <div className="mb-5 rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3">
                  <p className="text-xs font-medium text-destructive">
                    Returned for revision
                  </p>
                  <p className="mt-1 text-sm text-destructive/80">
                    {spotlight.approvalNote}
                  </p>
                </div>
              )}

            {/* Resubmit action for rejected spotlights */}
            {isOwnRejected && (
              <div className="mb-5">
                <Button
                  size="sm"
                  disabled={resubmitting}
                  onClick={async () => {
                    setResubmitting(true)
                    try {
                      await resubmitSpotlight({
                        data: { slug, spotlightId: spotlight.id },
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
            {spotlight.recipients.length > 0 && (
              <div className="mb-5">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Users className="size-3.5" />
                  Recognizing
                </div>
                <div className="flex flex-wrap gap-2">
                  {spotlight.recipients.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center gap-2 rounded-full bg-muted/50 py-1 pl-1 pr-3"
                    >
                      <Avatar
                        src={r.userImage}
                        name={r.recipientName}
                        size="sm"
                      />
                      <span className="text-sm font-medium text-foreground">
                        {r.recipientName}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Value tags */}
            {spotlight.valueTags.length > 0 && (
              <div className="mb-5 flex flex-wrap gap-1.5">
                {spotlight.valueTags.map((v) => (
                  <Badge key={v.id} variant="brand" shape="pill">
                    {v.emoji && <span>{v.emoji}</span>}
                    {v.name}
                  </Badge>
                ))}
              </div>
            )}

            {/* Points */}
            {spotlight.pointsPerRecipient != null &&
              spotlight.pointsPerRecipient > 0 && (
                <div className="mb-5 inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700">
                  <Coins className="size-3.5" />
                  {spotlight.pointsDistributionMode === 'split' &&
                  spotlight.recipients.length > 1
                    ? `${spotlight.pointsPerRecipient} pts split among ${spotlight.recipients.length}`
                    : spotlight.recipients.length > 1
                      ? `${spotlight.pointsPerRecipient} pts each`
                      : `${spotlight.pointsPerRecipient} pts`}
                </div>
              )}

            {/* Reactions */}
            {spotlight.reactions.length > 0 && (
              <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                {spotlight.reactions.map((r) => (
                  <span
                    key={r.emoji}
                    className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs"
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
