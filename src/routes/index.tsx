import { lazy } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { MotionConfig } from 'motion/react'
import { PublicNav } from '@/components/layout/public-nav'
import { HeroWall } from '@/components/landing/hero-wall'
import { HERO_HEADLINES } from '@/components/landing/landing-data'
import { FormatsSection } from '@/components/landing/formats'
import { FeatureSections } from '@/components/landing/feature-sections'
import { NeverTooLate } from '@/components/landing/never-too-late'
import { Faq } from '@/components/landing/faq'
import { ClosingCTA } from '@/components/landing/closing-cta'
import { LandingFooter } from '@/components/landing/footer'
import { parsePicks } from '@/components/landing/variants/picks'

// Dev-only section comparison (/?hero=a&closing=c). Remove once the variations are chosen.
const LandingVariants = import.meta.env.DEV ? lazy(() => import('@/components/landing/variants')) : null

export const Route = createFileRoute('/')({
  validateSearch: parsePicks,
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
  const picks = Route.useSearch()

  const middle = (
    <>
      <FormatsSection />
      <FeatureSections />
      <NeverTooLate />
      <Faq />
    </>
  )

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen bg-background">
        <PublicNav floating />
        <main>
          {LandingVariants ? (
            <LandingVariants picks={picks} headline={headline}>{middle}</LandingVariants>
          ) : (
            <>
              <HeroWall headline={headline} />
              {middle}
              <ClosingCTA />
            </>
          )}
        </main>
        <LandingFooter />
      </div>
    </MotionConfig>
  )
}
