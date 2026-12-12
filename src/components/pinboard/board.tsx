import { Gift } from 'lucide-react'
import { PublicNav } from '@/components/layout/public-nav'
import { cn } from '@/lib/utils'
import { BOARD_STYLE } from './design'

/** The Pinboard page: the public nav over the dotted cork board. */
export function PinboardPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen text-foreground" style={BOARD_STYLE}>
      <PublicNav activePage="wall" />
      {children}
    </div>
  )
}

/** A strip of masking tape across the top of a pinned note. */
export function Tape({ rotate = -3, className }: { rotate?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'absolute left-1/2 z-[1] -translate-x-1/2 border border-[rgba(200,185,165,0.6)] bg-white/55',
        className,
      )}
      style={{ rotate: `${rotate}deg` }}
    />
  )
}

/** The round "Staff pick" sticker on a featured nod. */
export function StaffPick({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'absolute z-[2] flex rotate-12 items-center justify-center rounded-full bg-brand text-center font-bold leading-none text-white',
        className,
      )}
    >
      Staff
      <br />
      pick
    </span>
  )
}

/** Only that a gift exists is public: an icon, never what the gift is. */
export function GiftMark({ className, size = 16 }: { className?: string; size?: number }) {
  return (
    <span className={cn('inline-flex', className)} title="A gift was sent with this nod">
      <Gift aria-label="Gift attached" role="img" style={{ width: size, height: size }} />
    </span>
  )
}
