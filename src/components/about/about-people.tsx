import { Link } from '@tanstack/react-router'
import { Art, type ArtTone } from '@/components/landing/art'
import { SendNodForm } from '@/components/landing/send-nod-form'
import { cn } from '@/lib/utils'
import { ToFill } from './to-fill'

const VALUES = [
  {
    letter: 'N',
    title: 'Notice',
    body: 'Most kindness is quiet. Someone waits for you, covers for you, remembers. We try to be people who catch it, and to build things that help you catch it too.',
    className: 'bg-brand text-white',
  },
  {
    letter: 'O',
    title: 'Out loud',
    body: 'A thank you you only think is one they never get. We say it to each other, plainly and by name, and we make it easy for you to do the same.',
    className: 'bg-contributor text-white',
  },
  {
    letter: 'D',
    title: 'Don’t wait',
    body: 'There’s no perfect moment and no perfect wording. A short nod today is worth more than a lovely speech you never give.',
    className: 'bg-highlight text-foreground',
  },
]

const TEAM: ArtTone[] = ['mint', 'peach', 'lilac', 'sand']

/** Version C: photo-led. The people, how it started, and values that spell NOD. */
export function AboutPeople() {
  return (
    <>
      <header className="bg-sand px-4 pt-32 sm:px-10 sm:pt-40">
        <div className="mx-auto max-w-6xl">
          <div className="grid items-end gap-6 md:grid-cols-[1.4fr_1fr] md:gap-16">
            <h1 className="max-w-[11em] text-balance text-display-hero text-foreground">
              We help people tell each other what they meant.
            </h1>
            <p className="max-w-[40ch] text-pretty text-title-sm font-normal text-ink-soft">
              Thirdnod is where you send a nod: a few words, a voice note, maybe a gift, to someone who crossed your mind.
              We make it in Lagos.
            </p>
          </div>
          <Art tone="blush" className="-mb-16 mt-12 aspect-[4/3] rounded-[28px] sm:-mb-24 sm:aspect-[21/9]">
            <ToFill className="absolute bottom-4 left-4 text-body">Photo: the team together in Lagos</ToFill>
          </Art>
        </div>
      </header>

      <section className="bg-white px-4 pb-20 pt-32 sm:px-10 sm:pb-28 sm:pt-48">
        <div className="mx-auto grid max-w-6xl gap-8 md:grid-cols-[1fr_1.4fr] md:gap-16">
          <h2 className="text-display text-foreground">How it started</h2>
          <div className="max-w-[60ch] space-y-5 text-title-sm font-normal leading-relaxed text-ink-soft">
            <p>
              Everyone we know has a person they never properly thanked. The aunt who paid the school fees. The coach who
              drove them to every away game. The colleague who took the blame.
            </p>
            <p>
              <ToFill className="block px-4 py-3 text-body-lg">
                To write: when Thirdnod began, who started it, and the thank you that set it off.
              </ToFill>
            </p>
            <p>
              Now anyone can send a nod for free, on their own or as a group, and keep it private or share it on{' '}
              <Link to="/wall" className="font-semibold text-brand-strong underline underline-offset-4">
                the wall of nods
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="about-values" className="bg-white px-4 pb-20 sm:px-10 sm:pb-28">
        <div className="mx-auto max-w-6xl">
          <h2 id="about-values" className="text-display text-foreground">
            What we hold each other to
          </h2>
          <div className="mt-10 grid overflow-hidden rounded-[28px] md:grid-cols-3">
            {VALUES.map((v) => (
              <div key={v.letter} className={cn('flex flex-col px-6 pb-9 pt-6 sm:px-8', v.className)}>
                <svg viewBox="0 0 200 170" aria-hidden="true" className="h-40 self-start md:h-auto md:w-full">
                  <text x="-8" y="156" fontSize="200" fontWeight="700" fill="currentColor">
                    {v.letter}
                  </text>
                </svg>
                <h3 className="mt-6 text-title-lg">{v.title}</h3>
                <p className="mt-2 max-w-[40ch] text-body-lg">{v.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="about-team" className="bg-contributor-soft px-4 py-20 sm:px-10 sm:py-28">
        <div className="mx-auto max-w-6xl">
          <h2 id="about-team" className="text-display text-foreground">
            Who we are, and who we&apos;d thank
          </h2>
          <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
            {TEAM.map((tone) => (
              <li key={tone}>
                <Art tone={tone} className="aspect-[4/5] rounded-t-full" />
                <p className="mt-4 text-title-sm">
                  <ToFill>Name, role</ToFill>
                </p>
                <p className="mt-3 text-body-lg text-ink-soft">
                  <ToFill className="block">Who they&apos;d thank, and what for</ToFill>
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bg-white px-4 py-20 sm:px-10 sm:py-28">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="max-w-[14em] text-balance text-display text-foreground">Your turn. Who would you thank?</h2>
            <p className="mt-3 text-body-lg text-ink-soft">
              Or{' '}
              <Link to="/contact" className="font-semibold text-brand-strong underline underline-offset-4">
                write to us
              </Link>{' '}
              about working together.
            </p>
          </div>
          <SendNodForm id="about-recipient" placeholder="Their name" className="md:max-w-[440px]" />
        </div>
      </section>
    </>
  )
}
