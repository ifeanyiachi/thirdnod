import { Link } from '@tanstack/react-router'
import { motion } from 'motion/react'
import { Play } from 'lucide-react'
import { useSession } from '@/lib/auth-client'
import { cn } from '@/lib/utils'
import { ArtSlideshow } from './art'
import { Reveal } from './reveal'

const AVATARS = ['#c2553a', '#6b5cc7', '#2d8a5e', '#b58a2e']

/* ─── Shared bits ───────────────────────────────────────────────────────── */

function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn('text-xs font-bold uppercase tracking-[0.14em] text-[#a8432b]', className)}>
      {children}
    </p>
  )
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mt-3 text-balance font-heading text-[clamp(32px,4vw,48px)] font-normal leading-[1.08] text-foreground">
      {children}
    </h2>
  )
}

/** Two-column section: copy on one side, a visual on the other. */
function SplitSection({
  id,
  eyebrow,
  eyebrowClassName,
  title,
  children,
  visual,
  visualFirst,
  className,
}: {
  id: string
  eyebrow: string
  eyebrowClassName?: string
  title: React.ReactNode
  children: React.ReactNode
  visual: React.ReactNode
  visualFirst?: boolean
  className?: string
}) {
  return (
    <section id={id} className={cn('px-4 py-16 sm:px-10 sm:py-24 lg:py-[116px]', className)}>
      <div className="mx-auto grid max-w-[1100px] items-center gap-10 md:grid-cols-2 md:gap-16 lg:gap-20">
        <div className={cn(visualFirst && 'md:order-2')}>
          <Reveal>
            <Eyebrow className={eyebrowClassName}>{eyebrow}</Eyebrow>
            <Heading>{title}</Heading>
          </Reveal>
          <Reveal
            y={12}
            duration={0.5}
            delay={0.14}
            className="mt-4 max-w-[46ch] space-y-4 text-base leading-relaxed text-[#4a423c]"
          >
            {children}
          </Reveal>
        </div>
        <Reveal y={24} scale={0.97} delay={0.15} className={cn(visualFirst && 'md:order-1')}>
          {visual}
        </Reveal>
      </div>
    </section>
  )
}

/* ─── 1. Nod by text, voice or video ────────────────────────────────────── */

const WAVE = [12, 22, 30, 16, 26, 10, 20, 28, 14, 24, 8, 18]

function FormatCard({
  title,
  preview,
  children,
}: {
  title: string
  preview: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="flex h-full flex-col gap-3.5 rounded-[22px] border border-border bg-[#faf7f4] p-6">
      {preview}
      <h3 className="text-[19px] font-semibold text-foreground">{title}</h3>
      <p className="text-[#4a423c]">{children}</p>
    </div>
  )
}

function FormatsSection() {
  return (
    <section id="formats" className="border-y border-border bg-white px-4 py-16 sm:px-10 sm:py-24">
      <div className="mx-auto max-w-[1100px]">
        <Reveal className="max-w-[640px]">
          <Eyebrow>Nod by text, voice or video</Eyebrow>
          <Heading>Say it however it comes out.</Heading>
          <p className="mt-3 max-w-[52ch] text-[#4a423c]">
            Some people write beautifully. Some people ramble into their phone. Both count.
          </p>
        </Reveal>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          <Reveal y={24} scale={0.97} delay={0.1}>
            <FormatCard
              title="Text"
              preview={
                <div className="flex h-[132px] flex-col gap-2 rounded-2xl bg-[#fbe8e2] p-[18px]">
                  <p className="font-heading text-[19px] leading-[1.2] text-foreground">
                    Seyi, you fixed my CV for free and I got the job.
                  </p>
                  <span className="text-xs font-semibold text-[#a8432b]">Written nod</span>
                </div>
              }
            >
              Write it in your own words, then pick a colour and look that suits them. Add
              photos or a GIF if you like.
            </FormatCard>
          </Reveal>

          <Reveal y={24} scale={0.97} delay={0.2}>
            <FormatCard
              title="Voice"
              preview={
                <div
                  aria-hidden="true"
                  className="flex h-[132px] flex-col justify-between rounded-2xl bg-brand p-[18px] text-white"
                >
                  <span className="flex items-center gap-2 text-[13px] font-semibold">
                    <span className="flex size-[30px] items-center justify-center rounded-full bg-white">
                      <Play className="ml-0.5 size-2.5 fill-brand text-brand" />
                    </span>
                    0:24
                  </span>
                  <span className="flex h-8 items-center gap-[3px]">
                    {WAVE.map((h, i) => (
                      <span
                        key={i}
                        className="wave-bar w-1 rounded-sm bg-white/75"
                        style={{ height: h, animationDelay: `${(i % 7) * 90}ms` }}
                      />
                    ))}
                  </span>
                </div>
              }
            >
              Record a voice note. Hearing you say it, pauses and all, lands differently than
              reading it.
            </FormatCard>
          </Reveal>

          <Reveal y={24} scale={0.97} delay={0.3}>
            <FormatCard
              title="Video"
              preview={
                <div className="relative flex h-[132px] items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#b6d7cd_0%,#f5ddc8_50%,#cc9a83_100%)]">
                  <span
                    aria-hidden="true"
                    className="flex size-12 items-center justify-center rounded-full bg-white/90"
                  >
                    <Play className="ml-0.5 size-4 fill-foreground text-foreground" />
                  </span>
                  <span className="absolute right-2.5 top-2.5 rounded-full bg-foreground px-2.5 py-[3px] text-[11px] font-bold text-white">
                    Coming soon
                  </span>
                </div>
              }
            >
              Look them in the eye and say it. A short video nod they can replay whenever they
              need it.
            </FormatCard>
          </Reveal>
        </div>
      </div>
    </section>
  )
}

