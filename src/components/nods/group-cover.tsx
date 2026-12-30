import { fontStack, useLoadFont } from '@/lib/hooks/use-load-fonts'
import { Award, Cake, Gift, Heart, Pencil, Send, Smile, Sparkles, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getOccasion, type Occasion, type OccasionKey } from '@/lib/occasions'
import { hasCover, type CoverFont, type GroupCoverData } from '@/lib/group-cover'

const OCCASION_ICONS: Record<OccasionKey, LucideIcon> = {
  congratulations: Sparkles,
  farewell: Send,
  thank_you: Heart,
  birthday: Cake,
  work_anniversary: Award,
  just_because: Smile,
  custom: Pencil,
}

export function OccasionIcon({ occasion, className }: { occasion: OccasionKey | null; className?: string }) {
  const Icon = occasion ? OCCASION_ICONS[occasion] : Heart
  return <Icon aria-hidden="true" className={className} />
}

/** "Work Anniversary" → "Work anniversary". */
export const occasionLabel = (label: string) => label.charAt(0) + label.slice(1).toLowerCase()

/** The line above a card's title. "Custom" only means something in the picker, so it gets the fallback. */
export const cardLabel = (occasion: Occasion | null, fallback: string) =>
  occasion && occasion.key !== 'custom' ? occasionLabel(occasion.label) : fallback

/**
 * Room for slanted and tailed letters, which `line-clamp` would cut off at the edge of the text. The
 * margin gives the width back. More room below would let a clamped title's next line show.
 */
export const TITLE_ROOM = '-mx-[0.15em] max-w-[calc(100%+0.3em)] px-[0.15em] pb-[0.05em]'

/** Headline size as a share of the nod's width; faces run wide or narrow, so each has its own. */
const HEADLINE_SIZES: Record<string, number> = {
  Montserrat: 12,
  Poppins: 12,
  'Playfair Display': 13,
  Lora: 13,
  Merriweather: 11.5,
  'Cormorant Garamond': 15,
  Caveat: 17,
  'Dancing Script': 15,
  Satisfy: 15,
}

const headlineSize = (font: CoverFont | null) => (font && HEADLINE_SIZES[font.familyName]) || 12.5

/**
 * The font size, as a share of the line's width, at which a title's longest word still fits on one
 * line. In every face, a letter is at most 6.6 / its headline size wide (in em). Past 20 letters the
 * word breaks instead of shrinking further.
 */
export function longestWordFit(title: string, font: CoverFont | null) {
  const longest = Math.max(1, ...title.split(/[\s-]+/).map((word) => word.length))
  return headlineSize(font) / (6.6 * Math.min(longest, 20))
}

/**
 * The one renderer for a nod's cover, wherever it appears: a 4:5 card led by
 * its headline. With no cover set it draws the occasion palette, so it must sit
 * inside a `.gathering-surface`.
 */
export function NodCover({
  occasion,
  cover,
  recipientName,
  title,
  line,
  giftTag,
}: {
  occasion: OccasionKey | null
  cover: GroupCoverData | null
  recipientName: string
  title?: string | null
  line?: string | null
  giftTag?: string | null
}) {
  const occ = getOccasion(occasion)
  const font = cover?.font ?? null
  useCoverFont(font)
  const accent = cover?.accent ?? null
  const onPhoto = !!cover?.photoUrl
  const headline = title || recipientName || 'Their name'

  return (
    <div
      className="@container relative isolate aspect-[4/5] w-full overflow-hidden rounded-3xl shadow-xl"
      style={accent ? ({ '--cover-accent': accent } as React.CSSProperties) : undefined}
      data-testid="group-cover"
      data-cover-pattern={cover?.pattern ?? undefined}
    >
      <CoverBackground cover={hasCover(cover) ? cover : null} veil />
      <div className="flex size-full flex-col items-center justify-center gap-3 p-5 text-center">
        <p
          className={cn('flex items-center gap-1.5 text-caption font-semibold', onPhoto ? 'text-white' : 'text-gather-ink')}
          // Some accents are too light for small text; mixing in ink keeps every one at AA.
          style={!onPhoto && accent ? { color: `color-mix(in srgb, ${accent} 55%, var(--foreground))` } : undefined}
        >
          <OccasionIcon occasion={occasion} className="size-3.5" />
          {cardLabel(occ, title ? 'A group nod' : 'A nod for')}
        </p>
        <p
          className={cn(
            'line-clamp-4 text-balance break-words',
            TITLE_ROOM,
            font ? 'font-normal' : 'font-bold',
            onPhoto ? 'text-white' : 'text-foreground',
          )}
          style={{
            // 2.5rem is the card's own side padding.
            fontSize: `min(${headlineSize(font)}cqw, (100cqw - 2.5rem) * ${longestWordFit(headline, font)})`,
            lineHeight: 1.2,
            letterSpacing: '-0.02em',
            fontFamily: font ? fontStack(font) : undefined,
          }}
        >
          {headline}
        </p>
        {line && (
          <p className={cn('max-w-full text-balance break-words text-body', onPhoto ? 'text-white' : 'text-foreground')}>{line}</p>
        )}
        {giftTag && (
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-caption font-semibold text-foreground">
            <Gift aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate">{giftTag}</span>
          </span>
        )}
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
