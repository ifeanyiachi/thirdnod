import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Share2, Sparkles } from 'lucide-react'
import { getCardByToken } from '@/lib/workspace-cards.functions'
import { Button } from '@/components/ui/button'
import { CardSigningLayout } from '@/components/workspace/feed/card-signing-layout'
import { getThemeForEvent, getOccasionIcon } from '@/components/workspace/feed/card-themes'

type CardRecipient = {
  memberId: string
  name: string | null
  userName: string | null
  image: string | null
}

type CardMessage = {
  id: string
  messageBody: string
  gifUrl: string | null
  audioUrl: string | null
  audioDuration: number | null
  emojiStamp: string | null
  displayOrder: number | null
  createdAt: Date
  authorName: string | null
  authorUserName: string
  authorImage: string | null
  reactions: Array<{ emoji: string; count: number }>
}

type CardData = {
  title: string
  occasionType: 'welcome' | 'farewell' | 'get_well' | 'congratulations' | 'thank_you' | 'custom'
  cardTheme: string | null
  personalNote: string | null
  deliveredAt: Date | null
  workspace: { name: string; logoUrl: string | null } | undefined
  recipients: CardRecipient[]
  messages: CardMessage[]
}

function getRecipientLabel(recipients: CardRecipient[]) {
  const names = recipients.map((r) => r.name ?? r.userName ?? 'Someone')
  return names.length <= 2
    ? names.join(' & ')
    : `${names.slice(0, 2).join(', ')} +${names.length - 2}`
}

export const Route = createFileRoute('/card/$token')({
  head: ({ loaderData }) => {
    const ld = loaderData as { card: CardData | null } | undefined
    const card = ld?.card
    if (!card) return {}
    return {
      meta: [
        { title: card.title },
        { name: 'og:title', content: card.title },
        {
          name: 'og:description',
          content: `${card.messages.length} signatures for ${getRecipientLabel(card.recipients)} from the ${card.workspace?.name ?? 'team'}!`,
        },
      ],
    }
  },
  loader: async ({ params }) => {
    try {
      const card: CardData = await getCardByToken({ data: { token: params.token } })
      return { card }
    } catch {
      return { card: null as CardData | null }
    }
  },
  component: CardPage,
})

function CardPage() {
  const loaderData = Route.useLoaderData() as { card: CardData | null } | undefined
  const card = loaderData?.card ?? null
  const [copying, setCopying] = useState(false)

  if (!card) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50">
        <div className="text-center">
          <Sparkles className="mx-auto size-10 text-muted-foreground/40" />
          <h1 className="mt-4 font-heading text-lg text-foreground">Card Not Found</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This card link is invalid or has expired.
          </p>
        </div>
      </div>
    )
  }

  const theme = getThemeForEvent(card.cardTheme)
  const OccasionIcon = getOccasionIcon(card.occasionType)

  const recipientLabel = getRecipientLabel(card.recipients)

  const handleShare = async () => {
    const url = window.location.href
    if (navigator.share) {
      await navigator.share({ title: card.title, url })
    } else {
      await navigator.clipboard.writeText(url)
      setCopying(true)
      setTimeout(() => setCopying(false), 2000)
    }
  }

  const signingMessages = card.messages.map((m) => ({
    id: m.id,
    authorName: m.authorName ?? m.authorUserName ?? 'Anonymous',
    authorAvatarUrl: m.authorImage,
    messageBody: m.messageBody,
    gifUrl: m.gifUrl,
    audioUrl: m.audioUrl,
    audioDuration: m.audioDuration,
    emojiStamp: m.emojiStamp,
    reactions: m.reactions,
  }))

  return (
    <div className={`min-h-screen ${theme.background}`}>
      <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
        <div className="mb-6 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={handleShare} className="gap-1.5">
            <Share2 className="size-3.5" />
            {copying ? 'Copied!' : 'Share'}
          </Button>
        </div>

        <CardSigningLayout
          theme={theme}
          celebrantName={recipientLabel}
          celebrantImage={card.recipients[0]?.image}
          milestoneType={card.occasionType}
          milestoneLabel={card.occasionType}
          headerText={card.title}
          messages={signingMessages}
          footer={
            <div className="flex items-center justify-center gap-2">
              <OccasionIcon className="size-3.5 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">
                Made with love by the {card.workspace?.name ?? 'team'}
              </p>
            </div>
          }
        />
      </div>
    </div>
  )
}
