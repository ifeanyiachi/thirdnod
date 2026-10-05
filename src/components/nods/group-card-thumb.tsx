import { Check, Mic } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import { formatDuration } from '@/lib/group-checklist'
import { revealReactionLabel } from '@/lib/group-reveal'
import type { CardStyle } from '@/lib/services/group-card-style'
import { useCoverFont } from './group-cover'

/** The card's own backdrop, in the same order the reveal applies it. */
function cardBackground(style: CardStyle | null): React.CSSProperties {
  const image = style?.swatch?.previewUrl ?? style?.background?.fileUrl
  if (image) return { backgroundImage: `url(${image})`, backgroundSize: 'cover', backgroundPosition: 'center' }
  if (style?.background?.colorHex) return { backgroundColor: style.background.colorHex }
  return { backgroundImage: 'linear-gradient(to bottom, var(--gather-surface-2), var(--gather-seat-dim))' }
}

/**
 * A signed card on the organizer's dashboard (U3): the contributor's chosen
 * background and font, with the message on a panel so it reads on any backdrop.
 */
export function GroupCardThumb({
  name,
  excerpt,
  style,
  voiceSecs,
  giftNote,
  reactions,
  isYou,
  needsApproval,
  approving,
  onApprove,
}: {
  name: string
  excerpt: string | null
  style: CardStyle | null
  /** Null when the card has no voice note. */
  voiceSecs: number | null
  /** "Everyone brings their own": what they promised, if not from the shop. */
  giftNote?: string | null
  /** What the recipient left on it, once sent. */
  reactions?: { emoji: string; count: number }[]
  isYou?: boolean
  needsApproval?: boolean
  approving?: boolean
  onApprove?: () => void
}) {
  useCoverFont(style?.font ?? null)

  return (
    <article
      className="relative flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-xl border border-[var(--gather-seat-dim)] p-2"
      style={cardBackground(style)}
      data-testid="card-thumb"
    >
      {needsApproval && (
        <span className="absolute left-2 top-2 rounded-full bg-[var(--gather-card)] px-2 py-0.5 text-[10px] font-semibold text-[var(--gather-accent)] shadow-sm">
          Needs your ok
        </span>
      )}
      <div className="rounded-lg bg-[var(--gather-card)]/92 p-2.5 shadow-sm backdrop-blur-sm">
        {voiceSecs !== null && (
          <p className="mb-1 flex items-center gap-1 text-[10px] font-medium text-[var(--gather-accent)]">
            <Mic className="size-3" />
            Voice note · {formatDuration(voiceSecs)}
          </p>
        )}
        {excerpt && (
          <p
            className="line-clamp-3 text-xs leading-snug text-[var(--gather-ink)]"
            style={style?.font ? { fontFamily: `'${style.font.familyName}', var(--font-sans, sans-serif)` } : undefined}
          >
            {excerpt}
          </p>
        )}
        {giftNote && (
          <p className="mt-1 truncate text-[10px] font-medium text-[var(--gather-accent)]" title={giftNote}>
            🎁 {giftNote}
          </p>
        )}
        <p className="mt-1.5 truncate text-[10px] font-medium text-[var(--gather-ink-soft)]">
          From {name}
          {isYou ? ' (you)' : ''}
        </p>
        {reactions && reactions.length > 0 && (
          <p className="mt-1 text-[11px] text-[var(--gather-ink)]" data-testid="card-reactions">
            {reactions.map((r) => (
              <span key={r.emoji} className="mr-1.5" aria-label={`${revealReactionLabel(r.emoji)}: ${r.count}`}>
                {r.emoji}
                {r.count > 1 && <span className="ml-0.5 tabular-nums text-[var(--gather-ink-soft)]">{r.count}</span>}
              </span>
            ))}
          </p>
        )}
        {needsApproval && onApprove && (
          <button
            type="button"
            onClick={onApprove}
            disabled={approving}
            className="mt-2 flex h-7 w-full items-center justify-center gap-1 rounded-full bg-[var(--gather-accent)] text-[11px] font-medium text-white disabled:opacity-60"
          >
            {approving ? <Spinner size="sm" /> : <><Check className="size-3" />Approve</>}
          </button>
        )}
      </div>
    </article>
  )
}

/** The last tile: everyone who hasn't signed yet. */
export function PendingTile({
  waiting,
  opened,
  invited,
  onClick,
}: {
  waiting: number
  opened: number
  invited: number
  onClick?: () => void
}) {
  const body = (
    <>
      <span className="font-heading text-3xl text-[var(--gather-ink)]">+{waiting}</span>
      <span className="mt-1 text-[11px] leading-snug text-[var(--gather-ink-soft)]">
        {[opened > 0 && `${opened} opened`, invited > 0 && `${invited} invited`].filter(Boolean).join(' · ')}
      </span>
    </>
  )
  const className = cn(
    'flex aspect-[4/5] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/50 p-3 text-center',
    onClick && 'transition-colors hover:border-[var(--gather-accent)]/50',
  )
  return onClick ? (
    <button type="button" onClick={onClick} className={className} aria-label={`${waiting} still to sign. See who`}>
      {body}
    </button>
  ) : (
    <div className={className}>{body}</div>
  )
}
