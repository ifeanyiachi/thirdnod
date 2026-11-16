import { createFileRoute } from '@tanstack/react-router'
import { MotionConfig } from 'motion/react'
import { PublicNav } from '@/components/layout/public-nav'
import { HeroWall } from '@/components/landing/hero-wall'
import { HERO_HEADLINES } from '@/components/landing/landing-data'
import { MomentBand } from '@/components/landing/moment-band'
import { FeatureSections } from '@/components/landing/feature-sections'
import { Moments } from '@/components/landing/moments'
import { NeverTooLate } from '@/components/landing/never-too-late'
import { WhyWall } from '@/components/landing/why-wall'
import { ClosingCTA } from '@/components/landing/closing-cta'
import { LandingFooter } from '@/components/landing/footer'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'Thirdnod: Thought of someone? Let them know.' },
      {
        name: 'description',
        content:
          'When someone crosses your mind, send them a nod: a few words, a voice note, maybe a gift. Completely free to send.',
      },
      { property: 'og:title', content: 'Thirdnod: Thought of someone? Let them know.' },
      {
        property: 'og:description',
        content:
          'When someone crosses your mind, send them a nod: a few words, a voice note, maybe a gift. Completely free to send.',
      },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: 'Thirdnod: Thought of someone? Let them know.' },
    ],
  }),
  // Picked in the loader so the server and client render the same headline.
  loader: () => ({ headline: Math.floor(Math.random() * HERO_HEADLINES.length) }),
  component: HomePage,
})

function HomePage() {
  const { headline } = Route.useLoaderData()

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-background">
        <PublicNav />
        <main>
          <HeroWall headline={headline} />
          <MomentBand />
          <FeatureSections />
          <Moments />
          <NeverTooLate />
          <WhyWall />
          <ClosingCTA />
        </main>
        <LandingFooter />
      </div>
    </MotionConfig>
  )
}
