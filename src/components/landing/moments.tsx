import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Art, type ArtTone } from './art'
import { Reveal } from './reveal'

const WAVE = [12, 22, 30, 16, 26, 10, 20, 28, 14, 24, 8, 18, 26, 12, 22]
const AVATARS = ['#c2553a', '#6b5cc7', '#2d8a5e', '#b58a2e']
const ROTATE_MS = 6000

type Moment = {
  tab: string
  title: string
  body: string
  uses: string[]
  tone: ArtTone
  panel: string
  dark?: boolean
  visual: React.ReactNode
}

const MOMENTS: Moment[] = [
  {
    tab: 'A birthday',
    title: 'Celebrate who they are.',
    body: 'Not just another year. Tell them what this one meant to you.',
    uses: ['Wishlist', 'Gift card', 'Shop gifts'],
    tone: 'sand',
    panel: 'bg-[#f7ecd6]',
    visual: (
      <div className="flex w-full max-w-[380px] flex-col gap-3.5">
        <div className="flex -rotate-2 flex-col gap-2.5 rounded-[22px] bg-white p-5 shadow-[0_24px_50px_-30px_rgba(30,26,23,0.45)]">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
              ZA
            </span>
            <div className="flex flex-col leading-[1.3]">
              <strong className="text-[15px] text-foreground">Zainab&apos;s wishlist</strong>
              <span className="text-[13px] text-muted-foreground">thirdnod.com/u/zainab</span>
            </div>
          </div>
          {[
            ['A good espresso grinder', '₦48,000'],
            ['Weekend away fund', 'Any amount'],
          ].map(([name, price]) => (
            <div
              key={name}
              className="flex justify-between gap-3 rounded-[14px] bg-[#faf7f4] px-3.5 py-2.5 text-sm text-foreground"
            >
              <span>{name}</span>
              <strong className="shrink-0">{price}</strong>
            </div>
          ))}
        </div>
        <div className="ml-auto w-[230px] rotate-[5deg] rounded-[22px] bg-[linear-gradient(135deg,#c2553a,#8f3420)] p-5 text-white shadow-[0_30px_60px_-30px_rgba(143,52,32,0.7)]">
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] opacity-85">Gift card</span>
          <p className="mt-3 font-heading text-[40px] leading-none">₦10,000</p>
        </div>
      </div>
    ),
  },
  {
    tab: 'A goodbye',
    title: 'Send them off with everyone.',
    body: 'A farewell card the whole team, class or church can sign together.',
    uses: ['Group nods', 'Group gift'],
    tone: 'lilac',
    panel: 'bg-[#f0ecfe]',
    visual: (
      <div className="flex w-full max-w-[380px] flex-col gap-3 rounded-[22px] bg-white p-[22px] shadow-[0_24px_50px_-30px_rgba(75,63,153,0.5)]">
        <span className="self-start rounded-full bg-[#f0ecfe] px-3 py-1 text-xs font-bold text-[#4b3f99]">
          Group nod
        </span>
        <p className="font-heading text-[24px] leading-[1.15] text-foreground">
          Farewell from all of us, Mr. Bello.
        </p>
        <div className="flex items-center">
          {AVATARS.map((c) => (
            <span
              key={c}
              className="-ml-2.5 size-8 rounded-full border-2 border-white first:ml-0"
              style={{ backgroundColor: c }}
            />
          ))}
          <span className="ml-2.5 text-sm text-[#4a423c]">23 people signed</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-[#ece7f8]">
          <div className="h-full w-[92%] rounded-full bg-[#6b5cc7]" />
        </div>
      </div>
    ),
  },
  {
    tab: 'A memory',
    title: "Some memories won't wait.",
    body: "A song, a street, a smell takes you back to someone. Send it while it's fresh.",
    uses: ['Voice notes', 'Video (soon)'],
    tone: 'blush',
    panel: 'bg-[#fbe8e2]',
    visual: (
      <div className="w-full max-w-[360px] rounded-[20px] bg-brand p-[18px] text-white shadow-[0_30px_60px_-30px_rgba(30,26,23,0.6)]">
        <span className="flex items-center gap-2.5 text-sm font-semibold">
          <span className="flex size-[34px] items-center justify-center rounded-full bg-white">
            <Play className="ml-0.5 size-3 fill-brand text-brand" />
          </span>
          0:18 · Voice note for Ada
        </span>
        <span className="mt-3.5 flex h-9 items-center gap-[3px]">
          {WAVE.map((h, i) => (
            <span
              key={i}
              className="wave-bar w-1 rounded-sm bg-white/80"
              style={{ height: h, animationDelay: `${(i % 7) * 90}ms` }}
            />
          ))}
        </span>
      </div>
    ),
  },
  {
    tab: 'In loving memory',
    title: 'Some nods are for the wall.',
    body: "For someone you've lost. Say what they meant, for everyone who loved them.",
    uses: ['Written nods', 'Photos & GIFs'],
    tone: 'dusk',
    panel: 'bg-foreground text-[#f5efe8]',
    dark: true,
    visual: (
      <div className="w-full max-w-[380px] -rotate-2 rounded-[20px] bg-[#fbe8e2] p-5 shadow-[0_24px_50px_-30px_rgba(0,0,0,0.6)]">
        <p className="font-heading text-[22px] leading-[1.2] text-foreground">
          Grandma, every Sunday rice still tastes like yours. You taught us how to love people
          loudly.
        </p>
        <span className="mt-2.5 block text-xs font-bold text-[#a8432b]">In loving memory</span>
      </div>
    ),
  },
]

