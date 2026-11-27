import { Art } from './art'
import { Reveal } from './reveal'

/** Coral one-liner right after the hero. The still stands in for a short film. */
export function MomentBand() {
  return (
    <section className="bg-brand px-4 py-16 text-white sm:px-10 sm:py-24 lg:py-[110px]">
      <div className="mx-auto grid max-w-[1180px] items-center gap-10 md:grid-cols-2 md:gap-16">
        <Reveal>
          <p className="text-balance font-heading text-[clamp(34px,4.8vw,62px)] leading-[1.04]">
            Every good thing in your life has someone&apos;s fingerprints on it.
          </p>
        </Reveal>
        <Reveal y={24} scale={0.97} delay={0.15}>
          <Art
            tone="peach"
            className="aspect-[16/10] rounded-[26px] shadow-[0_40px_80px_-40px_rgba(60,20,10,0.7)]"
          />
        </Reveal>
      </div>
    </section>
  )
}
