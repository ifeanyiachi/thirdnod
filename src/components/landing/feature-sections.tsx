import { Link } from '@tanstack/react-router'
import { motion } from 'motion/react'
import { Play } from 'lucide-react'
import { useSession } from '@/lib/auth-client'
import { cn } from '@/lib/utils'
import { GiftArt } from './gift-art'
import { WishItem, type WishItemArt } from './wishlist-art'
import { Reveal } from './reveal'

const AVATARS = [
  ['#6b5cc7', 'NA'],
  ['#c2553a', 'EO'],
  ['#2d8a5e', 'KB'],
  ['#b58a2e', '+38'],
] as const

/* ─── Shared bits ───────────────────────────────────────────────────────── */

function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn('text-eyebrow uppercase text-brand-strong', className)}>
      {children}
    </p>
  )
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mt-3 text-balance text-display text-foreground">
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
            className="mt-4 max-w-[46ch] space-y-4 text-body-lg leading-relaxed text-ink-soft"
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

/* ─── 1. Attach a gift ──────────────────────────────────────────────────── */

/** The gift illustration with a gift card laid over it. */
function GiftVisual() {
  return (
    <div aria-hidden="true" className="mx-auto w-full max-w-[520px]">
      <div className="relative aspect-[5/4] overflow-hidden rounded-[28px]">
        <GiftArt />
        <div className="absolute bottom-5 right-5 flex w-[190px] rotate-[4deg] flex-col gap-3 rounded-[22px] bg-[linear-gradient(135deg,#c2553a,#8f3420)] p-[18px] text-white shadow-[0_30px_60px_-30px_rgba(143,52,32,0.7)] sm:w-[220px]">
          <span className="text-eyebrow uppercase opacity-85">Gift card</span>
          <span className="text-headline leading-none sm:text-display">₦10,000</span>
          <span className="text-body-sm opacity-90">Inside your nod for Kunle</span>
        </div>
      </div>
    </div>
  )
}

/* ─── 2. Group nods ─────────────────────────────────────────────────────── */

type PileCard = { rotate: number; className?: string; children: React.ReactNode }

const PILE: PileCard[] = [
  {
    rotate: -1,
    className: 'flex flex-col gap-3 px-[22px] py-5',
    children: (
      <>
        <span className="self-start rounded-full bg-contributor-soft px-3 py-1 text-caption font-bold text-contributor-strong">
          Group nod
        </span>
        <p className="text-title-lg text-foreground">Happy retirement, Mrs. Okafor. 31 years of us.</p>
        <div className="flex items-center">
          {AVATARS.map(([c, initials]) => (
            <span
              key={c}
              className="-ml-2.5 flex size-[34px] items-center justify-center rounded-full border-2 border-white text-micro font-bold text-white first:ml-0"
              style={{ backgroundColor: c }}
            >
              {initials}
            </span>
          ))}
          <span className="ml-2.5 text-body text-ink-soft">41 people signed</span>
        </div>
        <div className="flex flex-wrap justify-between gap-3 text-body font-semibold text-foreground">
          <span>Group gift</span>
          <span className="text-success-strong">Goal reached · ₦312,000</span>
        </div>
      </>
    ),
  },
  {
    rotate: 2.5,
    className: 'ml-8 -mr-2',
    children: (
      <>
        <b className="block text-caption font-bold text-contributor-strong">Ngozi · SS3 class of 2011</b>
        You made chemistry feel like magic. I&apos;m a pharmacist now because of you.
      </>
    ),
  },
  {
    rotate: -2,
    className: 'mr-7',
    children: (
      <>
        <b className="block text-caption font-bold text-contributor-strong">Emeka</b>
        Thank you for never giving up on the back row. We heard every word.
      </>
    ),
  },
  {
    rotate: 1.5,
    className: 'ml-5 flex items-center gap-3',
    children: (
      <>
        <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-brand-soft">
          <Play className="ml-0.5 size-3 fill-brand text-brand" />
        </span>
        <span>
          <b className="block text-caption font-bold text-contributor-strong">Halima · voice note, 0:41</b>
          &ldquo;Mrs. Okafor, it&apos;s Halima from the front row&hellip;&rdquo;
        </span>
      </>
    ),
  },
]

/** The group card and its messages drop in one after another each time it scrolls into view. */
function GroupVisual() {
  return (
    <motion.div
      aria-hidden="true"
      className="mx-auto flex w-full max-w-[460px] flex-col"
      initial="up"
      whileInView="down"
      viewport={{ amount: 0.35 }}
    >
      {PILE.map((card, i) => (
        <motion.div
          key={i}
          variants={{
            up: { opacity: 0, y: -180, rotate: card.rotate * -3 },
            down: {
              opacity: 1,
              y: 0,
              rotate: card.rotate,
              transition: { type: 'spring', stiffness: 260, damping: 17, delay: i * 0.32 },
            },
          }}
          className={cn(
            'relative rounded-[18px] bg-white px-[18px] py-4 text-body-lg text-foreground shadow-[0_18px_40px_-26px_rgba(75,63,153,0.6)]',
            i > 0 && '-mt-2.5',
            card.className,
          )}
        >
          {card.children}
        </motion.div>
      ))}
    </motion.div>
  )
}

