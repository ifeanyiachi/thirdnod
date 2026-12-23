import { Briefcase, Flag, Mail } from 'lucide-react'
import { CONTACT_EMAILS } from '@/lib/contact-message'
import markLargeUrl from '@/assets/brand/thirdnod-mark-large.png'
import { ContactForm } from './contact-form'

const EMAILS = [
  { label: 'Enquiries', email: CONTACT_EMAILS.enquiries, icon: Mail },
  { label: 'Abuse', email: CONTACT_EMAILS.abuse, icon: Flag },
  { label: 'Partnerships', email: CONTACT_EMAILS.partnerships, icon: Briefcase },
]

function EmailList() {
  return (
    <ul className="divide-y divide-white/10 border-y border-white/10">
      {EMAILS.map(({ label, email, icon: Icon }) => (
        <li key={email} className="flex items-center gap-3.5 py-3.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-brand-inverse">
            <Icon aria-hidden="true" className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <p className="text-body-sm text-inverse-muted">{label}</p>
            <a
              href={`mailto:${email}`}
              className="rounded text-body-lg font-semibold hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/45"
            >
              {email}
            </a>
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Copy, addresses and form together in one dark panel. */
export function ContactPanel() {
  const mask = `url(${markLargeUrl}) center / contain no-repeat`
  return (
    <section className="px-4 pb-12 pt-24 sm:px-10">
      <div className="mx-auto grid max-w-6xl gap-6 overflow-hidden rounded-[38px] bg-foreground p-4 text-inverse md:grid-cols-2">
        <div className="flex flex-col gap-5 px-3 pt-5 sm:px-6 lg:px-10 lg:pt-10">
          <h1 className="text-balance text-display-hero">What’s on your mind?</h1>
          <p className="max-w-[32em] text-body-lg text-inverse-muted">
            We would love to hear from you. A nod that didn’t arrive, a gift running late, or just a thought. Write it
            here.
          </p>
          <EmailList />
          <div aria-hidden="true" className="relative -mb-6 min-h-40 flex-1 overflow-hidden">
            <span
              className="absolute right-0 top-2 h-[438px] w-80 bg-brand"
              style={{ WebkitMask: mask, mask }}
            />
          </div>
        </div>
        <ContactForm className="bg-white" />
      </div>
    </section>
  )
}
