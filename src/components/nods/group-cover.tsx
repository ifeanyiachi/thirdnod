import { fontStack, useLoadFont } from '@/lib/hooks/use-load-fonts'
import { Gift, Heart } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getOccasion } from '@/lib/occasions'
import { COVER_FONT_NAMES, hasCover, type CoverFont, type GroupCoverData } from '@/lib/group-cover'

/**
 * The one renderer for a group card's cover, wherever a cover appears (create
 * preview now; invite landing, contributor page, dashboard and reveal as their
 * phases are rebuilt). With no cover set it draws the occasion palette exactly
 * as before, so it must sit inside a `.gathering-surface`.
 */
export function GroupCover({
  occasion,
  cover,
  recipientName,
  title,
  line,
  giftTag,
  footer,
  className,
}: {
  occasion: string | null
  cover: GroupCoverData | null
  recipientName: string
  title?: string | null
  line?: string | null
  /** e.g. the shared gift's name. */
  giftTag?: string | null
  footer?: React.ReactNode
  className?: string
}) {
  const occ = getOccasion(occasion)
  useCoverFont(cover?.font ?? null)

  const set = hasCover(cover)
  const accent = cover?.accent ?? null
  const onPhoto = !!cover?.photoUrl

  return (
    <div
      className={cn(
        'relative isolate overflow-hidden rounded-2xl border border-gather-seat-dim px-6 py-8 text-center',
        className,
      )}
      style={accent ? ({ '--cover-accent': accent } as React.CSSProperties) : undefined}
      data-testid="group-cover"
      data-cover-pattern={cover?.pattern ?? undefined}
    >
      <CoverBackground cover={set ? cover : null} veil />

      <div className="relative flex flex-col items-center">
        <span
          className={cn(
            'flex size-11 items-center justify-center rounded-full',
            onPhoto ? 'bg-white/20 backdrop-blur-sm' : 'bg-gather-accent/12',
          )}
          style={!onPhoto && accent ? { backgroundColor: `color-mix(in srgb, ${accent} 14%, transparent)` } : undefined}
        >
          <Heart
            className={cn('size-5', onPhoto ? 'fill-white text-white' : 'fill-gather-accent text-gather-accent')}
            style={!onPhoto && accent ? { fill: accent, color: accent } : undefined}
          />
        </span>
        <p
          className={cn(
            'mt-3 text-eyebrow uppercase',
            onPhoto ? 'text-white/90' : 'text-gather-accent',
          )}
          // Some accents are too light for small text; mixing in ink keeps every one at AA.
          style={!onPhoto && accent ? { color: `color-mix(in srgb, ${accent} 55%, var(--foreground))` } : undefined}
        >
          {occ ? `${occ.emoji} ${occ.label}` : 'A card for'}
        </p>
        <p
          className={cn(
            'mt-1',
            // Handwriting faces run small; give them more room.
            cover?.font?.familyName === COVER_FONT_NAMES.handwritten ? 'text-headline leading-tight' : 'text-title-lg',
            // The default name style is the brand face at the role's bold; a user-picked face stays regular.
            cover?.font && 'font-normal',
            onPhoto ? 'text-white' : 'text-gather-ink',
          )}
          style={cover?.font ? { fontFamily: fontStack(cover.font) } : undefined}
        >
          {recipientName || 'Someone special'}
        </p>
        {title && (
          <p className={cn('mt-1 line-clamp-1 text-body', onPhoto ? 'text-white/90' : 'text-gather-ink-soft')}>
            {title}
          </p>
        )}
        {line && (
          <p className={cn('mt-2 line-clamp-2 text-body', onPhoto ? 'text-white' : 'text-gather-ink/80')}>
            {line}
          </p>
        )}
        {giftTag && (
          <span
            className={cn(
              'mt-3 inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-caption font-medium',
              onPhoto ? 'bg-white/20 text-white backdrop-blur-sm' : 'bg-gather-card/80 text-gather-ink',
            )}
          >
            <Gift className="size-3.5 shrink-0" />
            <span className="truncate">{giftTag}</span>
          </span>
        )}
        {footer}
      </div>
    </div>
  )
}

/** The cover's backdrop alone: photo, pattern, image design, or the occasion palette. */
export function CoverBackground({ cover, veil = false }: { cover: GroupCoverData | null; veil?: boolean }) {
  if (cover?.photoUrl) {
    return (
      <>
        <img src={cover.photoUrl} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
        {/* Keeps white text readable on any photo. */}
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-black/25 via-black/35 to-black/60" />
      </>
    )
  }
  if (cover?.pattern) {
    return (
      <>
        <div aria-hidden="true" className="cover-pattern absolute inset-0 -z-10" data-pattern={cover.pattern} />
        {veil && <div aria-hidden="true" className="cover-pattern-veil absolute inset-0 -z-10" />}
      </>
    )
  }
  if (cover?.imageUrl) {
    return (
      <>
        <img src={cover.imageUrl} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gather-card/55" />
      </>
    )
  }
  return (
    <>
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10"
        style={{ backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 left-1/2 -z-10 h-40 w-[130%] -translate-x-1/2 opacity-70 blur-2xl"
        style={{ background: 'radial-gradient(closest-side, var(--gather-glow), transparent)' }}
      />
    </>
  )
}

/** Loads a cover font once per page. */
export function useCoverFont(font: CoverFont | null) {
  useLoadFont(font)
}
