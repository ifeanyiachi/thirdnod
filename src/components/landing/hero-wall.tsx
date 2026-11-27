import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react'
import { Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Art } from './art'
import { HERO_HEADLINES, HERO_NODS, type HeroNod } from './landing-data'
import { SendNodForm } from './send-nod-form'

/*
 * Scroll-driven "gather" hero, modelled on portrait.so. The hero scrolls
 * normally (no pin). Each tile starts scattered around the page edges and, as
 * the hero scrolls out, travels into its slot in the strip under the form.
 *
 * Every tile renders twice: an empty slot inside the strip (the landing spot)
 * and the real tile, portalled into a full-hero overlay at a hand-placed
 * scatter position. Both rects are measured, and scroll progress maps the
 * delta linearly through a light spring (x/y) while rotate/scale stay linear.
 */

const SPRING = { stiffness: 80, damping: 10, mass: 0.05, restDelta: 0.01 }

type HeroTile = {
  nod: HeroNod
  /** Starting tilt (deg) and scale. */
  rotate: number
  scale: number
  /** Resting tilt (deg) once it lands in the strip. */
  restRotate: number
  /** Scatter position inside the hero overlay. */
  className: string
}

/** Strip cell size per breakpoint, shared by the slots and the flying copies. */
const CELL =
  'auto-cols-[140px] auto-rows-[150px] gap-3 sm:auto-cols-[200px] sm:auto-rows-[160px] sm:gap-4 lg:auto-cols-[172px] lg:auto-rows-[180px]'

const nod = (id: string) => HERO_NODS.find((n) => n.id === id)!

const TILES: HeroTile[] = [
  {
    nod: nod('mum'),
    rotate: -6,
    scale: 0.7,
    restRotate: -2,
    className:
      'top-32 -left-12 lg:top-40 lg:left-[calc(50%-min(50vw,800px)+90px)] lg:-translate-x-1/2',
  },
  {
    nod: nod('voice'),
    rotate: -15,
    scale: 0.65,
    restRotate: 1.5,
    className:
      'top-[370px] -left-12 lg:top-[470px] lg:left-[calc(50%-min(50vw,850px)+120px)] lg:-translate-x-1/2',
  },
  {
    nod: nod('group'),
    rotate: 10,
    scale: 0.65,
    restRotate: -1,
    className:
      'top-[550px] -left-[50px] sm:top-[600px] lg:top-[700px] lg:left-[calc(50%-min(50vw,800px)+70px)] lg:-translate-x-1/2',
  },
  {
    nod: nod('video'),
    rotate: 9,
    scale: 0.65,
    restRotate: 1,
    className:
      'top-[640px] -right-12 sm:top-[680px] lg:top-[720px] lg:right-[calc(50%-min(50vw,800px)+60px)] lg:translate-x-1/2',
  },
  {
    nod: nod('gift'),
    rotate: 12,
    scale: 0.6,
    restRotate: 2,
    className:
      'top-0 -right-10 lg:top-5 lg:right-[calc(50%-min(50vw,800px)+52px)] lg:translate-x-1/2',
  },
  {
    nod: nod('kunle'),
    rotate: -8,
    scale: 0.65,
    restRotate: -1.5,
    className:
      'top-[430px] -right-12 lg:top-[440px] lg:right-[calc(50%-min(50vw,800px)+90px)] lg:translate-x-1/2',
  },
]

export function HeroWall({ headline }: { headline: number }) {
  const sectionRef = useRef<HTMLElement>(null)
  const h = HERO_HEADLINES[headline] ?? HERO_HEADLINES[0]

  return (
    <header
      ref={sectionRef}
      className="relative overflow-hidden border-b border-[#f3dcd3] bg-[#fef0ec] text-center"
    >
      <div className="relative z-10 mx-auto flex min-h-[min(820px,88vh)] max-w-[1180px] flex-col items-center justify-center gap-6 px-4 pt-14 sm:px-10 sm:pt-20 lg:pt-24">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#a8432b]">
          Free to send · notes, voice notes, photos and gifts
        </p>
        <h1 className="max-w-[12em] text-balance font-heading text-[clamp(42px,7vw,84px)] font-normal leading-none tracking-[-0.015em] text-foreground">
          {h.lead} <span className="italic text-brand">{h.accent}</span>
        </h1>
        <p className="max-w-[50ch] text-pretty text-lg text-[#4a423c]">
          That favour, that late-night call, the way they showed up. When you
          remember it, send them a nod: a few words, a voice note, maybe a gift.
          They open it from a link and keep it.
        </p>
        <SendNodForm
          id="hero-recipient"
          placeholder="Who came to mind?"
          className="shadow-[0_18px_40px_-20px_rgba(194,85,58,0.5)]"
        />
        <p className="-mt-2 text-sm text-muted-foreground">
          Completely free. No account needed to open one.
        </p>
      </div>

      <TileStrip sectionRef={sectionRef} />
    </header>
  )
}

/* ─── Tile strip + gathering overlay ─────────────────────────────────────── */

