import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Coins } from 'lucide-react'
import { getBonusById } from '@/lib/workspace-bonus.functions'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Avatar } from '@/components/ui/avatar'

type BonusDetail = Awaited<ReturnType<typeof getBonusById>>

export function BonusDetailModal({
  slug,
  bonusId,
  onClose,
}: {
  slug: string
  bonusId: string
  onClose: () => void
}) {
  const [data, setData] = useState<BonusDetail | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setData(null)
    setError(null)
    getBonusById({ data: { slug, bonusId } })
      .then((d) => {
        if (active) setData(d)
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : 'Failed to load bonus')
      })
    return () => {
      active = false
    }
  }, [slug, bonusId])

  const recipientName = data
    ? data.recipientDisplayName || data.recipientName
    : ''
  const senderName = data ? data.senderDisplayName || data.senderName : ''
  const subtitle = data
    ? [data.recipientJobTitle, data.recipientDepartment].filter(Boolean).join(' · ')
    : ''

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent onClose={onClose} className="max-w-md">
        {error ? (
          <div className="py-8 text-center text-sm text-red-600">{error}</div>
        ) : !data ? (
          <div className="flex flex-col items-center gap-3 py-10">
            <div className="size-20 animate-pulse rounded-full bg-muted" />
            <div className="h-4 w-32 animate-pulse rounded bg-muted" />
            <div className="h-3 w-24 animate-pulse rounded bg-muted" />
          </div>
        ) : (
          <div>
            <div className="text-center">
              <Avatar
                src={data.recipientImage}
                name={recipientName}
                size="xl"
                className="mx-auto"
              />
              <DialogTitle className="mt-3 font-heading text-xl font-normal">
                {recipientName}
              </DialogTitle>
              {subtitle && (
                <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
              )}
              <div className="mx-auto mt-4 max-w-xs rounded-xl border border-border bg-card p-4">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3.5 py-1 font-heading text-lg text-amber-700">
                  <Coins className="size-4" />
                  {data.points} pts
                </span>
                <p className="mt-2.5 text-sm text-foreground">
                  received from{' '}
                  <span className="font-semibold">{senderName}</span>
                </p>
              </div>
            </div>

            {data.reason && (
              <blockquote className="mt-5 rounded-r-lg border-l-[3px] border-amber-500 bg-muted/40 px-4 py-3 text-sm leading-relaxed text-foreground">
                “{data.reason}”
              </blockquote>
            )}

            <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {data.createdAt
                  ? new Date(data.createdAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })
                  : ''}
              </span>
              {data.nodId && (
                <Link
                  to="/workspace/$slug/feed/$postId"
                  params={{ slug, postId: data.nodId }}
                  className="font-medium text-brand hover:underline"
                >
                  View in feed →
                </Link>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
