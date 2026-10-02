import { Reveal } from './reveal'

const LATE_NODS = [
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
    to: 'Chidi',
    later: '3 years later',
    message: "You covered my rent the month I lost my job. I'm okay now. Thank you.",
  },
]

export function NeverTooLate() {
  return (
    <section
      id="never-too-late"
      className="bg-foreground px-4 py-16 text-[#f5efe8] sm:px-10 sm:py-24 lg:py-[116px]"
    >
      <div className="mx-auto grid max-w-[1100px] items-center gap-10 md:grid-cols-2 md:gap-16 lg:gap-20">
        <div>
          <Reveal>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#f2b8a6]">
              It&apos;s never too late
            </p>
            <h2 className="mt-3 text-balance font-heading text-[clamp(32px,4vw,48px)] font-normal leading-[1.08]">
              Give people their flowers now, not later
            </h2>
          </Reveal>
          <Reveal y={12} duration={0.5} delay={0.14} className="mt-4 max-w-[46ch] text-[#d6cbc0]">
            <p>
              Most of us were too young, too busy or too proud to thank people at the time. A
              thank-you that arrives years later doesn&apos;t feel late to them. It tells them
              you never forgot.
            </p>
          </Reveal>
        </div>

        <div className="flex flex-col gap-3.5">
          {LATE_NODS.map((n, i) => (
            <Reveal key={n.to} y={20} delay={0.1 + i * 0.1}>
              <div className="flex flex-col gap-2 rounded-[20px] bg-[#2a2521] px-[22px] py-5">
                <span className="flex justify-between gap-3 text-xs font-bold uppercase tracking-[0.06em]">
                  <span className="text-[#f2b8a6]">To {n.to}</span>
                  <span className="text-[#9c9087]">{n.later}</span>
                </span>
                <span className="font-heading text-[21px] leading-[1.25]">{n.message}</span>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
