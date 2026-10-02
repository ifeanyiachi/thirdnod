import { Reveal } from './reveal'
import { SendNodForm } from './send-nod-form'

export function ClosingCTA() {
  return (
    <section className="px-4 py-[72px] sm:px-10 sm:py-24 lg:py-32">
      <Reveal className="mx-auto flex max-w-[1100px] flex-col items-center gap-[22px] text-center">
        <h2 className="max-w-[12em] text-balance font-heading text-[clamp(36px,5.5vw,64px)] font-normal leading-[1.02] text-foreground">
          Who came to mind while you read this?
        </h2>
        <p className="text-lg text-[#4a423c]">Thank them now, while it&apos;s fresh. It&apos;s free.</p>
        <SendNodForm id="closing-recipient" placeholder="Their name" className="border-border" />
      </Reveal>
    </section>
  )
}