/* ─── 2. Attach a gift ──────────────────────────────────────────────────── */

/** Rotating scenes with the gift box and gift card laid over them. */
function GiftVisual() {
  return (
    <div aria-hidden="true" className="mx-auto w-full max-w-[520px]">
      <ArtSlideshow tones={['peach', 'sand', 'blush']} className="aspect-[5/4] rounded-[28px]">
        <svg
          viewBox="0 0 220 200"
          className="absolute left-5 top-5 w-[110px] drop-shadow-[0_18px_24px_rgba(60,20,10,0.35)] sm:w-[150px]"
        >
          <g transform="rotate(-6 110 100)">
            <rect x="40" y="78" width="140" height="104" rx="14" fill="#c2553a" />
            <rect x="30" y="56" width="160" height="34" rx="10" fill="#d9694c" />
            <rect x="100" y="56" width="20" height="126" fill="#f6dcc8" />
            <path d="M110 56 C 82 20, 52 34, 74 56 Z" fill="none" stroke="#f6dcc8" strokeWidth="10" strokeLinejoin="round" />
            <path d="M110 56 C 138 20, 168 34, 146 56 Z" fill="none" stroke="#f6dcc8" strokeWidth="10" strokeLinejoin="round" />
          </g>
        </svg>
        <div className="absolute bottom-5 right-5 flex w-[190px] rotate-[4deg] flex-col gap-3 rounded-[22px] bg-[linear-gradient(135deg,#c2553a,#8f3420)] p-[18px] text-white shadow-[0_30px_60px_-30px_rgba(143,52,32,0.7)] sm:w-[220px]">
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] opacity-85">Gift card</span>
          <span className="font-heading text-[32px] leading-none sm:text-[38px]">₦10,000</span>
          <span className="text-[13px] opacity-90">Inside your nod for Kunle</span>
        </div>
      </ArtSlideshow>
    </div>
  )
}

/* ─── 3. Group nods ─────────────────────────────────────────────────────── */

