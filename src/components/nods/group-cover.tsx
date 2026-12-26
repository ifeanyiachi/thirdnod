import { fontStack, useLoadFont } from '@/lib/hooks/use-load-fonts'
import { Award, Cake, Gift, Heart, Pencil, Send, Smile, Sparkles, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getOccasion, type OccasionKey } from '@/lib/occasions'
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

/** Headline size as a share of the nod's width; faces run wide or narrow, so each has its own. */
const HEADLINE_SIZES: Record<string, string> = {
  Montserrat: '12cqw',
  Poppins: '12cqw',
  'Playfair Display': '13cqw',
  Lora: '13cqw',
  Merriweather: '11.5cqw',
  'Cormorant Garamond': '15cqw',
  Caveat: '17cqw',
  'Dancing Script': '15cqw',
  Satisfy: '15cqw',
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
  const headline = title || recipientName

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
          {occ ? occasionLabel(occ.label) : 'A nod for'}
        </p>
        <p
          className={cn(
            'line-clamp-4 max-w-full text-balance break-words',
            font ? 'font-normal' : 'font-bold',
            onPhoto ? 'text-white' : 'text-foreground',
          )}
          style={{
            fontSize: (font && HEADLINE_SIZES[font.familyName]) || '12.5cqw',
            lineHeight: 1.15,
            letterSpacing: '-0.02em',
            fontFamily: font ? fontStack(font) : undefined,
          }}
        >
          {headline || 'Their name'}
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
