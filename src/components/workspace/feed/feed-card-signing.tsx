import { ExternalLink, PenLine } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { getThemeForEvent, getOccasionIcon } from './card-themes'
import type { FeedPost } from './feed-card'

type CardSigningMetadata = {
  cardEventId?: string
  occasionType?: string
  title?: string
  cardTheme?: string
  recipientCount?: number
  signatureCount?: number
  cardAccessToken?: string
}

export function FeedCardSigning({
  post,
  workspaceSlug: _workspaceSlug,
}: {
  post: FeedPost
  workspaceSlug?: string
}) {
  const meta = (post.metadata ?? {}) as CardSigningMetadata
  const occasionType = meta.occasionType ?? 'custom'
  const OccasionIcon = getOccasionIcon(occasionType)
  const theme = getThemeForEvent(meta.cardTheme)
  const sigCount = meta.signatureCount ?? 0
  const cardToken = meta.cardAccessToken

  const recipientAvatars = post.recipients.slice(0, 5)
  const extraRecipients = post.recipients.length - recipientAvatars.length

  const recipientNames = post.recipients.map((r) => r.name)
  const recipientLabel =
    recipientNames.length <= 2
      ? recipientNames.join(' & ')
      : `${recipientNames.slice(0, 2).join(', ')} +${recipientNames.length - 2}`

  return (
    <>
      {/* Card signing badge */}
      <div className="-mx-4 -mt-3 mb-3 border-l-4 border-l-brand/40 px-4 pt-3 sm:-mx-5 sm:px-5">
        <div className="mb-2 flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-brand">
            <OccasionIcon className="size-3" />
            Card
          </span>
        </div>
      </div>

      {/* Card preview thumbnail */}
      <div className="overflow-hidden rounded-xl border border-border shadow-sm">
        <div className={cn('bg-gradient-to-b px-4 py-4 text-center', theme.headerGradient)}>
          <div className={cn('mx-auto mb-2 flex size-8 items-center justify-center rounded-full', theme.iconBg)}>
            <OccasionIcon className="size-4" />
          </div>
          <p className={cn('font-heading text-sm font-semibold text-foreground', theme.fontClass)}>
            {meta.title ?? post.messageBody}
          </p>
        </div>

        <div className={cn('px-4 py-3', theme.cardBg)}>
          {/* Recipients */}
          <div className="flex items-center justify-center gap-1">
            {recipientAvatars.map((r) => (
              <Avatar key={r.id} src={r.avatarUrl} name={r.name} size="xs" />
            ))}
            {extraRecipients > 0 && (
              <span className="flex size-6 items-center justify-center rounded-full bg-muted text-[10px] font-medium text-muted-foreground">
                +{extraRecipients}
              </span>
            )}
          </div>
          <p className="mt-1 text-center text-[11px] text-muted-foreground">
            For {recipientLabel}
          </p>
          <p className="mt-1 text-center text-[11px] text-muted-foreground">
            <PenLine className="mr-0.5 inline size-3" />
            {sigCount} {sigCount === 1 ? 'signature' : 'signatures'}
          </p>
        </div>
      </div>

      {/* View card button */}
      {cardToken && (
        <div className="mt-2">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 text-xs"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              window.open(`/card/${cardToken}`, '_blank')
            }}
          >
            <ExternalLink className="size-3" />
            View Card
          </Button>
        </div>
      )}
    </>
  )
}
