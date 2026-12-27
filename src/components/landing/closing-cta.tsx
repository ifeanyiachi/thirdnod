import { useRef, useState } from 'react'
import { Reveal } from './reveal'
import { SendNodForm } from './send-nod-form'
import { chipVariants } from '@/components/ui/chip'

export const PROMPTS = [
  'A teacher who believed in you',
  'The friend who showed up',
  'Mum or Dad',
  'Someone at work',
  'An old neighbour',
  'Your first boss',
]

/** "A teacher who believed in you" → "Teacher who believed in you? Type their name" */
export function promptPlaceholder(prompt: string) {
  const rest = prompt.replace(/^(A|An|The|Your) /, '')
  return `${rest.charAt(0).toUpperCase()}${rest.slice(1)}? Type their name`
}

export function ClosingCTA() {
  const [picked, setPicked] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <section className="bg-brand px-4 py-[72px] text-brand-foreground sm:px-10 sm:py-24 lg:py-32">
      <Reveal className="mx-auto flex max-w-[1100px] flex-col items-center gap-[22px] text-center">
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
          placeholder={picked ? promptPlaceholder(picked) : 'Their name'}
          className="border-white shadow-[0_24px_50px_-24px_rgba(60,20,10,0.6)]"
        />
        <p className="text-body text-brand-soft">Free to send. They open it from a link.</p>
      </Reveal>
    </section>
  )
}
