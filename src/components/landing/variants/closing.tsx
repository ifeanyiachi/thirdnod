import { useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { LogoMark } from '@/components/brand/logo'
import { PROMPTS, promptPlaceholder } from '../closing-cta'
import { SendNodForm } from '../send-nod-form'
import { Person } from './hero-windows'
import { FOCUS, Section } from './shared'

const HEADING = 'Who came to mind while you read this?'
const FREE = 'Free to send. They open it from a link.'

/* ─── A: finish the sentence ────────────────────────────────────────────── */

const WHO = ['my old teacher', 'my mum', 'my dad', 'a good friend', 'a workmate', 'a neighbour', 'my first boss']

export function ClosingSentence() {
  const [who, setWho] = useState(WHO[0])
  return (
    <Section id="closing" className="bg-highlight">
      <h2 className="text-title-lg text-foreground">{HEADING}</h2>
      <div className="mt-6 text-display text-foreground sm:text-display-lg">
        <label htmlFor="closing-who" className="block">It was</label>
        <span className="relative mt-1 block border-b-4 border-foreground">
          <select
            id="closing-who"
            value={who}
            onChange={(e) => setWho(e.target.value)}
            className={cn('w-full cursor-pointer h-[1.5em] appearance-none truncate bg-transparent pr-14 text-brand-strong sm:pr-20', FOCUS)}
          >
            {WHO.map((w) => <option key={w} className="bg-white text-body-lg text-foreground">{w}</option>)}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-1 top-1/2 size-9 -translate-y-1/2 sm:size-14" />
        </span>
      </div>
      <div className="mt-10 grid items-center gap-5 lg:grid-cols-[520px_1fr] lg:gap-8">
        <SendNodForm id="closing-recipient" placeholder="What’s their name?" className="border-transparent" />
        <p className="text-body-lg text-ink-soft">{FREE}</p>
      </div>
    </Section>
  )
}

/* ─── B: last word, nothing else ────────────────────────────────────────── */

export function ClosingQuiet() {
  return (
    <section id="closing" className="relative overflow-hidden bg-foreground px-4 py-24 text-white sm:px-10 sm:py-36">
      <LogoMark className="absolute -bottom-24 -left-16 h-[420px] !bg-inverse-surface sm:left-[4%] sm:h-[680px]" />
      <div className="relative mx-auto max-w-6xl lg:pl-[36%]">
        <h2 className="max-w-[9em] text-balance text-display-lg">{HEADING}</h2>
        <SendNodForm id="closing-recipient" placeholder="Their name" className="mt-10 border-transparent" />
        <p className="mt-5 text-body-lg text-inverse-muted">{FREE}</p>
      </div>
    </section>
  )
}

/* ─── C: address the envelope ───────────────────────────────────────────── */

export function ClosingEnvelope() {
  const navigate = useNavigate()
  const [name, setName] = useState('')

  function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    void navigate({
      to: '/nods/new',
      search: { draftId: undefined, fromCart: undefined, recipientName: name.trim() || undefined, recipientEmail: undefined },
    })
  }

  return (
    <Section id="closing" className="bg-contributor">
      <h2 className="mx-auto max-w-[12em] text-balance text-center text-display text-white">{HEADING}</h2>
      <form onSubmit={handleSubmit} className="relative mx-auto mt-12 flex min-h-[380px] max-w-[860px] flex-col justify-end rounded-lg bg-paper p-6 shadow-[0_50px_80px_-40px_rgba(20,10,60,0.8)] sm:min-h-[460px] sm:p-12">
        {/* Airmail edge */}
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-3 rounded-t-lg bg-[repeating-linear-gradient(115deg,var(--brand)_0_22px,var(--paper)_22px_38px,var(--info)_38px_60px,var(--paper)_60px_76px)]" />
        <div aria-hidden="true" className="absolute right-6 top-9 flex items-center sm:right-12 sm:top-14">
          <svg viewBox="0 0 150 80" className="-mr-5 w-28 text-foreground/50 sm:w-36">
            <circle cx="40" cy="40" r="34" fill="none" stroke="currentColor" strokeWidth="3" />
            <circle cx="40" cy="40" r="24" fill="none" stroke="currentColor" strokeWidth="2" />
            {[22, 34, 46, 58].map((y) => <path key={y} d={`M78 ${y} q9 -7 18 0 t18 0 t18 0 t18 0`} fill="none" stroke="currentColor" strokeWidth="3" />)}
          </svg>
          <span className="flex h-28 w-22 rotate-2 items-center justify-center bg-brand outline-4 -outline-offset-8 outline-white/70 sm:h-32 sm:w-26">
            <LogoMark className="h-14 bg-white" />
          </span>
        </div>
        <div className="flex items-baseline gap-4 text-display text-foreground sm:pr-20">
          <label htmlFor="closing-recipient">To</label>
          <input
            id="closing-recipient"
            type="text"
            maxLength={255}
            autoComplete="off"
            placeholder="their name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full min-w-0 flex-1 rounded-none border-b-2 border-foreground/40 bg-transparent pb-1 text-contributor-strong placeholder:text-muted-foreground/80 focus:border-contributor focus:outline-none"
          />
        </div>
        <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
          <button type="submit" className={cn('h-14 shrink-0 rounded-full bg-foreground px-8 text-body-lg font-semibold text-white hover:bg-ink-soft', FOCUS)}>
            Send a nod
          </button>
          <p className="text-body-lg text-ink-soft">{FREE}</p>
        </div>
      </form>
    </Section>
  )
}