function TileStrip({ sectionRef }: { sectionRef: React.RefObject<HTMLElement | null> }) {
  const overlayRef = useRef<HTMLDivElement>(null)
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null)
  const reduced = useReducedMotion()

  useEffect(() => setOverlay(overlayRef.current), [])

  // 0 when the hero's top meets the viewport top, 1 when its bottom reaches
  // 95% of the viewport height.
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['0% 0%', '100% 95%'],
  })

  // Re-measure whenever the hero's box changes (resize, font swap, etc).
  const [layoutKey, setLayoutKey] = useState(0)
  useEffect(() => {
    const el = sectionRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setLayoutKey((k) => k + 1))
    ro.observe(el)
    return () => ro.disconnect()
  }, [sectionRef])

  const animate = overlay !== null && reduced === false

  return (
    <>
      <div className="relative mx-auto mt-7 w-fit max-w-[calc(100%-32px)] rounded-t-[28px] border border-b-0 border-[#ecd9d1] bg-white p-3 text-left sm:p-[18px]">
        <div className={cn('grid grid-cols-[repeat(2,140px)] sm:grid-cols-[repeat(2,200px)] lg:grid-cols-[repeat(3,172px)] xl:grid-cols-[repeat(6,172px)]', CELL)}>
          {TILES.map((tile) => (
            <GatherTile
              key={tile.nod.id}
              tile={tile}
              progress={scrollYProgress}
              overlay={animate ? overlay : null}
              layoutKey={layoutKey}
            />
          ))}
        </div>
      </div>

      {/* Full-hero overlay the scattered tiles render into */}
      <div
        ref={overlayRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden text-left"
      />
    </>
  )
}

const TILE = 'h-full w-full overflow-hidden rounded-[20px] shadow-[0_10px_30px_-14px_rgba(30,26,23,0.35)]'
const TILE_WAVE = [8, 16, 22, 12, 18, 7, 14, 20, 10, 16]

/** A tag pinned over an image tile. */
function ArtLabel({ children }: { children: React.ReactNode }) {
  return (
    <b className="absolute left-2.5 top-2.5 rounded-full bg-white/85 px-2 py-0.5 text-[11px] font-bold text-foreground">
      {children}
    </b>
  )
}

function TileCard({ nod }: { nod: HeroNod }) {
  if (nod.kind === 'video') {
    return (
      <Art tone="mint" className={cn(TILE, 'flex items-center justify-center')}>
        <ArtLabel>{nod.label}</ArtLabel>
        <span className="flex size-11 items-center justify-center rounded-full bg-white/90">
          <Play className="ml-0.5 size-4 fill-foreground text-foreground" />
        </span>
      </Art>
    )
  }

  if (nod.kind === 'photo') {
    return (
      <Art tone="blush" className={TILE}>
        <ArtLabel>{nod.label}</ArtLabel>
        <span className="absolute inset-x-2.5 bottom-2.5 line-clamp-3 rounded-[10px] bg-white/90 px-2 py-1.5 text-[11.5px] leading-[1.35] text-foreground sm:text-[12.5px]">
          {nod.message}
        </span>
      </Art>
    )
  }

  return (
    <div
      className={cn(TILE, 'flex flex-col gap-2 p-3 sm:p-4')}
      style={{ backgroundColor: nod.bg, color: nod.fg }}
    >
      <b className="text-[11px] font-bold" style={{ color: nod.labelColor }}>
        {nod.label}
      </b>
      {nod.kind === 'voice' && (
        <span className="flex h-6 items-center gap-[3px]">
          {TILE_WAVE.map((h, i) => (
            <span key={i} className="w-[3px] rounded-sm opacity-80" style={{ height: h, backgroundColor: nod.fg }} />
          ))}
        </span>
      )}
      <span
        className={cn(
          'text-[12px] leading-[1.4] sm:text-[13.5px]',
          nod.kind === 'voice' ? 'line-clamp-3' : 'line-clamp-5',
        )}
      >
        {nod.message}
      </span>
    </div>
  )
}

/* ─── One tile: strip slot + scattered, scroll-driven copy ──────────────── */

type Point = { top: number; left: number }

function GatherTile({
  tile,
  progress,
  overlay,
  layoutKey,
}: {
  tile: HeroTile
  progress: MotionValue<number>
  /** Portal target; null renders the tile directly in its slot (SSR, reduced motion). */
  overlay: HTMLDivElement | null
  layoutKey: number
}) {
  const slotRef = useRef<HTMLDivElement | null>(null)
  const startRef = useRef<HTMLDivElement | null>(null)
  const [delta, setDelta] = useState<{ start: Point; end: Point }>({
    start: { top: 0, left: 0 },
    end: { top: 0, left: 0 },
  })

  const measure = useCallback(() => {
    if (!slotRef.current || !startRef.current) return
    const s = startRef.current.getBoundingClientRect()
    const e = slotRef.current.getBoundingClientRect()
    setDelta({ start: { top: s.top, left: s.left }, end: { top: e.top, left: e.left } })
  }, [])

  const setStart = useCallback(
    (el: HTMLDivElement | null) => {
      startRef.current = el
      if (el) measure()
    },
    [measure],
  )

  useEffect(measure, [layoutKey, measure])

  const x = useSpring(
    useTransform(progress, [0, 1], [0, delta.end.left - delta.start.left]),
    SPRING,
  )
  const y = useSpring(
    useTransform(progress, [0, 1], [0, delta.end.top - delta.start.top]),
    SPRING,
  )
  const scale = useTransform(progress, [0, 1], [tile.scale, 1])
  const rotate = useTransform(progress, [0, 1], [tile.rotate, tile.restRotate])

  const card = <TileCard nod={tile.nod} />

  return (
    <>
      <div
        ref={slotRef}
        className="relative rounded-[20px] border-[1.5px] border-dashed border-[#f0d6cc]"
        style={overlay ? undefined : { transform: `rotate(${tile.restRotate}deg)` }}
      >
        {!overlay && card}
      </div>
      {overlay &&
        createPortal(
          <div ref={setStart} className={cn('absolute inline-grid', CELL, tile.className)}>
            <motion.div style={{ x, y, scale, rotate }}>
              {card}
            </motion.div>
          </div>,
          overlay,
        )}
    </>
  )
}
