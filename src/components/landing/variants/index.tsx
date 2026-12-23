import { Fragment, useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ClosingCTA } from '../closing-cta'
import { HeroWall } from '../hero-wall'
import { ClosingEnvelope, ClosingFaces, ClosingQuiet, ClosingSentence } from './closing'
import { HeroCard } from './hero-card'
import { HeroEnvelope } from './hero-envelope'
import { HeroQuestion } from './hero-question'
import { HeroWindows } from './hero-windows'
import type { SectionKey, VariantPicks } from './picks'

type Option = { name: string; render: (headline: number) => React.ReactNode }

/** Page order. The first option is what's live now; the rest are a, b, c, d in the URL. */
const SECTIONS: { key: SectionKey; label: string; options: Option[] }[] = [
  {
    key: 'hero',
    label: 'Hero',
    options: [
      { name: 'Current', render: (h) => <HeroWall headline={h} /> },
      { name: 'Card', render: () => <HeroCard /> },
      { name: 'Question', render: (h) => <HeroQuestion initial={h} /> },
      { name: 'Envelope', render: () => <HeroEnvelope /> },
      { name: 'Windows', render: (h) => <HeroWindows headline={h} /> },
    ],
  },
  {
    key: 'closing',
    label: 'Closing',
    options: [
      { name: 'Current', render: () => <ClosingCTA /> },
      { name: 'Sentence', render: () => <ClosingSentence /> },
      { name: 'Quiet', render: () => <ClosingQuiet /> },
      { name: 'Envelope', render: () => <ClosingEnvelope /> },
      { name: 'Faces', render: () => <ClosingFaces /> },
    ],
  },
]

const LETTERS = ['', 'a', 'b', 'c', 'd']
const optionIndex = (picks: VariantPicks, key: SectionKey) => Math.max(0, LETTERS.indexOf(picks[key] ?? ''))

/** Dev-only: the hero and closing with their variations. Delete this folder once they're chosen. */
export default function LandingVariants({ picks, headline, children }: { picks: VariantPicks; headline: number; children: React.ReactNode }) {
  const [hero, closing] = SECTIONS.map((s) => {
    const i = optionIndex(picks, s.key)
    return (
      <div key={s.key} data-variant-section={s.key}>
        <Fragment key={i}>{s.options[i].render(headline)}</Fragment>
      </div>
    )
  })
  return (
    <>
      {hero}
      {children}
      {closing}
      <Switcher picks={picks} />
    </>
  )
}

const sectionEl = (key: SectionKey) => document.querySelector(`[data-variant-section="${key}"]`)

/** Follows the section in the middle of the screen; picks are kept in the URL. */
function Switcher({ picks }: { picks: VariantPicks }) {
  const navigate = useNavigate()
  const [at, setAt] = useState(0)
  const section = SECTIONS[at]
  const chosen = optionIndex(picks, section.key)

  useEffect(() => {
    const update = () => {
      const middle = window.innerHeight / 2
      const passed = SECTIONS.filter((s) => (sectionEl(s.key)?.getBoundingClientRect().top ?? Infinity) <= middle)
      setAt(Math.max(0, passed.length - 1))
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  const step = 'flex size-9 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-white'

  return (
    <aside aria-label="Section variations" className="fixed bottom-3 left-1/2 z-50 w-max max-w-[calc(100vw-16px)] -translate-x-1/2 rounded-3xl bg-foreground p-1.5 text-white shadow-lg ring-1 ring-white/25 lg:flex lg:items-center lg:gap-2">
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Previous section" disabled={at === 0} onClick={() => sectionEl(SECTIONS[at - 1].key)?.scrollIntoView()} className={step}>
          <ChevronUp className="size-4" />
        </button>
        <button type="button" aria-label="Next section" disabled={at === SECTIONS.length - 1} onClick={() => sectionEl(SECTIONS[at + 1].key)?.scrollIntoView()} className={step}>
          <ChevronDown className="size-4" />
        </button>
        <span className="min-w-[150px] px-1 text-body-sm font-semibold">{section.label}</span>
      </div>
      <div role="group" aria-label={`${section.label} variations`} className="flex gap-1">
        {section.options.map((o, i) => (
          <button
            key={o.name}
            type="button"
            aria-pressed={i === chosen}
            onClick={() =>
              void navigate({
                to: '/',
                search: (prev) => ({ ...prev, [section.key]: LETTERS[i] || undefined }),
                replace: true,
                resetScroll: false,
              })
            }
            className={cn(
              'h-9 whitespace-nowrap rounded-full px-3 text-caption font-semibold focus-visible:outline-2 focus-visible:outline-white',
              i === chosen ? 'bg-white text-foreground' : 'hover:bg-white/15',
            )}
          >
            {i === 0 ? o.name : (
              <>
                {LETTERS[i].toUpperCase()}
                <span className="hidden lg:inline">: {o.name}</span>
              </>
            )}
          </button>
        ))}
      </div>
    </aside>
  )
}
