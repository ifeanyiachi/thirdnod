import { Reveal } from './reveal'

const REASONS = [
  {
    title: 'It honours them in public',
    body: 'The people who help us rarely get credit. The wall gives it to them.',
  },
  {
    title: 'It reminds everyone else',
    body: 'One nod about a teacher sends ten people off to thank theirs.',
  },
  {
    title: "It's your call",
    body: 'Some things are just for them. Make any nod private before you send it.',
  },
]

export function WhyWall() {
  return (
    <section id="why-wall" className="px-4 py-16 sm:px-10 sm:py-24 lg:py-[116px]">
      <div className="mx-auto max-w-[1100px]">
        <Reveal className="max-w-[640px]">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#a8432b]">
            Why it&apos;s on a wall
          </p>
          <h2 className="mt-3 text-balance font-heading text-[clamp(32px,4vw,48px)] font-normal leading-[1.08] text-foreground">
            Gratitude is contagious. Read three and you&apos;ll think of someone.
          </h2>
        </Reveal>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {REASONS.map((r, i) => (
            <Reveal key={r.title} y={20} delay={0.1 + i * 0.1}>
              <div className="flex h-full flex-col gap-2 rounded-[20px] border border-border bg-white p-[26px]">
                <h3 className="text-[19px] font-semibold text-foreground">{r.title}</h3>
                <p className="text-[#4a423c]">{r.body}</p>
              </div>
            </Reveal>
          ))}
        </div>

        {/* Illustration of the composer's wall setting, not a working control. */}
        <Reveal y={16} delay={0.2} className="mt-10 max-w-[560px]">
          <div
            aria-hidden="true"
            className="flex items-center justify-between gap-4 rounded-[14px] border border-border bg-white px-4 py-3.5"
          >
            <span className="flex flex-col">
              <strong className="text-[15px] text-foreground">Show on the wall of nods</strong>
              <span className="text-[13px] text-muted-foreground">
                Turn off to keep it private between you two.
              </span>
            </span>
            <span className="relative h-7 w-12 shrink-0 rounded-full bg-brand">
              <span className="absolute right-[3px] top-[3px] size-[22px] rounded-full bg-white" />
            </span>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
