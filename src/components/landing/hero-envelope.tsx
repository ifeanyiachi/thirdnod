import { useState } from 'react'
import { motion } from 'motion/react'
import { Gift, Play } from 'lucide-react'
import { LogoMark } from '@/components/brand/logo'
import { SendNodForm } from './send-nod-form'
import { useWeekday } from './use-weekday'

const WAVE = [8, 16, 22, 12, 18, 7, 14, 20, 10, 16, 22, 9, 15, 19, 8, 13]
const EASE = [0.3, 0.9, 0.3, 1] as const

/** What lands at the other end. The envelope opens on load and takes the name you type. */
export function HeroEnvelope({ serverDay }: { serverDay: string }) {
  const day = useWeekday(serverDay)
  const [name, setName] = useState('')
  const [open, setOpen] = useState(true)

  return (
    <header className="relative overflow-hidden bg-[color-mix(in_srgb,var(--info)_24%,white)] px-4 pt-28 sm:px-10 lg:pt-32">
      <div className="mx-auto grid max-w-6xl gap-10 lg:min-h-[720px] lg:grid-cols-[minmax(0,1fr)_540px] lg:gap-12">
        <div className="flex flex-col justify-center gap-6 lg:pb-16">
          <h1 className="max-w-[10em] text-balance text-display-hero text-foreground">
            Make someone’s {day} happy.
          </h1>
          <p className="max-w-[44ch] text-pretty text-title-sm font-normal text-ink-soft">
            When someone crosses your mind, send them a nod: a few words, a voice note, maybe a gift. They open it
            from a link and keep it.
          </p>
          <SendNodForm id="hero-recipient" placeholder="Who came to mind?" onNameChange={setName} className="border-transparent" />
          <p className="text-body text-ink-soft">Completely free. No account needed to open one.</p>
        </div>

        {/* Drawn at 540×640 and scaled down on phones. */}
        <div className="relative h-[410px] sm:h-[640px] lg:h-auto">
          <div className="absolute bottom-0 left-1/2 h-[640px] w-[540px] origin-bottom -translate-x-1/2 scale-[0.64] sm:scale-100">
            <Envelope name={name.trim()} open={open} onToggle={() => setOpen((o) => !o)} />
          </div>
        </div>
      </div>
    </header>
  )
}

function Envelope({ name, open, onToggle }: { name: string; open: boolean; onToggle: () => void }) {
  return (
    <div className="absolute inset-x-0 -bottom-6 h-[350px]">
      {/* Inside of the envelope */}
      <div className="absolute inset-0 rounded-xl bg-brand-deep" />

      {/* Flap: swings up behind the card when open, folds over the front when closed */}
      <motion.svg
        aria-hidden="true"
        viewBox="0 0 540 200"
        className="absolute inset-x-0 top-0 h-[200px] w-full origin-top"
        initial={{ scaleY: 1, zIndex: 30 }}
        animate={open ? { scaleY: -1, zIndex: 0 } : { scaleY: 1, zIndex: 30 }}
        transition={{
          scaleY: { duration: 0.5, delay: open ? 0.5 : 0.45, ease: EASE },
          zIndex: { duration: 0, delay: open ? 0.7 : 0.6 },
        }}
      >
        <motion.path
          d="M0 10 Q0 0 10 0 H530 Q540 0 540 10 L290 188 Q270 202 250 188Z"
          initial={{ fill: '#d9694c' }}
          animate={{ fill: open ? '#a8432b' : '#d9694c' }}
          transition={{ duration: 0, delay: open ? 0.7 : 0.6 }}
        />
      </motion.svg>

      {/* The nod */}
      <motion.div
        className="absolute inset-x-9 top-4 z-10 rounded-lg bg-white p-7 shadow-[0_10px_30px_-12px_rgba(60,20,10,0.45)]"
        // Grows as it rises so its bottom edge stays inside the pocket.
        initial={{ y: 0, height: 320 }}
        animate={{ y: open ? -262 : 0, height: open ? 460 : 320 }}
        transition={{ duration: 0.75, delay: open ? 0.9 : 0, ease: EASE }}
      >
        <p className="text-title-lg text-foreground">
          I really enjoyed dinner last night. You were the sweetest. I miss you.
        </p>
        <div className="mt-5 flex items-center gap-3.5 rounded-full bg-contributor-soft p-2 pr-5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-contributor">
            <Play aria-hidden="true" className="ml-0.5 size-4 fill-white text-white" />
          </span>
          <span aria-hidden="true" className="flex h-6 flex-1 items-center gap-1">
            {WAVE.map((h, i) => (
              <span key={i} className="w-1 rounded-sm bg-contributor" style={{ height: h }} />
            ))}
          </span>
          <span className="text-body-sm font-semibold tabular-nums text-contributor-strong">0:18</span>
        </div>
        <p className="mt-4 flex items-center gap-2.5 text-body-lg font-semibold text-foreground">
          <Gift aria-hidden="true" className="size-5 text-brand" />
          A ₦10,000 gift card
        </p>
      </motion.div>

      {/* Front pocket */}
      <svg aria-hidden="true" viewBox="0 0 540 350" className="absolute inset-0 z-20 size-full">
        <path d="M0 4 L250 172 Q270 184 290 172 L540 4 V350 H0Z" fill="#c2553a" />
        <path d="M0 350 L236 166 M540 350 L304 166" stroke="#a8432b" strokeWidth="2" fill="none" />
      </svg>

      <p className="absolute inset-x-10 bottom-[84px] z-20 truncate text-center text-headline text-white">
        {name ? `For ${name}` : 'For someone you love'}
      </p>

      {/* Seal */}
      <button
        type="button"
        onClick={onToggle}
        aria-label={open ? 'Close the envelope' : 'Open the envelope'}
        className="absolute left-1/2 top-[146px] z-40 flex size-[72px] -translate-x-1/2 items-center justify-center rounded-full bg-highlight shadow-[0_4px_10px_rgba(60,20,10,0.35)] transition-transform hover:scale-105 active:scale-95 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-white"
      >
        <LogoMark className="h-9 bg-brand-strong" />
      </button>
    </div>
  )
}