/** Occasion tabs. Rotate on their own until the visitor picks one. */
export function Moments() {
  const reduced = useReducedMotion()
  const [active, setActive] = useState(0)
  const [auto, setAuto] = useState(true)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (!auto || paused || reduced) return
    const id = setInterval(() => setActive((i) => (i + 1) % MOMENTS.length), ROTATE_MS)
    return () => clearInterval(id)
  }, [auto, paused, reduced])

  const m = MOMENTS[active]

  return (
    <section
      id="moments"
      className="border-t border-border bg-[#faf7f4] px-4 py-16 sm:px-10 sm:py-24 lg:py-[116px]"
    >
      <div className="mx-auto max-w-[1180px]">
        <Reveal className="text-center">
          <h2 className="text-balance font-heading text-[clamp(32px,4.4vw,56px)] font-normal leading-[1.05] text-foreground">
            For every moment that matters.
          </h2>
        </Reveal>

        <div
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <div role="tablist" aria-label="Moments" className="my-7 flex flex-wrap justify-center gap-2">
            {MOMENTS.map((t, i) => (
              <button
                key={t.tab}
                type="button"
                role="tab"
                id={`moment-tab-${i}`}
                aria-selected={i === active}
                aria-controls="moment-panel"
                onClick={() => {
                  setActive(i)
                  setAuto(false)
                }}
                className={cn(
                  'rounded-full border px-5 py-2.5 text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/45',
                  i === active
                    ? 'border-foreground bg-foreground text-white'
                    : 'border-border bg-white text-foreground hover:border-foreground/40',
                )}
              >
                {t.tab}
              </button>
            ))}
          </div>

          <motion.div
            key={active}
            id="moment-panel"
            role="tabpanel"
            aria-labelledby={`moment-tab-${active}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.26, 0.08, 0.25, 1] }}
            className={cn(
              'grid overflow-hidden rounded-[32px] md:min-h-[540px] md:grid-cols-[1.25fr_1fr]',
              m.panel,
            )}
          >
            <Art tone={m.tone} className="flex min-h-[380px] items-center justify-center p-6 sm:p-10">
              <div aria-hidden="true" className="flex w-full justify-center">
                {m.visual}
              </div>
            </Art>
            <div className="flex flex-col justify-center gap-[18px] p-7 sm:p-10 lg:p-14">
              <h3 className="font-heading text-[clamp(34px,4vw,56px)] font-normal leading-none">
                {m.title}
              </h3>
              <p className={cn('max-w-[30ch] text-lg', m.dark ? 'text-[#d6cbc0]' : 'text-[#4a423c]')}>
                {m.body}
              </p>
              <ul className="flex flex-wrap gap-2">
                {m.uses.map((u) => (
                  <li
                    key={u}
                    className={cn(
                      'rounded-full px-3 py-1.5 text-[13px] font-semibold',
                      m.dark ? 'bg-white/12' : 'bg-foreground/[0.07]',
                    )}
                  >
                    {u}
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
