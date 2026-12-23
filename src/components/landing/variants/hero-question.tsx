import { useState } from 'react'
import { motion } from 'motion/react'
import { RefreshCw } from 'lucide-react'
import { LogoMark } from '@/components/brand/logo'
import { SendNodForm } from '../send-nod-form'

/** Each question has its own ground; the mark sits on it in a deeper shade. */
const QUESTIONS = [
  { text: 'Who picked up when you called at 2am?', ground: '#c9bdf0', mark: '#b5a6e8' },
  { text: 'Who paid your school fees and never mentioned it?', ground: '#f5d58a', mark: '#eec566' },
  { text: 'Who believed in you before you did?', ground: '#f2b8a6', mark: '#eba48e' },
  { text: 'Who covered your rent the month it all went wrong?', ground: '#a9cfbd', mark: '#93bfaa' },
  { text: 'Who still laughs at your worst jokes?', ground: '#b9d3ee', mark: '#a2c3e5' },
]

/** Variation B: one big question that brings a person to mind. Ask for another until it does. */
export function HeroQuestion({ initial }: { initial: number }) {
  const [index, setIndex] = useState(initial % QUESTIONS.length)
  // The first question is plain server-rendered text; only the ones you ask for animate in.
  const [asked, setAsked] = useState(false)
  const q = QUESTIONS[index]

  return (
    <header
      className="relative flex min-h-[min(860px,100svh)] flex-col overflow-hidden px-4 pb-10 pt-28 transition-colors duration-500 sm:px-10 sm:pb-14 sm:pt-36"
      style={{ backgroundColor: q.ground }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-16 sm:right-[4%] sm:top-24 [&>span]:!bg-(--mark) [&>span]:transition-colors [&>span]:duration-500"
        style={{ '--mark': q.mark } as React.CSSProperties}
      >
        <LogoMark className="h-[460px] sm:h-[760px]" />
      </div>

      <div className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col justify-between gap-10">
        <div aria-live="polite" className="min-h-[4.3em] text-display-lg">
          <motion.h1
            key={index}
            initial={asked ? { opacity: 0, y: 28 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-[11em] text-balance text-foreground"
          >
            {q.text}
          </motion.h1>
        </div>

        <div className="grid items-end gap-8 md:grid-cols-[minmax(0,520px)_auto] md:justify-between">
          <div>
            <p className="mb-5 max-w-[42ch] text-title-sm font-normal text-foreground">
              Send them a nod: a few words, a voice note, maybe a gift. It’s free, and they open it from a link.
            </p>
            <SendNodForm id="hero-recipient" placeholder="Their name" className="border-transparent" />
          </div>
          <button
            type="button"
            onClick={() => {
              setAsked(true)
              setIndex((i) => (i + 1) % QUESTIONS.length)
            }}
            className="group inline-flex h-14 items-center justify-center gap-2.5 rounded-full border-2 border-foreground px-6 text-body-lg font-semibold text-foreground transition-colors hover:bg-foreground hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground"
          >
            <RefreshCw aria-hidden="true" className="size-4 transition-transform duration-300 group-hover:rotate-90" />
            Ask me another
          </button>
        </div>
      </div>
    </header>
  )
}
