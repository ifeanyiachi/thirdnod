import { Lock } from 'lucide-react'
import { SendNodForm } from '@/components/landing/send-nod-form'
import { cn } from '@/lib/utils'

const WAVE = [30, 62, 96, 48, 120, 76, 150, 104, 58, 132, 88, 40, 112, 70, 34, 84, 52, 24]

function FreeVisual() {
  return (
    <svg viewBox="0 0 300 180" className="w-full max-w-[420px]" aria-hidden="true">
      <text x="0" y="158" fontSize="190" fontWeight="700" letterSpacing="-8" fill="currentColor">
        ₦0
      </text>
    </svg>
  )
}

/** A plain month with nothing marked on it, except the day you thought of them. */
function AnyDayVisual() {
  return (
    <div aria-hidden="true" className="grid w-full max-w-[380px] grid-cols-7 gap-2">
      {Array.from({ length: 28 }, (_, i) => (
        <span
          key={i}
          className={cn(
            'flex aspect-square items-center justify-center rounded-full text-body font-semibold tabular-nums',
            i === 15 ? 'bg-contributor text-white' : 'bg-white text-contributor-strong',
          )}
        >
          {i + 1}
        </span>
      ))}
    </div>
  )
}

function VoiceVisual() {
  return (
    <div aria-hidden="true" className="flex h-40 w-full max-w-[420px] items-center justify-between">
      {WAVE.map((h, i) => (
        <span key={i} className="w-2 rounded-full bg-brand-inverse sm:w-3" style={{ height: h }} />
      ))}
    </div>
  )
}

function PrivateVisual() {
  return (
    <div aria-hidden="true" className="grid w-full max-w-[380px] grid-cols-3 gap-3">
      {Array.from({ length: 6 }, (_, i) => (
        <span
          key={i}
          className={cn(
            'flex aspect-[4/5] flex-col justify-center gap-2 rounded-xl p-4',
            i === 4 ? 'items-center bg-foreground text-highlight' : 'bg-white',
          )}
        >
          {i === 4 ? (
            <Lock className="size-7" />
          ) : (
            ['w-full', 'w-4/5', 'w-3/5'].map((w) => <span key={w} className={cn('h-1.5 rounded-full bg-paper-edge', w)} />)
          )}
        </span>
      ))}
    </div>
  )
}

function LinkVisual() {
  return (
    <div aria-hidden="true" className="w-full max-w-[380px] rounded-3xl rounded-bl-md bg-white p-5 text-foreground">
      <p className="text-title">Chidi sent you a nod</p>
      <p className="mt-1 text-body-lg text-muted-foreground">Tap to open it</p>
    </div>
  )
}

const BELIEFS: { belief: string; proof: string; visual: () => React.ReactNode; className: string }[] = [
  {
    belief: 'Saying thank you shouldn’t cost anything.',
    proof: 'So sending a nod is free. You only pay if you add a gift, or a printed or handwritten copy.',
    visual: FreeVisual,
    className: 'bg-brand text-white',
  },
  {
    belief: 'You don’t need an occasion.',
    proof: 'So a nod doesn’t wait for a birthday. It can be for a lift home, a loan in a bad month, or a teacher from fourteen years ago. The day you think of them is the right day.',
    visual: AnyDayVisual,
    className: 'bg-contributor-soft text-foreground',
  },
  {
    belief: 'Some things have to be said out loud.',
    proof: 'So a nod can carry your voice, for up to a minute. Pauses, laughing and all.',
    visual: VoiceVisual,
    className: 'bg-foreground text-white',
  },
  {
    belief: 'Not every thank you needs an audience.',
    proof: 'So you decide who sees it. Put a nod on the wall for everyone, or keep it between the two of you. If a gift came with it, the wall never says what it was.',
    visual: PrivateVisual,
    className: 'bg-highlight text-foreground',
  },
  {
    belief: 'Nobody should have to sign up to be thanked.',
    proof: 'So they open your nod from a link, on any phone or computer. No app and no account.',
    visual: LinkVisual,
    className: 'bg-info-strong text-white',
  },
]

/** Version B: five beliefs, each with the product decision it led to. Bands stack over each other as you scroll. */
export function AboutBeliefs() {
  return (
    <>
      <header className="bg-white px-4 pb-20 pt-36 sm:px-10 sm:pb-28 sm:pt-48">
        <div className="mx-auto max-w-6xl">
          <h1 className="max-w-[11em] text-balance text-display-lg text-foreground">Say it while they can hear it.</h1>
          <p className="mt-8 max-w-[46ch] text-pretty text-title font-normal text-ink-soft">
            People do kind things for us and never find out what it meant. Thirdnod exists so they find out. Here&apos;s what
            we believe, and what we built because of it.
          </p>
        </div>
      </header>

      <div className="bg-white">
        {BELIEFS.map((b) => (
          <section
            key={b.belief}
            className={cn('flex items-center px-4 py-20 sm:px-10 md:sticky md:top-0 md:min-h-screen md:rounded-t-[36px]', b.className)}
          >
            <div className="mx-auto grid w-full max-w-6xl items-center gap-12 md:grid-cols-[1.25fr_1fr] md:gap-20">
              <div>
                <h2 className="max-w-[11em] text-balance text-display-hero">{b.belief}</h2>
                <p className="mt-6 max-w-[44ch] text-pretty text-title font-normal">{b.proof}</p>
              </div>
              <b.visual />
            </div>
          </section>
        ))}
      </div>

      <section className="relative bg-white md:rounded-t-[36px] px-4 py-20 sm:px-10 sm:py-28">
        <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-2 md:gap-20">
          <p className="max-w-[24em] text-title-lg text-foreground">
            We&apos;re Thirdnod Limited, based in Lagos, Nigeria. We make it easier to tell someone what they
            did for you.
          </p>
          <div>
            <h2 className="text-title-lg text-foreground">Believe it too? Tell someone.</h2>
            <SendNodForm id="about-recipient" placeholder="Their name" className="mt-5" />
          </div>
        </div>
      </section>
    </>
  )
}
