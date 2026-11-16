import { useEffect, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { cn } from '@/lib/utils'

/** Soft painterly colour fields standing in for the illustrations. */
const TONES = {
  blush:
    'radial-gradient(circle at 30% 35%, #f6c9a8 0 18%, transparent 19%), radial-gradient(circle at 70% 70%, #c2553a 0 25%, transparent 26%), linear-gradient(160deg, #f3dcc6, #e3a98c)',
  mint: 'radial-gradient(ellipse at 40% 40%, #9cc4b2 0 22%, transparent 23%), radial-gradient(circle at 65% 30%, #f1d3a1 0 14%, transparent 15%), linear-gradient(200deg, #dceee7, #a7c9b9)',
  lilac:
    'radial-gradient(circle at 50% 40%, #b8a8ea 0 20%, transparent 21%), radial-gradient(ellipse at 30% 80%, #f2b8a6 0 25%, transparent 26%), linear-gradient(140deg, #f0ecfe, #c9bdf0)',
  peach:
    'radial-gradient(circle at 60% 45%, #e9b26a 0 20%, transparent 21%), radial-gradient(ellipse at 25% 30%, #c2553a 0 15%, transparent 16%), linear-gradient(170deg, #fbe8e2, #e6b9a6)',
  dusk: 'radial-gradient(circle at 40% 55%, #2d4a5e 0 22%, transparent 23%), radial-gradient(circle at 75% 30%, #f5c890 0 12%, transparent 13%), linear-gradient(180deg, #33404a, #1e1a17)',
  sand: 'radial-gradient(circle at 35% 60%, #f5d58a 0 18%, transparent 19%), radial-gradient(ellipse at 70% 35%, #8fb7a4 0 20%, transparent 21%), linear-gradient(150deg, #f7ecd6, #e9c99a)',
}

export type ArtTone = keyof typeof TONES

/**
 * An illustration slot. Renders a colour placeholder until `src` is set, so
 * the painterly images can drop in later without touching the layout.
 */
export function Art({
  tone,
  src,
  alt = '',
  className,
  children,
}: {
  tone: ArtTone
  src?: string
  alt?: string
  className?: string
  children?: React.ReactNode
}) {
  return (
    <div
      className={cn('relative overflow-hidden', className)}
      style={src ? undefined : { backgroundImage: TONES[tone] }}
    >
      {src && <img src={src} alt={alt} className="absolute inset-0 size-full object-cover" />}
      {children}
    </div>
  )
}

/**
 * Art slots that crossfade on a timer, with progress dots. Anything passed as
 * children sits on top of the slides. Holds on the first slide under reduced motion.
 */
export function ArtSlideshow({
  tones,
  intervalMs = 3500,
  className,
  children,
}: {
  tones: ArtTone[]
  intervalMs?: number
  className?: string
  children?: React.ReactNode
}) {
  const reduced = useReducedMotion()
  const [slide, setSlide] = useState(0)

  useEffect(() => {
    if (reduced) return
    const id = setInterval(() => setSlide((s) => (s + 1) % tones.length), intervalMs)
    return () => clearInterval(id)
  }, [reduced, tones.length, intervalMs])

  return (
    <div className={cn('relative overflow-hidden', className)}>
      {tones.map((tone, i) => (
        <Art
          key={tone}
          tone={tone}
          className={cn(
            'absolute inset-0 transition-opacity duration-[1200ms] ease-in-out',
            i === slide ? 'opacity-100' : 'opacity-0',
          )}
        />
      ))}
      <div className="absolute right-[18px] top-[18px] flex gap-1.5">
        {tones.map((tone, i) => (
          <span
            key={tone}
            className={cn(
              'h-2 rounded-full transition-all duration-300',
              i === slide ? 'w-[22px] bg-white' : 'w-2 bg-white/55',
            )}
          />
        ))}
      </div>
      {children}
    </div>
  )
}
