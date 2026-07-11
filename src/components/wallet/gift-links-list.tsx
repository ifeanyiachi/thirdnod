import { useState } from 'react'
import {
  Check,
  Copy,
  Gift,
} from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { cn, formatPrice, formatRelativeDate } from '@/lib/utils'

type GiftLink = {
  id: string
  token: string
  status: string
  expiresAt: string | Date | null
  claimedAt: string | Date | null
  createdAt: string | Date | null
  orderTotal: string
  currencyCode: string
  claimedByName: string | null
}

const STATUS_CONFIG: Record<
  string,
  { label: string; color: string; bgColor: string }
> = {
  pending: {
    label: 'Pending',
    color: 'text-amber-600',
    bgColor: 'bg-amber-50',
  },
  claimed: {
    label: 'Claimed',
    color: 'text-emerald-600',
    bgColor: 'bg-emerald-50',
  },
  expired: {
    label: 'Expired',
    color: 'text-muted-foreground',
    bgColor: 'bg-muted',
  },
  cancelled: {
    label: 'Cancelled',
    color: 'text-red-600',
    bgColor: 'bg-red-50',
  },
}

export function GiftLinksList({
  links,
  total,
  page,
  pageSize,
  loading,
  onPageChange,
}: {
  links: GiftLink[]
  total: number
  page: number
  pageSize: number
  loading?: boolean
  onPageChange: (page: number) => void
}) {
  const totalPages = Math.ceil(total / pageSize)

  if (links.length === 0 && !loading) {
    return (
      <div className="flex flex-col items-center gap-2 py-12 text-center">
        <Gift className="size-8 text-muted-foreground/30" />
        <p className="text-sm text-muted-foreground">No gift links sent yet</p>
      </div>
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
          <GiftLinkRow key={link.id} link={link} />
        ))}

      {totalPages > 1 && (
        <div className="mt-3 flex items-center justify-between border-t border-border px-3 pt-3">
          <p className="text-xs text-muted-foreground">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              className="rounded px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
              className="rounded px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function GiftLinkRow({ link }: { link: GiftLink }) {
  const [copied, setCopied] = useState(false)
  const status = STATUS_CONFIG[link.status] ?? STATUS_CONFIG.pending!

  const handleCopy = () => {
    const url = `${window.location.origin}/gift/claim/${link.token}`
    navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/50">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-brand">
        <Gift className="size-3.5" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium text-foreground">
            {formatPrice(link.orderTotal, link.currencyCode)}
          </p>
          <span
            className={cn(
              'inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-medium',
              status.bgColor,
              status.color,
            )}
          >
            {status.label}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          {link.status === 'claimed' && link.claimedByName
            ? `Claimed by ${link.claimedByName}`
            : link.status === 'pending' && link.expiresAt
              ? `Expires ${new Date(link.expiresAt).toLocaleDateString()}`
              : formatRelativeDate(link.createdAt)}
        </p>
      </div>

      {link.status === 'pending' && (
        <button
          type="button"
          onClick={handleCopy}
          className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          title="Copy gift link"
        >
          {copied ? (
            <Check className="size-3.5 text-emerald-500" />
          ) : (
            <Copy className="size-3.5" />
          )}
        </button>
      )}
    </div>
  )
}
