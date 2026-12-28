import { useState } from 'react'
import { Gift, Send } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { EmptyState } from '@/components/workspace/empty-state'
import { cn, formatPrice, formatRelativeDate } from '@/lib/utils'
import { Button } from '@/components/ui/app-button'
import { GiftShare } from '@/components/gifts/gift-share'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { SenderGift } from '@/lib/services/sender-gift'

type GiftLink = SenderGift & {
  claimedAt: string | Date | null
  createdAt: string | Date | null
  orderTotal: string
  currencyCode: string
}

const STATUS_CONFIG: Record<
  string,
  { label: string; color: string; bgColor: string }
> = {
  pending: {
    label: 'Pending',
    color: 'text-warning-strong',
    bgColor: 'bg-warning-soft',
  },
  claimed: {
    label: 'Claimed',
    color: 'text-success-strong',
    bgColor: 'bg-success-soft',
  },
  expired: {
    label: 'Expired',
    color: 'text-muted-foreground',
    bgColor: 'bg-muted',
  },
  cancelled: {
    label: 'Cancelled',
    color: 'text-destructive-strong',
    bgColor: 'bg-destructive-soft',
  },
}

export function GiftLinksList({
  links,
  total,
  page,
  pageSize,
  loading,
  onPageChange,
  onPasswordChange,
}: {
  links: GiftLink[]
  total: number
  page: number
  pageSize: number
  loading?: boolean
  onPageChange: (page: number) => void
  onPasswordChange: (id: string, password: string) => void
}) {
  const totalPages = Math.ceil(total / pageSize)

  if (links.length === 0 && !loading) {
    return (
      <EmptyState icon={Gift} title="No gift links sent yet" />
    )
  }

  return (
    <div className="flex flex-col gap-1">
      {loading && (
        <div className="flex items-center justify-center py-8">
          <Spinner className="text-muted-foreground" />
        </div>
      )}

      {!loading &&
        links.map((link) => (
          <GiftLinkRow key={link.id} link={link} onPasswordChange={(password) => onPasswordChange(link.id, password)} />
        ))}

      {totalPages > 1 && (
        <div className="mt-3 flex items-center justify-between border-t border-border px-3 pt-3">
          <p className="text-caption text-muted-foreground">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function GiftLinkRow({ link, onPasswordChange }: { link: GiftLink; onPasswordChange: (password: string) => void }) {
  const [sharing, setSharing] = useState(false)
  const status = STATUS_CONFIG[link.status] ?? STATUS_CONFIG.pending!

  return (
    <div className="flex flex-wrap items-center gap-x-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/50">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-brand-strong">
        <Gift className="size-3.5" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-body font-medium text-foreground">
            {formatPrice(link.orderTotal, link.currencyCode)}
          </p>
          <span
            className={cn(
              'inline-flex rounded-full px-1.5 py-0.5 text-micro font-medium',
              status.bgColor,
              status.color,
            )}
          >
            {status.label}
          </span>
        </div>
        <p className="text-caption text-muted-foreground">
          {link.status === 'claimed' && link.claimedByName
            ? `Claimed by ${link.claimedByName}`
            : link.status === 'pending' && link.expiresAt
              ? `Expires ${new Date(link.expiresAt).toLocaleDateString()}`
              : formatRelativeDate(link.createdAt)}
        </p>
      </div>

      {link.status === 'pending' && (
        // On phones it goes on its own line, so it doesn't squeeze the amount.
        <div className="max-sm:order-last max-sm:basis-full max-sm:pl-7">
          <Button variant="ghost" size="sm" onClick={() => setSharing(true)}>
            <Send />
            Link and password
          </Button>
        </div>
      )}

      {sharing && (
        <Dialog open onOpenChange={() => setSharing(false)}>
          <DialogContent onClose={() => setSharing(false)}>
            <DialogHeader className="mb-4">
              <DialogTitle>{formatPrice(link.orderTotal, link.currencyCode)} gift</DialogTitle>
              <DialogDescription>Expires {new Date(link.expiresAt).toLocaleDateString()}</DialogDescription>
            </DialogHeader>
            <GiftShare gift={link} onNewPassword={onPasswordChange} />
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
