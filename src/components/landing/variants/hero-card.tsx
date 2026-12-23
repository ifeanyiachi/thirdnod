import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { LogoMark } from '@/components/brand/logo'

const EXAMPLES = [
  'You paid my WAEC fees and never mentioned it once. I’m mentioning it.',
  'You covered my rent the month I lost my job. I’m okay now. I haven’t forgotten.',
  'You drove me to every away game when my dad couldn’t. I coach kids now.',
]

/** Variation A: the hero is the card. You fill in the "Dear ___" line to start. */
export function HeroCard() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [example, setExample] = useState(0)

  function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    void navigate({
      to: '/nods/new',
      search: { draftId: undefined, fromCart: undefined, recipientName: name.trim() || undefined, recipientEmail: undefined },
    })
  }

  return (
    <header className="relative overflow-hidden bg-brand px-4 pt-28 sm:px-10 sm:pt-36">
      <h1 className="mx-auto max-w-[14em] text-balance text-center text-display-hero text-white">
        Thought of someone just now? Let them know.
      </h1>

      <form
        onSubmit={handleSubmit}
        className="relative mx-auto mt-10 max-w-[860px] rounded-t-xl bg-paper px-6 pb-10 pt-8 shadow-[0_-10px_60px_-10px_rgba(60,20,10,0.5)] sm:mt-14 sm:px-14 sm:pb-14 sm:pt-12"
      >
        {/* Stamp */}
        <div aria-hidden="true" className="absolute right-6 top-6 hidden rotate-3 border-4 border-dotted border-paper bg-brand-soft p-1.5 outline-1 outline-brand-edge sm:right-12 sm:top-10 sm:block">
          <div className="flex h-20 w-16 items-center justify-center bg-brand">
            <LogoMark className="h-11 bg-white" />
          </div>
        </div>

        <div className="flex items-baseline gap-3 text-display text-foreground sm:mr-32 sm:gap-4">
          <label htmlFor="hero-recipient">Dear</label>
          <input
            id="hero-recipient"
            type="text"
            maxLength={255}
            autoComplete="off"
            placeholder="their name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full min-w-0 flex-1 rounded-none border-b-2 border-foreground/30 bg-transparent pb-1 text-brand-strong placeholder:text-muted-foreground/70 focus:border-brand focus:outline-none"
          />
        </div>

        <p aria-live="polite" className="mt-7 min-h-[4.2em] max-w-[30em] text-pretty text-title-lg font-medium text-ink-soft sm:min-h-[2.6em]">
          {EXAMPLES[example]}
        </p>
        <button
          type="button"
          onClick={() => setExample((i) => (i + 1) % EXAMPLES.length)}
          className="mt-3 rounded-sm py-1 text-body font-semibold text-brand-strong underline underline-offset-4 hover:text-brand-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          Show me another example
        </button>

        <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
          <button
            type="submit"
            className="h-14 shrink-0 rounded-full bg-foreground px-8 text-body-lg font-semibold text-white transition-colors hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Send a nod
          </button>
          <p className="max-w-[40ch] text-body text-muted-foreground">
            Add a voice note or a gift if you like. It’s free to send, and they don’t need an account to open it.
          </p>
        </div>
      </form>
    </header>
  )
}
