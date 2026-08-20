import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Cake, Trophy, Sparkles, Share2 } from 'lucide-react'
import { getMilestoneCardByToken } from '@/lib/workspace-milestones.functions'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/avatar'
import { MiniAudioPlayer } from '@/components/ui/mini-audio-player'
import { CardSigningLayout } from '@/components/workspace/feed/card-signing-layout'
import { getThemeForEvent } from '@/components/workspace/feed/card-themes'

type CardMessage = {
  id: string
  authorName: string
  authorImage: string | null
  messageBody: string
  gifUrl: string | null
  audioUrl: string | null
  audioDuration: number | null
  emojiStamp: string | null
  reactions: Array<{ emoji: string; count: number }>
}

type CardInfo = {
  milestoneType: string
  eventDate: string
  yearsOfService: number | null
  celebrantName: string
  celebrantImage: string | null
  workspaceName: string
  workspaceLogoUrl: string | null
  celebrationFormat: string
  cardTheme: string | null
  messages: CardMessage[]
}

export const Route = createFileRoute('/milestone-card/$token')({
  head: ({ loaderData }) => {
    const ld = loaderData as { card: CardInfo | null } | undefined
    const card = ld?.card
    if (!card) return {}
    const name = card.celebrantName
    const type = card.milestoneType === 'birthday' ? 'Birthday' : 'Milestone'
    const isCardSigning = card.celebrationFormat === 'card_signing'
    return {
      meta: [
        { title: `${name}'s ${type} Card` },
        { name: 'og:title', content: `${name}'s ${type} Card` },
        {
          name: 'og:description',
          content: isCardSigning
            ? `${card.messages.length} teammates signed ${name}'s ${type.toLowerCase()} card!`
            : `The ${card.workspaceName} team celebrates ${name}!`,
        },
      ],
    }
  },
  loader: async ({ params }) => {
    const card = await getMilestoneCardByToken({ data: { token: params.token } })
    return { card }
  },
  component: MilestoneCardPage,
})

const MILESTONE_ICONS: Record<string, typeof Cake> = {
  birthday: Cake,
  work_anniversary: Trophy,
}

const MILESTONE_THEMES: Record<string, { gradient: string; accent: string; iconBg: string }> = {
  birthday: {
    gradient: 'from-pink-50 via-rose-50 to-orange-50',
    accent: 'text-pink-600',
    iconBg: 'bg-pink-100 text-pink-600',
  },
  work_anniversary: {
    gradient: 'from-blue-50 via-indigo-50 to-purple-50',
    accent: 'text-blue-600',
    iconBg: 'bg-blue-100 text-blue-600',
  },
}

const DEFAULT_THEME = {
  gradient: 'from-purple-50 via-violet-50 to-indigo-50',
  accent: 'text-purple-600',
  iconBg: 'bg-purple-100 text-purple-600',
}

function MilestoneCardPage() {
  const loaderData = Route.useLoaderData() as { card: CardInfo | null } | undefined
  const data = loaderData?.card ?? null
  const [copying, setCopying] = useState(false)

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50">
        <div className="text-center">
          <Sparkles className="mx-auto size-10 text-muted-foreground/40" />
          <h1 className="mt-4 font-heading text-lg text-foreground">Card Not Found</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This milestone card link is invalid or has expired.
          </p>
        </div>
      </div>
    )
  }

  const milestoneLabel =
    data.milestoneType === 'birthday'
      ? 'Birthday'
      : data.milestoneType === 'work_anniversary'
        ? 'Work Anniversary'
        : 'Milestone'

  const handleShare = async () => {
    const url = window.location.href
    if (navigator.share) {
      await navigator.share({
        title: `${data.celebrantName}'s ${milestoneLabel} Card`,
        url,
      })
    } else {
      await navigator.clipboard.writeText(url)
      setCopying(true)
      setTimeout(() => setCopying(false), 2000)
    }
  }

  if (data.celebrationFormat === 'card_signing') {
    return <CardSigningPage data={data} milestoneLabel={milestoneLabel} copying={copying} onShare={handleShare} />
  }

  return <PileOnPage data={data} milestoneLabel={milestoneLabel} copying={copying} onShare={handleShare} />
}

