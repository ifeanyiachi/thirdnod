import { useState } from 'react'
import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Reveal } from './reveal'

const FAQS: { q: string; a: string }[] = [
  {
    q: 'Does it cost anything to send a nod?',
    a: 'No. Sending a nod is free. If you add a gift or a printed or handwritten copy, you pay for those.',
  },
  {
    q: 'Do they need an account or an app to open it?',
    a: 'No. They open it from a link, on any phone or computer.',
  },
  {
    q: 'How does my nod reach them?',
    a: "By WhatsApp, by email, or both. You can also have a printed or handwritten copy posted to them. The price depends on the kind of copy and where it's going.",
  },
  {
    q: 'How long can a voice note be?',
    a: "Up to 60 seconds. Long enough to say what matters, short enough that they'll play it more than once.",
  },
  {
    q: 'Will other people see what I wrote?',
    a: 'Only if you want them to. You can show a nod on the wall of nods or keep it private between the two of you. If a nod with a gift goes on the wall, people only see that a gift was sent, never what it was.',
  },
  {
    q: 'Can a group send one nod together?',
    a: 'Yes. Start a group nod and share the link. Everyone adds their own message to the same card, and you can all chip in towards one gift.',
  },
  {
    q: 'How do gifts work?',
    a: 'Add a gift card or something from the gift shop when you write your nod, or pick something from their wishlist. They claim it from the link in seconds.',
  },
]

export function Faq() {
  const [open, setOpen] = useState(0)

  return (
    <section id="faq" className="bg-background px-4 py-16 sm:px-10 sm:py-24 lg:py-[116px]">
      <div className="mx-auto grid max-w-[1100px] gap-9 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
        <Reveal>
          <p className="text-eyebrow uppercase text-brand-strong">Questions</p>
          <h2 className="mt-3 text-balance text-display text-foreground">Before you send your first nod.</h2>
          <p className="mt-4 text-body-lg text-ink-soft">
            Can&apos;t find what you&apos;re looking for?{' '}
            <a href="/contact" className="font-semibold text-brand-strong underline underline-offset-4">
              Contact us
            </a>
            .
          </p>
        </Reveal>

        <div className="border-t border-border">
          {FAQS.map((f, i) => {
            const isOpen = open === i
            return (
              <div key={f.q} className="border-b border-border">
                <h3 className="text-body-lg font-semibold sm:text-title-sm">
                  <button
                    type="button"
                    id={`faq-q-${i}`}
                    aria-expanded={isOpen}
                    aria-controls={`faq-a-${i}`}
                    onClick={() => setOpen(isOpen ? -1 : i)}
                    className="flex w-full items-center justify-between gap-5 py-5 text-left text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/45"
                  >
                    {f.q}
                    <span
                      aria-hidden="true"
                      className={cn(
                        'flex size-7 shrink-0 items-center justify-center rounded-full border border-border transition-transform duration-300',
                        isOpen && 'rotate-45 border-brand-edge bg-brand-soft',
                      )}
                    >
                      <Plus className="size-3.5" />
                    </span>
                  </button>
                </h3>
                <div
                  id={`faq-a-${i}`}
                  role="region"
                  aria-labelledby={`faq-q-${i}`}
                  hidden={!isOpen}
                  className="max-w-[62ch] pb-5 pr-12 text-body-lg text-ink-soft"
                >
                  {f.a}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
