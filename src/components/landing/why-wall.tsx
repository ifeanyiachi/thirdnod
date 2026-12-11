import { ArtSlideshow } from './art'
import { Reveal } from './reveal'

const REASONS = [
  'Quiet heroes get the credit they never asked for.',
  'It reminds everyone of the people in their own story.',
  'Some things are just for them. Keep any nod private.',
]

export function WhyWall() {
  return (
    <section id="why-wall" className="px-4 py-16 sm:px-10 sm:py-24 lg:py-[116px]">
      <div className="mx-auto grid max-w-[1100px] items-center gap-10 md:grid-cols-2 md:gap-16 lg:gap-20">
        <div>
          <Reveal>
            <p className="text-eyebrow uppercase text-brand-strong">
              Why it&apos;s on a wall
            </p>
            <h2 className="mt-3 text-balance text-display text-foreground">
              When one person is seen, everyone remembers someone.
            </h2>
          </Reveal>
          <Reveal y={12} duration={0.5} delay={0.14}>
            <ol className="mt-7">
              {REASONS.map((r, i) => (
                <li
                  key={r}
                  className="flex items-baseline gap-4 border-t border-border py-3.5 text-title-sm text-foreground last:border-b font-normal"
                >
                  <span className="text-body-sm font-bold text-brand-strong">0{i + 1}</span>
                  {r}
                </li>
              ))}
            </ol>
          </Reveal>
        </div>

        {/* Illustration of the composer's wall setting, not a working control. */}
        <Reveal y={24} scale={0.97} delay={0.15}>
          <div aria-hidden="true">
            <ArtSlideshow tones={['blush', 'mint', 'lilac', 'sand']} className="aspect-[4/5] rounded-[28px]">
              <div className="absolute inset-x-[22px] bottom-[22px] flex items-center justify-between gap-4 rounded-[14px] border border-border bg-white px-4 py-3.5">
                <span className="flex flex-col">
                  <strong className="text-body-lg text-foreground">Show on the wall of nods</strong>
                  <span className="text-body-sm text-muted-foreground">
                    Turn off to keep it private between you two.
                  </span>
                </span>
                <span className="relative h-7 w-12 shrink-0 rounded-full bg-brand">
                  <span className="absolute right-[3px] top-[3px] size-[22px] rounded-full bg-white" />
                </span>
              </div>
            </ArtSlideshow>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