function CardSigningPage({
  data,
  milestoneLabel,
  copying,
  onShare,
}: {
  data: CardInfo
  milestoneLabel: string
  copying: boolean
  onShare: () => void
}) {
  const theme = getThemeForEvent(data.cardTheme)

  const signingMessages = data.messages.map((m) => ({
    id: m.id,
    authorName: m.authorName,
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
          <Button variant="outline" size="sm" onClick={onShare} className="gap-1.5">
            <Share2 className="size-3.5" />
            {copying ? 'Copied!' : 'Share'}
          </Button>
        </div>

        <CardSigningLayout
          theme={theme}
          celebrantName={data.celebrantName}
          celebrantImage={data.celebrantImage}
          milestoneType={data.milestoneType}
          milestoneLabel={milestoneLabel}
          eventDate={data.eventDate}
          yearsOfService={data.yearsOfService}
          messages={signingMessages}
          footer={
            <p className="text-xs text-muted-foreground">
              Made with love by the {data.workspaceName} team
            </p>
          }
        />
      </div>
    </div>
  )
}

function PileOnPage({
  data,
  milestoneLabel,
  copying,
  onShare,
}: {
  data: CardInfo
  milestoneLabel: string
  copying: boolean
  onShare: () => void
}) {
  const isCustom = !MILESTONE_ICONS[data.milestoneType]
  const Icon = isCustom ? Sparkles : (MILESTONE_ICONS[data.milestoneType] ?? Sparkles)
  const theme = isCustom ? DEFAULT_THEME : (MILESTONE_THEMES[data.milestoneType] ?? DEFAULT_THEME)

  return (
    <div className={`min-h-screen bg-gradient-to-br ${theme.gradient}`}>
      <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
        <div className="mb-6 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onShare} className="gap-1.5">
            <Share2 className="size-3.5" />
            {copying ? 'Copied!' : 'Share'}
          </Button>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-lg">
          <div className="px-6 pb-6 pt-8 text-center sm:px-8">
            <div className={`mx-auto mb-4 flex size-16 items-center justify-center rounded-full ${theme.iconBg}`}>
              <Icon className="size-7" />
            </div>
            {data.celebrantImage && (
              <img
                src={data.celebrantImage}
                alt=""
                className="mx-auto mb-3 size-20 rounded-full border-4 border-white object-cover shadow-md"
              />
            )}
            <h1 className="font-heading text-2xl text-foreground sm:text-3xl">
              Happy {milestoneLabel}, {data.celebrantName}!
            </h1>
            {data.milestoneType === 'work_anniversary' && data.yearsOfService && (
              <p className={`mt-1 text-sm font-medium ${theme.accent}`}>
                {data.yearsOfService} {data.yearsOfService === 1 ? 'Year' : 'Years'} of Service
              </p>
            )}
            {data.eventDate && (
              <p className="mt-1 text-xs text-muted-foreground">
                {new Date(data.eventDate + 'T00:00:00').toLocaleDateString('en-US', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
            )}
          </div>

          {data.messages.length > 0 && (
            <div className="border-t border-border/50 px-6 py-6 sm:px-8">
              <p className="mb-4 text-center text-xs font-medium uppercase tracking-widest text-muted-foreground">
                Messages from the team
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                {data.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className="rounded-xl border border-border/40 bg-stone-50/50 p-4"
                  >
                    <div className="mb-2 flex items-center gap-2">
                      <Avatar src={msg.authorImage} name={msg.authorName} size="xs" />
                      <span className="text-xs font-medium text-foreground">
                        {msg.authorName}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-foreground/80">
                      {msg.messageBody}
                    </p>
                    {msg.gifUrl && (
                      <img
                        src={msg.gifUrl}
                        alt=""
                        className="mt-2 max-h-32 rounded-lg"
                        loading="lazy"
                      />
                    )}
                    {msg.audioUrl && (
                      <MiniAudioPlayer src={msg.audioUrl} duration={msg.audioDuration} />
                    )}
                    {msg.reactions.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {msg.reactions.map((r) => (
                          <span
                            key={r.emoji}
                            className="inline-flex items-center gap-0.5 rounded-full border border-border/50 bg-white px-1.5 py-0.5 text-[10px]"
                          >
                            <span>{r.emoji}</span>
                            <span className="text-muted-foreground">{r.count}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-border/30 bg-stone-50/50 px-6 py-4 text-center">
            <p className="text-xs text-muted-foreground">
              Made with love by the {data.workspaceName} team
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
