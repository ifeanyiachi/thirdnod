import { Link } from '@tanstack/react-router'
import type { ResolvedDefaults } from '@/lib/assets.functions'
import { GroupEnvelope } from '@/components/nods/group-envelope'
import type { EnvelopeData } from '@/components/nods/group-envelope-parts'
import { useWhatsAppOpened } from '@/components/nods/use-whatsapp-opened'
import { PinboardPage } from '@/components/pinboard/board'
import { buttonVariants } from '@/components/ui/app-button'
import { cn } from '@/lib/utils'

export function groupCardHead(data: EnvelopeData | null | undefined) {
  const title = data?.title ? `${data.title} — Thirdnod` : 'Group card — Thirdnod'
  const description = data?.recipientName ? `A group card for ${data.recipientName}` : 'A group card shared via Thirdnod'

  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:type', content: 'article' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
    ],
  }
}

/** A sent group card, whichever link opened it. `recipientKey` is what the recipient's own link carries. */
export function GroupCardPage({
  data,
  defaults,
  recipientKey,
  tooManyTries = false,
}: {
  data: EnvelopeData | null
  defaults: ResolvedDefaults
  recipientKey?: string
  tooManyTries?: boolean
}) {
  useWhatsAppOpened('groupNodId', data?.id)
  if (!data) {
    return (
      <PinboardPage>
        <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
          <h1 className="text-title-lg">{tooManyTries ? 'Too many tries' : 'Card not found'}</h1>
          <p className="mt-2 text-body text-ink-soft">
            {tooManyTries
              ? 'Please wait an hour, then open your link again.'
              : "This card may have been deleted, or it hasn't been sent yet."}
          </p>
          <Link to="/wall" className={cn(buttonVariants(), 'mt-6')}>
            Back to the wall
          </Link>
        </div>
      </PinboardPage>
    )
  }
  return <GroupEnvelope key={data.id} data={data} defaults={defaults} recipientKey={recipientKey} />
}
