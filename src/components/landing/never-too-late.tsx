import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { AnimatePresence, motion, useIsPresent, useMotionValue, useTransform } from 'motion/react'
import { cn } from '@/lib/utils'

type LateNod = { to: string; later: string; message: string }

const LATE_NODS: LateNod[] = [
  {
    to: 'Mrs. Adeyemi',
    later: '14 years later',
    message: 'You told me my JSS2 essay was the best in the class. I write for a living now.',
  },
  {
    to: 'Uncle Tunde',
    later: '9 years later',
    message: "You paid my WAEC fees and never mentioned it once. I'm mentioning it.",
  },
  {
    to: 'Yaba',
    later: '10 years later',
    message: 'Loud, rough and beautiful. You made me. I still miss your noise.',
  },
  {
    to: 'Chidi',
    later: '3 years later',
    message: "You covered my rent the month I lost my job. I'm okay now. I haven't forgotten.",
  },
  {
    to: 'Coach Ray',
    later: '11 years later',
    message: "You drove me to every away game when my dad couldn't. I coach kids now.",
  },
  {
    to: 'the bus driver on route 12',
    later: 'Every morning',
    message: 'You wait when you see me running. You have no idea how much that saves my day.',
  },
]

const PAPER = ['#ffffff', '#fbe8e2', '#ffe9a8', '#dceee7', '#f0ecfe', '#edf3fa']
const TILT = [-2, 4, -5, 6]

/** How far (px) a letter must travel, counting the speed of the flick, to leave the pile. */
const THROW_DISTANCE = 110

/** One letter in the pile. The top one can be dragged or swiped away to either side. */
function Letter({ id, depth, onThrow }: { id: number; depth: number; onThrow: (direction: number) => void }) {
  const present = useIsPresent()
  const x = useMotionValue(0)
  const rotate = useTransform(x, (v) => TILT[id % TILT.length] + v / 20)
  const n = LATE_NODS[id % LATE_NODS.length]
  const canDrag = depth === 0 && present

  return (
    <motion.article
      aria-hidden={depth > 0 || !present}
      className={cn(
        'absolute inset-x-3 inset-y-4 flex flex-col justify-between rounded-lg p-7 text-foreground shadow-[0_24px_50px_-28px_rgba(20,5,0,0.9)] sm:p-10',
        canDrag ? 'cursor-grab select-none active:cursor-grabbing' : 'pointer-events-none',
      )}
      style={{ x, rotate, backgroundColor: PAPER[id % PAPER.length], zIndex: present ? 10 - depth : 20 }}
      variants={{
        hidden: { opacity: 0 },
        shown: { opacity: 1 },
        thrown: (direction: number) => ({ x: direction * 520, opacity: 0 }),
      }}
      initial="hidden"
      animate="shown"
      exit="thrown"
      transition={{ duration: 0.4, ease: [0.3, 0.8, 0.3, 1] }}
      drag={canDrag ? 'x' : false}
      dragSnapToOrigin
      onDragEnd={(_, info) => {
        const reach = info.offset.x + info.velocity.x * 0.2
        if (Math.abs(reach) > THROW_DISTANCE) onThrow(Math.sign(reach))
      }}
    >
      <p className="text-body-lg font-semibold text-brand-strong">Dear {n.to},</p>
      <p className="text-title-lg sm:text-headline">{n.message}</p>
      <p className="text-body-lg text-ink-soft">{n.later}</p>
    </motion.article>
  )
}

export function NeverTooLate() {
  const [{ top, direction }, setPile] = useState({ top: 0, direction: 1 })
  const next = (to: number) => setPile((p) => ({ top: p.top + 1, direction: to }))

  return (
    <section id="never-too-late" className="overflow-hidden bg-brand-deep px-4 py-16 sm:px-10 sm:py-24 lg:py-28">
      <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-2 lg:gap-20">
        <div className="text-white">
          <h2 className="max-w-[9em] text-balance text-display">Give people their flowers now, not later.</h2>
          <p className="mt-4 max-w-[44ch] text-body-lg text-brand-soft">
            Some of these waited years to be said. They still landed.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => next(1)}
              className="h-12 rounded-full bg-white px-6 text-body-lg font-semibold text-foreground hover:bg-brand-soft focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-white"
            >
              Read the next one
            </button>
            <Link
              to="/wall"
              className="inline-block rounded-sm text-body-lg font-semibold underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-white"
            >
              Read the wall of nods
            </Link>
          </div>
        </div>
        <div aria-live="polite" className="relative isolate mx-auto h-[400px] w-full max-w-[480px]">
          <AnimatePresence initial={false} custom={direction}>
            {[3, 2, 1, 0].map((depth) => (
              <Letter key={top + depth} id={top + depth} depth={depth} onThrow={next} />
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}
