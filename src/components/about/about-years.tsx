import { useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { motion, useScroll } from 'motion/react'
import { SendNodForm } from '@/components/landing/send-nod-form'

const FIRST_AGE = 12
const LAST_AGE = 26

/** What happens at each age. Ages with nothing stay empty on purpose: the gap is the point. */
const MOMENTS: Record<number, string> = {
  12: 'Mrs. Adeyemi reads your essay to the whole class. Best one in JSS2, she says. You walk home taller.',
  15: 'You win a writing prize. You think of her for a second, then someone hands you a Fanta.',
  18: 'You pick English at university. Your dad asks where you got that idea. You know exactly where.',
  22: 'First writing job. You mean to ask around for her number. You don’t.',
  25: 'You tell a friend about her over dinner. “Does she know?” your friend asks.',
}

const AGES = Array.from({ length: LAST_AGE - FIRST_AGE }, (_, i) => FIRST_AGE + i)

/** Version D: one thank you, and the fourteen years it took. */
export function AboutYears() {
  const listRef = useRef<HTMLOListElement>(null)
  const { scrollYProgress } = useScroll({ target: listRef, offset: ['start 60%', 'end 60%'] })

  return (
    <>
      <header className="bg-foreground px-4 pb-20 pt-36 text-white sm:px-10 sm:pb-28 sm:pt-48">
        <div className="mx-auto max-w-[920px]">
          <h1 className="text-balance text-display-lg">Fourteen years is a long time to hold a thank you.</h1>
          <p className="mt-8 max-w-[44ch] text-pretty text-title font-normal text-inverse-muted">
            This one is made up. You probably have a real one just like it.
          </p>
        </div>
      </header>

      <section aria-label="Fourteen years, one thank you" className="bg-foreground px-4 text-white sm:px-10">
        <ol ref={listRef} className="relative mx-auto max-w-[920px] pb-16">
          <li aria-hidden="true" className="absolute bottom-0 left-[58px] top-3 w-1 bg-white/15 sm:left-[118px]">
            <motion.span className="block size-full origin-top bg-brand" style={{ scaleY: scrollYProgress }} />
          </li>
          {AGES.map((age) => {
            const moment = MOMENTS[age]
            return (
              <li key={age} className={moment ? 'relative flex gap-10 pb-10 sm:gap-20' : 'relative flex h-16 gap-10 sm:h-20 sm:gap-20'}>
                <span
                  className={
                    moment
                      ? 'w-10 shrink-0 text-right text-headline leading-none sm:w-20 sm:text-display sm:leading-none'
                      : 'w-10 shrink-0 text-right text-body-lg leading-none text-inverse-muted sm:w-20'
                  }
                >
                  <span className="sr-only">Age </span>
                  {age}
                </span>
                {moment && (
                  <>
                    <span aria-hidden="true" className="absolute left-[53px] top-2 size-3.5 rounded-full bg-brand-inverse sm:left-[113px] sm:top-4" />
                    <p className="max-w-[26em] text-pretty text-title-sm font-normal sm:text-title-lg sm:font-medium">{moment}</p>
                  </>
                )}
              </li>
            )
          })}
        </ol>
      </section>

      <section className="bg-brand px-4 py-20 text-white sm:px-10 sm:py-28">
        <div className="mx-auto grid max-w-[920px] items-center gap-10 md:grid-cols-2 md:gap-16">
          <div>
            <h2 className="text-balance text-display-hero">At {LAST_AGE}, you tell her.</h2>
            <p className="mt-5 max-w-[34ch] text-title-sm font-normal">
              It took two minutes to write. She opened it from a link, and she gets to keep it.
            </p>
          </div>
          <div className="rotate-2 rounded-2xl bg-white p-7 text-foreground shadow-[0_30px_60px_-24px_rgba(60,20,10,0.7)] sm:p-9">
            <p className="text-body-lg font-semibold text-brand-strong">To Mrs. Adeyemi</p>
            <p className="mt-4 text-title-lg">
              You told me my JSS2 essay was the best in the class. I write for a living now.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-white px-4 py-20 sm:px-10 sm:py-28">
        <div className="mx-auto max-w-[920px]">
          <h2 className="max-w-[13em] text-balance text-display text-foreground">We made Thirdnod to shorten the gap.</h2>
          <div className="mt-6 grid gap-6 text-title-sm font-normal leading-relaxed text-ink-soft md:grid-cols-2 md:gap-16">
            <p>
              The feeling was there at 15, at 18, at 22. What was missing was an easy way to act on it. So we made one: a few
              words, a voice note, maybe a gift, sent the moment someone crosses your mind.
            </p>
            <p>
              It&apos;s free to send, and they don&apos;t need an account to open it. We&apos;re Thirdnod Limited, based in
              Lagos, Nigeria, and you can{' '}
              <Link to="/contact" className="font-semibold text-brand-strong underline underline-offset-4">
                write to us
              </Link>{' '}
              any time.
            </p>
          </div>

          <div className="mt-16 rounded-[28px] bg-brand-soft px-5 py-10 sm:px-12 sm:py-14">
            <h2 className="text-headline text-foreground">Who&apos;s your Mrs. Adeyemi?</h2>
            <SendNodForm id="about-recipient" placeholder="Their name" className="mt-6" />
          </div>
        </div>
      </section>
    </>
  )
}