/* ─── D: a row of faces ─────────────────────────────────────────────────── */

const FACES = [
  { skin: '#8a5238', hair: '#6b5cc7', top: '#2d8a5e', bg: '#c9bdf0' },
  { skin: '#a8694a', hair: '#1e1a17', top: '#c2553a', bg: '#b9d3ee' },
  { skin: '#6e3f2b', hair: '#c2553a', top: '#ffffff', bg: '#f2b8a6' },
  { skin: '#c98b6b', hair: '#7d2f1d', top: '#3d73b8', bg: '#ffe9a8' },
  { skin: '#7a4630', hair: '#9b918a', top: '#b58a2e', bg: '#a9cfbd' },
  { skin: '#8a5238', hair: '#1e1a17', top: '#1e1a17', bg: '#e9c99a' },
]

export function ClosingFaces() {
  const [picked, setPicked] = useState<number | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <section id="closing" className="bg-white pt-16 sm:pt-24">
      <div className="mx-auto flex max-w-[820px] flex-col items-center px-4 text-center">
        <h2 className="max-w-[11em] text-balance text-display text-foreground">{HEADING}</h2>
        <SendNodForm
          id="closing-recipient"
          inputRef={inputRef}
          placeholder={picked === null ? 'Their name' : promptPlaceholder(PROMPTS[picked])}
          className="mt-8 border-foreground/40"
        />
        <p className="mt-4 text-body-lg text-ink-soft">{FREE} Stuck? Start with one of these.</p>
      </div>
      <div className="mt-12 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {PROMPTS.map((p, i) => (
          <button
            key={p}
            type="button"
            aria-pressed={picked === i}
            onClick={() => {
              setPicked(i)
              inputRef.current?.focus()
            }}
            className="group flex flex-col justify-between overflow-hidden text-foreground focus-visible:outline-3 focus-visible:-outline-offset-6 focus-visible:outline-foreground"
            style={{ backgroundColor: FACES[i].bg }}
          >
            <span className={cn('w-full px-4 pt-6 text-balance text-title-sm', picked === i && 'underline decoration-3 underline-offset-4')}>{p}</span>
            <span className={cn('mx-auto mt-4 block w-[82%] transition-transform duration-300 group-hover:translate-y-0', picked === i ? 'translate-y-0' : 'translate-y-5')}>
              <Person {...FACES[i]} />
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