/* ─── 3. Wishlist ───────────────────────────────────────────────────────── */

const WISHES: { item: WishItemArt; bg: string; name: string; price: string; giftedBy?: string }[] = [
  { item: 'grinder', bg: '#fbe8e2', name: 'A good espresso grinder', price: '₦48,000', giftedBy: 'Tolu' },
  { item: 'book', bg: '#f0ecfe', name: 'That novel I keep mentioning', price: '₦9,500' },
  { item: 'suitcase', bg: '#dceee7', name: 'Weekend away fund', price: 'Any amount' },
  { item: 'plant', bg: '#f7ecd6', name: 'A big leafy plant', price: '₦15,000' },
]

/** Send a nod, or start a wishlist (guests sign up first, then land on it). */
function WishlistActions() {
  const { data: session } = useSession()
  return (
    <div className="flex flex-wrap gap-2.5 pt-2">
      <Link
        to="/nods/new"
        search={{ draftId: undefined, fromCart: undefined, recipientName: undefined, recipientEmail: undefined }}
        className="inline-flex h-12 items-center rounded-full bg-brand px-6 text-body-lg font-semibold text-white transition-colors hover:bg-brand-strong focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/45 focus-visible:ring-offset-2"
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
  'inline-flex h-12 items-center rounded-full border border-foreground bg-white px-6 text-body-lg font-semibold text-foreground transition-colors hover:bg-foreground hover:text-white focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/45 focus-visible:ring-offset-2'

/* ─── Exported composition ──────────────────────────────────────────────── */

function GiftSection() {
  return (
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
  )
}

function GroupSection() {
  return (
    <SplitSection
      id="group"
      eyebrow="Group nods"
      eyebrowClassName="text-contributor-strong"
      title="When everyone has something to say."
      visual={<GroupVisual />}
      className="bg-contributor-soft"
      visualFirst
    >
      <p>
        Share one link. Everyone adds their own message to the same card, and can chip in
        towards one gift.
      </p>
    </SplitSection>
  )
}

const HANG = ['lg:mt-3 -rotate-2', 'lg:mt-11 rotate-2', 'lg:mt-11 -rotate-1', 'lg:mt-3 rotate-3']

/** The wishlist pegged out on a washing line. */
function WishlistSection() {
  return (
    <section id="wishlist" className="overflow-hidden bg-[color-mix(in_srgb,var(--info)_24%,white)] py-16 sm:py-24">
      <div className="mx-auto max-w-[760px] px-4 text-center">
        <h2 className="text-balance text-display text-foreground">
          Not sure what to get them? Check their wishlist.
        </h2>
        <p className="mx-auto mt-4 max-w-[54ch] text-body-lg text-ink-soft">
          Everyone on Thirdnod can keep a wishlist on their profile, with shop items and their own ideas. Gift
          something from it and you know it&apos;ll land.
        </p>
      </div>
      <div className="relative mt-14">
        <svg aria-hidden="true" viewBox="0 0 1440 70" preserveAspectRatio="none" className="absolute inset-x-0 top-0 hidden h-[70px] w-full lg:block">
          <path d="M0 0 Q720 110 1440 0" fill="none" stroke="#1e1a17" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        </svg>
        <ul className="mx-auto grid max-w-6xl grid-cols-2 gap-x-4 gap-y-9 px-4 sm:px-10 lg:grid-cols-4 lg:gap-x-8">
          {WISHES.map((w, i) => (
            <li key={w.name} className={cn('relative origin-top rounded-md bg-white p-3 pb-5 shadow-[0_24px_40px_-28px_rgba(30,26,23,0.6)] sm:p-4 sm:pb-6 lg:top-6', HANG[i])}>
              <span aria-hidden="true" className="absolute -top-5 left-1/2 h-10 w-3.5 -translate-x-1/2 rounded-sm bg-warning" />
              <div className="aspect-square"><WishItem item={w.item} bg={w.bg} /></div>
              <p className="mt-3 text-body-lg font-semibold text-foreground">{w.name}</p>
              <p className={cn('text-body-lg', w.giftedBy ? 'font-semibold text-success-strong' : 'text-ink-soft')}>
                {w.giftedBy ? `Gifted by ${w.giftedBy}` : w.price}
              </p>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-12 flex justify-center px-4 lg:mt-20"><WishlistActions /></div>
    </section>
  )
}

export function FeatureSections() {
  return (
    <>
      <GiftSection />
      <GroupSection />
      <WishlistSection />
    </>
  )
}
