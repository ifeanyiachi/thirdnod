import * as React from 'react'
import { cn } from '@/lib/utils'
import { getInitials } from '@/components/ui/avatar'
import type { OccasionKey } from '@/lib/occasions'

/**
 * GatheringSurface — the shared "the room is filling" primitive for the group
 * nod journey. A warm, occasion-themed panel holding contributor cards that
 * have "landed" (filled seats, lit) and seats still being awaited (dim). One
 * component, reused across all four acts (create / manage / contribute /
 * reveal) at different sizes and densities.
 *
 * Purely presentational and prop-driven — no act-specific logic. Theming comes
 * from the `.gathering-surface[data-occasion]` tokens in src/styles.css.
 * Arrival motion is transform/opacity only and is disabled under
 * prefers-reduced-motion (handled in CSS).
 */

export interface GatheringSeat {
  id: string
  /** Contributor or awaited person's display name. */
  name: string
  /** true = message submitted (a lit card on the table); false = seat saved, awaited. */
  filled: boolean
  /** Opened the invite but hasn't written yet — a "here, quiet" seat (only meaningful when not filled). */
  seen?: boolean
  photoUrl?: string | null
  /** Short message excerpt shown on the card face (md/lg sizes only). */
  excerpt?: string | null
  /** The organizer's own first card. */
  isOrganizer?: boolean
  /** Submitted but awaiting approval (closed-mode). */
  pending?: boolean
}

export interface GatheringSurfaceProps {
  occasion?: OccasionKey | null
  seats: GatheringSeat[]
  size?: 'sm' | 'md' | 'lg'
  /** Beyond this many seats, extras collapse into a "+N" tile. Default 12. */
  overflowAt?: number
  /** Play the arrival animation. Default true. Always gated by prefers-reduced-motion. */
  animate?: boolean
  /** Rendered when there are zero seats. */
  emptyLabel?: React.ReactNode
  /**
   * When provided, empty (awaited) seats become interactive buttons — used by
   * Act 2 Manage for the "save a seat" nudge. Filled seats stay presentational.
   */
  onSeatClick?: (seat: GatheringSeat) => void
  /** Act-specific overlay content (headline, CTA) rendered above the cluster. */
  children?: React.ReactNode
  className?: string
}

const SIZES = {
  sm: {
    card: 'w-16 min-h-[84px] p-2 gap-1.5',
    avatar: 'size-6 text-[10px]',
    name: 'text-[10px]',
    excerpt: null as string | null,
    cluster: 'gap-2.5',
    overflow: 'w-16 min-h-[84px] text-xs',
  },
  md: {
    card: 'w-24 min-h-[128px] p-3 gap-2',
    avatar: 'size-8 text-xs',
    name: 'text-xs',
    excerpt: 'text-[10px] line-clamp-2',
    cluster: 'gap-3.5',
    overflow: 'w-24 min-h-[128px] text-sm',
  },
  lg: {
    card: 'w-28 min-h-[148px] p-3.5 gap-2.5',
    avatar: 'size-10 text-sm',
    name: 'text-sm',
    excerpt: 'text-xs line-clamp-3',
    cluster: 'gap-4',
    overflow: 'w-28 min-h-[148px] text-base',
  },
} as const

// Deterministic subtle "scattered on a table" tilt (no Math.random — stable across SSR/hydration).
const TILTS = [-4, 3, -2, 5, -3, 2, -5, 4, -1, 3, -3, 2]

