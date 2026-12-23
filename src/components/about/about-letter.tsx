import { Link } from '@tanstack/react-router'
import { Play } from 'lucide-react'
import { LogoMark } from '@/components/brand/logo'
import { TextArt } from '@/components/landing/format-art'
import { SendNodForm } from '@/components/landing/send-nod-form'
import { cn } from '@/lib/utils'
import { ToFill } from './to-fill'

const WAVE = [8, 16, 22, 12, 18, 7, 14, 20, 10, 16, 22, 9]

/** Something tucked into the letter: hangs off the paper's edge on wide screens, sits inline on small ones. */
function Enclosure({ side, className, children }: { side: 'left' | 'right'; className?: string; children: React.ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'my-8 w-[240px] xl:absolute xl:my-0',
        side === 'right' ? 'xl:left-[calc(100%+24px)]' : 'xl:right-[calc(100%+24px)]',
        className,
      )}
    >
      {children}
    </div>
  )
}

/** Version A: the whole page is a nod, written to whoever is reading it. */
export function AboutLetter() {
  return (
    <section className="overflow-hidden bg-brand-deep px-3 pb-24 pt-28 sm:px-10 sm:pb-32 sm:pt-36">
      <article className="mx-auto max-w-[720px] rounded-lg bg-white px-6 py-10 text-title-sm font-normal leading-relaxed text-ink-soft shadow-[0_40px_80px_-30px_rgba(30,10,5,0.7)] sm:px-16 sm:py-16">
        <div className="flex items-start justify-between gap-6">
          <h1 className="text-display-hero text-foreground">Dear you,</h1>
          <div aria-hidden="true" className="flex h-20 w-16 shrink-0 rotate-3 items-center justify-center bg-brand outline-4 outline-offset-4 outline-dotted outline-brand-edge sm:h-24 sm:w-20">
            <LogoMark className="h-12 bg-white" />
          </div>
        </div>

        <div className="mt-10 space-y-6">
          <p>
            There&apos;s probably someone. A teacher, an aunt, the friend who picked up at 2am. They did something for you
            once, and you still think about it.
          </p>
          <p className="text-title-lg text-foreground">They most likely have no idea.</p>
          <p>
            You&apos;re not ungrateful. You were young, or busy, or it felt strange to bring it up after so long. So the
            thank you stayed in your head, where they can&apos;t hear it.
          </p>
          <p>We made Thirdnod to get it out of your head and over to them.</p>
        </div>

        <div className="relative mt-12">
          <Enclosure side="right" className="rotate-3">
            <div className="bg-white p-3 pb-10 shadow-[0_18px_40px_-16px_rgba(30,10,5,0.6)]">
              <div className="relative aspect-[4/3] overflow-hidden">
                <TextArt />
              </div>
            </div>
          </Enclosure>
          <h2 className="text-title-lg text-foreground">What we made</h2>
          <div className="mt-3 space-y-6">
            <p>
              We call it a nod. It&apos;s a few words, a voice note, maybe a gift, sent to one person because they crossed
              your mind. They open it from a link and keep it.
            </p>
            <p>You don&apos;t need an occasion. They don&apos;t need an account.</p>
          </div>
        </div>

        <div className="relative mt-12">
          <Enclosure side="left" className="-rotate-3">
            <div className="flex items-center gap-3 rounded-full bg-contributor-soft p-2 pr-5 shadow-[0_18px_40px_-16px_rgba(30,10,5,0.6)]">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-contributor">
                <Play className="ml-0.5 size-4 fill-white text-white" />
              </span>
              <span className="flex h-6 flex-1 items-center gap-1">
                {WAVE.map((h, i) => (
                  <span key={i} className="w-1 rounded-sm bg-contributor" style={{ height: h }} />
                ))}
              </span>
              <span className="text-body-sm font-semibold tabular-nums text-contributor-strong">0:18</span>
            </div>
          </Enclosure>
          <h2 className="text-title-lg text-foreground">What you can count on</h2>
          <div className="mt-3 space-y-6">
            <p>
              Sending a nod is free. If you add a gift, or a printed or handwritten copy, you pay for those and nothing
              else.
            </p>
            <p>
              What you write stays between the two of you, unless you choose to put it on{' '}
              <Link to="/wall" className="font-semibold text-brand-strong underline underline-offset-4">
                the wall of nods
              </Link>
              .
            </p>
          </div>
        </div>

        <div className="mt-12">
          <h2 className="text-title-lg text-foreground">Who&apos;s writing</h2>
          <p className="mt-3">We&apos;re Thirdnod Limited, and we work from Lagos, Nigeria.</p>
          <p className="mt-6">
            <ToFill className="block px-4 py-3 text-body-lg">
              To write: who started Thirdnod, and the person they never got round to thanking. Three or four sentences.
            </ToFill>
          </p>
        </div>

        <div className="mt-12">
          <h2 className="text-title-lg text-foreground">So, who did you think of?</h2>
          <p className="mb-5 mt-3">Someone came to mind a few paragraphs ago. Start with their name.</p>
          <SendNodForm id="about-recipient" placeholder="Their name" />
        </div>

        <div className="mt-14">
          <p>With thanks,</p>
          <p className="mt-2 flex items-center gap-3 text-title-lg text-foreground">
            <LogoMark className="h-8" />
            Everyone at Thirdnod
          </p>
          <p className="mt-10 text-body-lg">
            P.S. You can{' '}
            <Link to="/contact" className="font-semibold text-brand-strong underline underline-offset-4">
              write back
            </Link>
            . We&apos;d love to hear from you.
          </p>
        </div>
      </article>
    </section>
  )
}
