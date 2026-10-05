import { useEffect } from 'react'
import { Gift, Heart } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getOccasion } from '@/lib/occasions'
import { COVER_FONT_NAMES, fontSource, hasCover, type CoverFont, type GroupCoverData } from '@/lib/group-cover'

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
        'relative isolate overflow-hidden rounded-2xl border border-[var(--gather-seat-dim)] px-6 py-8 text-center',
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
            onPhoto ? 'bg-white/20 backdrop-blur-sm' : 'bg-[var(--gather-accent)]/12',
          )}
          style={!onPhoto && accent ? { backgroundColor: `color-mix(in srgb, ${accent} 14%, transparent)` } : undefined}
        >
          <Heart
            className={cn('size-5', onPhoto ? 'fill-white text-white' : 'fill-[var(--gather-accent)] text-[var(--gather-accent)]')}
            style={!onPhoto && accent ? { fill: accent, color: accent } : undefined}
          />
        </span>
        <p
          className={cn(
            'mt-3 text-[11px] font-medium uppercase tracking-wide',
            onPhoto ? 'text-white/90' : 'text-[var(--gather-accent)]',
          )}
          // Some accents are too light for small text; mixing in ink keeps every one at AA.
          style={!onPhoto && accent ? { color: `color-mix(in srgb, ${accent} 55%, var(--foreground))` } : undefined}
        >
          {occ ? `${occ.emoji} ${occ.label}` : 'A card for'}
        </p>
        <p
          className={cn(
            'mt-1 tracking-tight',
            // Handwriting faces run small; give them more room.
            cover?.font?.familyName === COVER_FONT_NAMES.handwritten ? 'text-[2rem] leading-tight' : 'text-2xl',
            !cover?.font && 'font-heading',
            onPhoto ? 'text-white' : 'text-[var(--gather-ink)]',
          )}
          style={cover?.font ? { fontFamily: `'${cover.font.familyName}', var(--font-heading, serif)` } : undefined}
        >
          {recipientName || 'Someone special'}
        </p>
        {title && (
          <p className={cn('mt-1 line-clamp-1 text-sm', onPhoto ? 'text-white/90' : 'text-[var(--gather-ink-soft)]')}>
            {title}
          </p>
        )}
        {line && (
          <p className={cn('mt-2 line-clamp-2 text-sm', onPhoto ? 'text-white' : 'text-[var(--gather-ink)]/80')}>
            {line}
          </p>
        )}
        {giftTag && (
          <span
            className={cn(
              'mt-3 inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium',
              onPhoto ? 'bg-white/20 text-white backdrop-blur-sm' : 'bg-[var(--gather-card)]/80 text-[var(--gather-ink)]',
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
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[var(--gather-card)]/55" />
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
  useEffect(() => {
    if (!font) return
    const id = `cover-font-${font.id}`
    if (document.getElementById(id)) return
    const source = fontSource(font)
    if (source.kind === 'stylesheet') {
      const link = document.createElement('link')
      link.id = id
      link.rel = 'stylesheet'
      link.href = source.value
      document.head.appendChild(link)
    } else {
      const style = document.createElement('style')
      style.id = id
      style.textContent = `@font-face { font-family: '${font.familyName.replace(/'/g, '')}'; src: url('${source.value.replace(/'/g, '')}'); font-display: swap; }`
      document.head.appendChild(style)
    }
  }, [font])
}