function GroupVisual() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto flex w-full max-w-[460px] flex-col gap-3.5 rounded-3xl bg-white p-[26px] shadow-[0_24px_50px_-30px_rgba(75,63,153,0.45)]"
    >
      <span className="self-start rounded-full bg-[#f0ecfe] px-3 py-1 text-xs font-bold text-[#4b3f99]">
        Group nod
      </span>
      <p className="font-heading text-[26px] leading-[1.15] text-foreground">
        Farewell from all of us, Mr. Bello.
      </p>
      <div className="flex items-center">
        {AVATARS.map((c) => (
          <span
            key={c}
            className="-ml-2.5 size-9 rounded-full border-2 border-white first:ml-0"
            style={{ backgroundColor: c }}
          />
        ))}
        <span className="ml-2.5 text-sm text-[#4a423c]">23 people signed</span>
      </div>
      <div className="flex justify-between text-sm font-semibold text-foreground">
        <span>Group gift</span>
        <span className="text-muted-foreground">₦184,000 of ₦200,000</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-[#ece7f8]">
        <motion.div
          className="h-full rounded-full bg-[#6b5cc7]"
          initial={{ width: '0%' }}
          whileInView={{ width: '92%' }}
          viewport={{ once: true }}
          transition={{ duration: 1.1, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>
    </div>
  )
}

/* ─── 4. Wishlist ───────────────────────────────────────────────────────── */

function WishlistVisual() {
  const items = [
    { name: 'A good espresso grinder', price: '₦48,000' },
    { name: 'That novel I keep mentioning', price: '₦9,500' },
    { name: 'Weekend away fund', price: 'Any amount' },
  ]
  return (
    <div
      aria-hidden="true"
      className="mx-auto flex w-full max-w-[440px] flex-col gap-3 rounded-3xl border border-border bg-white p-6"
    >
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-full bg-brand font-bold text-white">
          ZA
        </span>
        <div className="flex flex-col leading-[1.3]">
          <strong className="text-[15px] text-foreground">Zainab&apos;s wishlist</strong>
          <span className="text-[13px] text-muted-foreground">thirdnod.com/u/zainab</span>
        </div>
      </div>
      {items.map((it) => (
        <div
          key={it.name}
          className="flex justify-between gap-3 rounded-[14px] bg-[#faf7f4] px-3.5 py-3 text-sm text-foreground"
        >
          <span>{it.name}</span>
          <strong className="shrink-0">{it.price}</strong>
        </div>
      ))}
    </div>
  )
}

/** Send a nod, or start a wishlist (guests sign up first, then land on it). */
function WishlistActions() {
  const { data: session } = useSession()
  return (
    <div className="flex flex-wrap gap-2.5 pt-2">
      <Link
        to="/nods/new"
        search={{ draftId: undefined, fromCart: undefined, recipientName: undefined, recipientEmail: undefined }}
        className="inline-flex h-12 items-center rounded-full bg-brand px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#a8432b] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/45 focus-visible:ring-offset-2"
      >
        Send a nod
      </Link>
      {session ? (
        <Link to="/wishlist" className={SECONDARY_BUTTON}>
          Start your wishlist
        </Link>
      ) : (
        <Link to="/signup" search={{ redirect: '/wishlist' }} className={SECONDARY_BUTTON}>
          Start your wishlist
        </Link>
      )}
    </div>
  )
}

const SECONDARY_BUTTON =
  'inline-flex h-12 items-center rounded-full border border-foreground bg-white px-6 text-[15px] font-semibold text-foreground transition-colors hover:bg-foreground hover:text-white focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/45 focus-visible:ring-offset-2'

/* ─── Exported composition ──────────────────────────────────────────────── */

export function FeatureSections() {
  return (
    <>
      <FormatsSection />

      <SplitSection
        id="gift"
        eyebrow="Attach a gift"
        title="Put something behind the words."
        visual={<GiftVisual />}
      >
        <p>
          Tuck a gift card or something from the shop inside your nod. Or skip the note and
          send a gift link on its own. They claim it from the link in seconds.
        </p>
        <p>The nod is always free. A gift is completely optional.</p>
      </SplitSection>

      <SplitSection
        id="group"
        eyebrow="Group nods"
        eyebrowClassName="text-[#4b3f99]"
        title="When a whole group owes someone a thank-you."
        visual={<GroupVisual />}
        className="bg-[#f0ecfe]"
        visualFirst
      >
        <p>
          Share one link and everyone adds their own message to the same card. Chip in
          towards one big gift, or let each person bring their own. Made for farewells, big
          birthdays and the coach who got you through the season.
        </p>
      </SplitSection>

      <SplitSection
        id="wishlist"
        eyebrow="Wishlist"
        title="Not sure what to get them? Check their wishlist."
        visual={<WishlistVisual />}
      >
        <p>
          Everyone on Thirdnod can keep a wishlist on their profile, with shop items and
          their own ideas. Gift something from it and you know it&apos;ll land.
        </p>
        <p>
          Make your own and share your link, so the people who want to thank you get it
          right too.
        </p>
        <WishlistActions />
      </SplitSection>
    </>
  )
}