function Seat({
  seat,
  index,
  size,
  animate,
  onSeatClick,
}: {
  seat: GatheringSeat
  index: number
  size: keyof typeof SIZES
  animate: boolean
  onSeatClick?: (seat: GatheringSeat) => void
}) {
  const s = SIZES[size]
  const tilt = TILTS[index % TILTS.length]
  const delay = Math.min(index, 11) * 70

  const actionable = !!onSeatClick && !seat.filled

  const label = seat.filled
    ? `${seat.name}${seat.pending ? ': added their message, awaiting approval' : ': added their message'}`
    : seat.seen
      ? `${seat.name}: opened the invite, hasn't written yet${actionable ? '. Tap to send a reminder' : ''}`
      : `${seat.name}: seat saved, message not yet written${actionable ? '. Tap to send a reminder' : ''}`

  const CardTag: React.ElementType = actionable ? 'button' : 'div'

  return (
    <li
      className={cn('relative flex shrink-0', animate && 'gather-animate-card')}
      style={{
        transform: `rotate(${tilt}deg)`,
        ...(animate ? { animationDelay: `${delay}ms` } : {}),
      }}
      aria-label={actionable ? undefined : label}
    >
      {seat.filled && (
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute -inset-2 rounded-[28px] blur-lg',
            animate && 'gather-animate-glow',
          )}
          style={{
            background: 'radial-gradient(closest-side, var(--gather-glow), transparent)',
            ...(animate ? { animationDelay: `${delay + 120}ms` } : { opacity: 0.85 }),
          }}
        />
      )}

      <CardTag
        {...(actionable
          ? { type: 'button' as const, onClick: () => onSeatClick!(seat), 'aria-label': label }
          : {})}
        className={cn(
          'relative flex flex-col items-center rounded-2xl text-center',
          s.card,
          seat.filled
            ? 'bg-[var(--gather-card)] shadow-[0_6px_20px_rgba(30,26,23,0.10),0_1.5px_5px_rgba(30,26,23,0.05)] ring-1 ring-black/[0.04]'
            : seat.seen
              ? 'border-[1.5px] border-dashed border-[var(--gather-accent)]/45 bg-[var(--gather-card)]/70'
              : 'border-[1.5px] border-dashed border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/40',
          actionable &&
            'cursor-pointer transition-all hover:border-[var(--gather-accent)] hover:bg-[var(--gather-card)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gather-accent)]',
        )}
      >
        <div
          className={cn(
            'flex items-center justify-center overflow-hidden rounded-full font-semibold',
            s.avatar,
            seat.filled
              ? 'bg-[var(--gather-accent)] text-white'
              : seat.seen
                ? 'bg-[var(--gather-accent)]/15 text-[var(--gather-accent)]'
                : 'bg-[var(--gather-seat-dim)] text-[var(--gather-ink-soft)]',
          )}
        >
          {seat.photoUrl ? (
            <img src={seat.photoUrl} alt="" className="size-full object-cover" />
          ) : (
            <span>{getInitials(seat.name) || '?'}</span>
          )}
        </div>

        <span
          className={cn(
            'w-full truncate font-medium',
            s.name,
            seat.filled ? 'text-[var(--gather-ink)]' : 'text-[var(--gather-ink-soft)]',
          )}
        >
          {seat.name}
        </span>

        {seat.filled && seat.excerpt && s.excerpt && (
          <p className={cn('w-full text-[var(--gather-ink-soft)]', s.excerpt)}>{seat.excerpt}</p>
        )}

        {seat.isOrganizer && (
          <span className="mt-auto rounded-full bg-[var(--gather-accent)]/12 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[var(--gather-accent)]">
            First card
          </span>
        )}
        {seat.pending && (
          <span className="mt-auto rounded-full bg-[var(--gather-ink)]/8 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[var(--gather-ink-soft)]">
            Needs ok
          </span>
        )}
      </CardTag>
    </li>
  )
}

export function GatheringSurface({
  occasion,
  seats,
  size = 'md',
  overflowAt = 12,
  animate = true,
  emptyLabel,
  onSeatClick,
  children,
  className,
}: GatheringSurfaceProps) {
  const s = SIZES[size]
  const visible = seats.slice(0, overflowAt)
  const hidden = seats.length - visible.length
  const litCount = seats.filter((seat) => seat.filled).length

  return (
    <div
      className={cn(
        'gathering-surface relative overflow-hidden rounded-3xl px-5 py-7 sm:px-7 sm:py-9',
        className,
      )}
      // Only set the attribute when a known occasion is present; otherwise the
      // base .gathering-surface tokens (coral fallback) apply.
      data-occasion={occasion ?? undefined}
      style={{
        backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))',
      }}
    >
      {/* soft ambient glow, top-center */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[130%] -translate-x-1/2 opacity-70 blur-2xl"
        style={{ background: 'radial-gradient(closest-side, var(--gather-glow), transparent)' }}
      />

      {children && <div className="relative mb-6">{children}</div>}

      {seats.length === 0 ? (
        <div className="relative flex min-h-[128px] items-center justify-center text-center text-sm text-[var(--gather-ink-soft)]">
          {emptyLabel ?? 'No one has arrived yet.'}
        </div>
      ) : (
        <ul
          role="list"
          aria-label={`${litCount} of ${seats.length} ${seats.length === 1 ? 'person has' : 'people have'} added their message`}
          className={cn('relative flex flex-wrap items-start justify-center', s.cluster)}
        >
          {visible.map((seat, i) => (
            <Seat key={seat.id} seat={seat} index={i} size={size} animate={animate} onSeatClick={onSeatClick} />
          ))}

          {hidden > 0 && (
            <li
              className={cn(
                'flex shrink-0 flex-col items-center justify-center rounded-2xl border-[1.5px] border-dashed border-[var(--gather-seat-dim)] font-semibold text-[var(--gather-ink-soft)]',
                s.overflow,
              )}
              aria-label={`${hidden} more ${hidden === 1 ? 'person' : 'people'}`}
            >
              +{hidden}
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
