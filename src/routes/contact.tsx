import { createFileRoute } from '@tanstack/react-router'
import { ContactPanel } from '@/components/contact/contact-panel'
import { LandingFooter } from '@/components/landing/footer'
import { PublicNav } from '@/components/layout/public-nav'

export const Route = createFileRoute('/contact')({
  head: () => ({
    meta: [
      { title: 'Contact us · Thirdnod' },
      {
        name: 'description',
        content: 'Send Thirdnod a message, or email us about enquiries, abuse or partnerships.',
      },
    ],
  }),
  component: ContactPage,
})

function ContactPage() {
  return (
    <div className="relative min-h-screen bg-background">
      <PublicNav activePage="contact" floating />
      <main>
        <ContactPanel />
      </main>
      <LandingFooter />
    </div>
  )
}
