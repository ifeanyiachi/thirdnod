import { useRef, useState } from 'react'
import { LogoMark } from '@/components/brand/logo'
import { Reveal } from './reveal'
import { SendNodForm } from './send-nod-form'
import { chipVariants } from '@/components/ui/chip'

const PROMPTS = [
  'The one who always checks on you',
  'The friend who showed up',
  'Mum or Dad',
  'Someone at work',
  'An old neighbour',
  'Someone you’ve lost touch with',
]

export function ClosingCTA() {
  const [picked, setPicked] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <section className="relative overflow-hidden bg-brand px-4 py-[72px] text-brand-foreground sm:px-10 sm:py-24 lg:py-32">
      <LogoMark className="pointer-events-none absolute -right-24 top-16 h-[460px] bg-brand-strong/50 sm:right-[4%] sm:top-24 sm:h-[760px]" />
      <Reveal className="relative mx-auto flex max-w-[1100px] flex-col items-center gap-[22px] text-center">
        <h2 className="max-w-[12em] text-balance text-display">Who came to mind while you read this?</h2>
        <p className="text-title-sm font-normal text-brand-soft">Stuck? Start with one of these.</p>
        <div className="flex max-w-[760px] flex-wrap justify-center gap-2">
          {PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={picked === p}
              onClick={() => {
                setPicked(p)
                inputRef.current?.focus()
              }}
              className={chipVariants({ tone: 'inverse', selected: picked === p })}
            >
              {p}
            </button>
          ))}
        </div>
        <SendNodForm
          id="closing-recipient"
          inputRef={inputRef}
          placeholder={picked ? 'What’s their name?' : 'Their name'}
          className="border-white shadow-[0_24px_50px_-24px_rgba(60,20,10,0.6)]"
        />
        <p className="text-body text-brand-soft">Free to send. They open it from a link.</p>
      </Reveal>
    </section>
  )
}
