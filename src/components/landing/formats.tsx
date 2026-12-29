import { Reveal } from './reveal'
import { TextArt, VideoArt, VoiceArt } from './format-art'
import { Badge } from '@/components/ui/badge'

const FORMATS: { title: string; body: string; soon?: boolean; art: () => React.ReactNode }[] = [
  {
    title: 'Write it',
    body: 'Put it in your own words, then pick the paper, font and background that suit them.',
    art: TextArt,
  },
  {
    title: 'Say it',
    body: 'Record a voice note up to a minute long. Hearing you say it, pauses and all, lands differently.',
    art: VoiceArt,
  },
  {
    title: 'Show it',
    soon: true,
    body: 'Look them in the eye and say it. A short video they can replay whenever they need it.',
    art: VideoArt,
  },
]

/** "Say it however it comes out": three illustrated cards, one per kind of nod. */
export function FormatsSection() {
  return (
    <section id="formats" className="border-y border-border bg-white px-4 py-16 sm:px-10 sm:py-24">
      <div className="mx-auto max-w-[1100px]">
        <Reveal className="max-w-[640px]">
          <p className="text-eyebrow uppercase text-brand-strong">Nod by text, voice or video</p>
          <h2 className="mt-3 text-balance text-display text-foreground">Say it however it comes out.</h2>
          <p className="mt-3 max-w-[52ch] text-body-lg text-ink-soft">
            Some things you write. Some things you have to say out loud.
          </p>
        </Reveal>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {FORMATS.map((f, i) => (
            <Reveal key={f.title} y={24} scale={0.97} delay={0.1 * (i + 1)} className="h-full">
              <article className="flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-background">
                <div className="relative aspect-[4/3]">
                  <f.art />
                </div>
                <div className="flex flex-col gap-2 px-6 pb-7 pt-5">
                  <h3 className="flex flex-wrap items-center gap-2.5 text-title text-foreground sm:text-title-lg sm:font-semibold">
                    {f.title}
                    {f.soon && (
                      <Badge variant="count" shape="pill" className="bg-foreground text-white">
                        Coming soon
                      </Badge>
                    )}
                  </h3>
                  <p className="text-body text-ink-soft">{f.body}</p>
                </div>
              </article>
            </Reveal>
          ))}
        </div>

        <p className="mt-7 text-center text-body-lg text-ink-soft">
          Use one, or put them together. One nod can carry your words, a voice note and a gift.
        </p>
      </div>
    </section>
  )
}
