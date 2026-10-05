import { useEffect, useState } from 'react'
import { Eye, Heart } from 'lucide-react'
import { getGroupNodPreview } from '@/lib/group-publish.functions'
import { backdropTone, PANEL } from '@/lib/group-reveal'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Avatar } from '@/components/ui/avatar'
import { GroupCover, useCoverFont } from './group-cover'
import { cn } from '@/lib/utils'

type PreviewData = NonNullable<Awaited<ReturnType<typeof getGroupNodPreview>>>
type PreviewCard = PreviewData['cards'][number]

function rgba([r, g, b]: readonly number[], alpha: number) {
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/** Organizer-only preview of the cover and cards that would be sent today. */
export function GroupCardPreview({
  groupId,
  open,
  onOpenChange,
}: {
  groupId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [data, setData] = useState<PreviewData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    setError(null)
    getGroupNodPreview({ data: groupId })
      .then((next) => {
        if (cancelled) return
        if (!next) {
          setError('This preview is no longer available.')
          return
        }
        setData(next)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the preview')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [groupId, open])

  const name = data?.recipientName?.trim() || 'someone special'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[92dvh] max-w-5xl overflow-y-auto rounded-[28px] bg-[var(--gather-surface)] p-0"
        onClose={() => onOpenChange(false)}
      >
        <div className="gathering-surface min-h-full rounded-[28px] p-5 sm:p-8" data-occasion={data?.occasion ?? undefined}>
          <DialogHeader className="pr-8">
            <DialogTitle className="flex items-center gap-2 text-[var(--gather-ink)]">
              <Eye className="size-4 text-[var(--gather-accent)]" />
              Preview {name}’s card
            </DialogTitle>
            <DialogDescription className="text-[var(--gather-ink-soft)]">
              This is what the recipient will see when you send it. Only approved signed cards are included.
            </DialogDescription>
          </DialogHeader>

          {loading && <PreviewMessage>Loading the latest cards…</PreviewMessage>}
          {error && <PreviewMessage>{error}</PreviewMessage>}
          {!loading && !error && data && (
            <div className="mt-6 space-y-8">
              <div className="mx-auto w-full max-w-sm">
                <GroupCover
                  occasion={data.occasion}
                  cover={data.cover}
                  recipientName={data.recipientName ?? ''}
                  title={data.group.title}
                  line={data.group.description}
                  giftTag={data.collectiveGift?.name}
                  className="py-10 shadow-[0_18px_42px_rgba(60,20,10,0.14)]"
                />
                <p className="mt-3 text-center text-xs text-[var(--gather-ink-soft)]">
                  {data.cards.length === 0
                    ? 'No signed cards yet'
                    : `${data.cards.length} signed card${data.cards.length === 1 ? '' : 's'} ready to send`}
                </p>
              </div>

              {data.cards.length > 0 ? (
                <section aria-labelledby="preview-cards-heading">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 id="preview-cards-heading" className="font-heading text-xl font-normal text-[var(--gather-ink)]">
                      The cards
                    </h2>
                    <span className="rounded-full bg-[var(--gather-accent)]/10 px-3 py-1 text-[11px] font-medium text-[var(--gather-accent)]">
                      Draft preview
                    </span>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    {data.cards.map((card) => <PreviewCard key={card.nodId} card={card} />)}
                  </div>
                </section>
              ) : (
                <div className="rounded-2xl border border-dashed border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/60 px-6 py-10 text-center">
                  <Heart className="mx-auto size-5 text-[var(--gather-accent)]" />
                  <p className="mt-3 font-heading text-lg text-[var(--gather-ink)]">Your card is waiting for its first signature</p>
                  <p className="mt-1 text-sm text-[var(--gather-ink-soft)]">Invite someone or sign it yourself to see the message here.</p>
                </div>
              )}

              <p className="text-center text-xs text-[var(--gather-ink-soft)]">
                Pending or unapproved cards will stay out of the sent card until they’re approved.
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function PreviewMessage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-48 items-center justify-center px-6 text-center text-sm text-[var(--gather-ink-soft)]">
      {children}
    </div>
  )
}

function PreviewCard({ card }: { card: PreviewCard }) {
  useCoverFont(card.font ?? null)

  const image = card.swatch?.previewUrl ?? card.background?.fileUrl ?? null
  const colorHex = card.background?.colorHex ?? null
  const tone = backdropTone(colorHex, !!image)
  const backdrop: React.CSSProperties = image
    ? { backgroundImage: `url(${image})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : colorHex
      ? { backgroundColor: colorHex }
      : { backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }
  const panel = PANEL[tone]

  return (
    <article
      className="relative overflow-hidden rounded-[22px] p-5 shadow-[0_16px_35px_rgba(60,20,10,0.16)] sm:p-6"
      style={backdrop}
      data-testid="preview-card"
    >
      {image && <div aria-hidden="true" className="absolute inset-0 bg-black/35" />}
      <div className="relative rounded-2xl p-5" style={{ backgroundColor: rgba(panel.bg, panel.alpha), color: rgba(panel.text, 1) }}>
        <div className="flex items-center gap-2.5">
          <Avatar
            src={card.avatarUrl}
            name={card.contributorName || 'A friend'}
            size="md"
            className="bg-[var(--gather-seat-dim)] [&_span]:text-[var(--gather-ink)]"
          />
          <p className={cn('text-xs font-bold uppercase tracking-wider', tone === 'pale' && 'text-[var(--gather-accent)]')}>
            From {card.contributorName || 'a friend'}
          </p>
        </div>
        <p
          className="mt-4 whitespace-pre-wrap break-words text-lg leading-relaxed"
          style={card.font ? { fontFamily: `'${card.font.familyName}', var(--font-sans, sans-serif)` } : undefined}
        >
          {card.messageBody}
        </p>
        {card.photoUrl && <img src={card.photoUrl} alt={`Photo from ${card.contributorName || 'a friend'}`} className="mt-5 max-h-64 w-full rounded-xl object-cover" />}
        {card.audioUrl && <audio controls src={card.audioUrl} className="mt-4 h-10 w-full" aria-label={`Voice note from ${card.contributorName || 'a friend'}`} />}
        {(card.gift || card.ownGiftNote) && (
          <div className="mt-4 flex flex-wrap gap-2">
            {card.gift && <span className="inline-flex max-w-full items-center gap-2 rounded-full bg-current/10 px-3 py-1.5 text-xs font-medium">🎁 {card.gift.name}</span>}
            {card.ownGiftNote && <span className="inline-flex max-w-full items-center rounded-full bg-current/10 px-3 py-1.5 text-xs font-medium">🎁 {card.ownGiftNote}</span>}
          </div>
        )}
      </div>
    </article>
  )
}
