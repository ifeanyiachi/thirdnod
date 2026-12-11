import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { Art, type ArtTone } from './art'
import { Reveal } from './reveal'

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

const TONES: ArtTone[] = ['mint', 'blush', 'lilac', 'peach']

/** One row's worth of cards, with an art tile after every second nod. */
function RowItems({ offset }: { offset: number }) {
  return LATE_NODS.map((_, i) => {
    const n = LATE_NODS[(i + offset) % LATE_NODS.length]
    return (
      <div key={n.to} className="flex shrink-0 gap-[18px]">
        <div
          className={cn(
            'flex min-h-[220px] w-[300px] flex-col justify-between gap-[18px] rounded-[22px] p-6 sm:w-[360px]',
            (i + offset) % 3 === 1 ? 'bg-brand-soft text-foreground' : 'bg-inverse-surface',
          )}
        >
          <span className="flex justify-between gap-3 text-eyebrow uppercase">
            <span className={(i + offset) % 3 === 1 ? 'text-brand-strong' : 'text-brand-inverse'}>
              To {n.to}
            </span>
            <span className={cn('shrink-0', (i + offset) % 3 === 1 ? 'text-muted-foreground' : 'text-inverse-muted')}>{n.later}</span>
          </span>
          <span className="text-title-lg">{n.message}</span>
        </div>
        {i % 2 === 1 && (
          <Art tone={TONES[(i + offset) % TONES.length]} className="h-[220px] w-[240px] rounded-[22px] sm:w-[280px]" />
        )}
      </div>
    )
  })
}

/** Two rows drifting in opposite directions. The second copy makes the loop seamless. */
function Row({ offset, reverse }: { offset: number; reverse?: boolean }) {
  return (
    <div className="landing-marquee-row overflow-hidden">
      <div className={cn('landing-marquee flex w-max gap-[18px]', reverse && 'landing-marquee-reverse')}>
        <div className="flex gap-[18px]">
          <RowItems offset={offset} />
        </div>
        <div className="flex gap-[18px]" aria-hidden="true">
          <RowItems offset={offset} />
        </div>
      </div>
    </div>
  )
}

export function NeverTooLate() {
  return (
    <section
      id="never-too-late"
      className="overflow-hidden bg-foreground py-16 text-inverse sm:py-24 lg:py-[116px]"
    >
      <Reveal className="mx-auto mb-11 max-w-[1100px] px-4 text-center sm:px-10">
        <p className="text-eyebrow uppercase text-brand-inverse">
          It&apos;s never too late
        </p>
        <h2 className="mx-auto mt-3 max-w-[12em] text-balance text-display">
          Give people their flowers now, not later.
        </h2>
        <Link
          to="/wall"
          className="mt-5 inline-block text-body-lg font-semibold text-brand-inverse underline underline-offset-4 hover:text-white"
        >
          Read the wall of nods →
        </Link>
      </Reveal>

      <div className="flex flex-col gap-[18px]">
        <Row offset={0} />
        <Row offset={3} reverse />
      </div>
    </section>
  )
}
