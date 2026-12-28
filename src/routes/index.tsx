import { createFileRoute } from '@tanstack/react-router'
import { MotionConfig } from 'motion/react'
import { PublicNav } from '@/components/layout/public-nav'
import { HeroEnvelope } from '@/components/landing/hero-envelope'
import { FormatsSection } from '@/components/landing/formats'
import { FeatureSections } from '@/components/landing/feature-sections'
import { NeverTooLate } from '@/components/landing/never-too-late'
import { Faq } from '@/components/landing/faq'
import { ClosingCTA } from '@/components/landing/closing-cta'
import { LandingFooter } from '@/components/landing/footer'
import { getVisitorDay } from '@/components/landing/visitor-day'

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
  // The server goes by the visitor's location; the hero then corrects the day from their device if needed.
  loader: () => ({ serverDay: getVisitorDay() }),
  component: HomePage,
})

function HomePage() {
  const { serverDay } = Route.useLoaderData()

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen bg-background">
        <PublicNav floating />
        <main>
          <HeroEnvelope serverDay={serverDay} />
          <FormatsSection />
          <FeatureSections />
          <NeverTooLate />
          <Faq />
          <ClosingCTA />
        </main>
        <LandingFooter />
      </div>
    </MotionConfig>
  )
}
