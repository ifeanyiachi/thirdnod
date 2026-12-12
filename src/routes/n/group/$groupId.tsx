import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Users } from 'lucide-react'
import { getPublishedGroupNod } from '@/lib/group-publish.functions'
import {
  addGroupNodResponse,
  deleteGroupNodResponse,
  getGroupNodInteractions,
  toggleGroupNodReaction,
} from '@/lib/group-interactions.functions'
import { getDesignDefaults, type ResolvedDefaults } from '@/lib/assets.functions'
import { CoverBackground, useCoverFont } from '@/components/nods/group-cover'
import { hasCover } from '@/lib/group-cover'
import { getOccasion } from '@/lib/occasions'
import { Avatar } from '@/components/ui/avatar'
import { GiftMark, PinboardPage, Tape } from '@/components/pinboard/board'
import {
  BOARD_STYLE,
  backgroundStyle,
  fontStyle,
  paperInk,
  paperStyle,
  resolvePaper,
  tiltFor,
} from '@/components/pinboard/design'
import { CommentThread, ReactionsPanel, useInteractions } from '@/components/pinboard/interactions'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/n/group/$groupId')({
  loader: async ({ params }) => {
    const [data, defaults] = await Promise.all([
      getPublishedGroupNod({ data: params.groupId }),
      getDesignDefaults(),
    ])
    return { data, defaults }
  },
  pendingComponent: () => <div className="fixed inset-0" style={BOARD_STYLE} />,
  head: ({ loaderData }) => {
    const title = loaderData?.data?.group?.title
      ? `${loaderData.data.group.title} — Thirdnod`
      : 'Group card — Thirdnod'
    const description = loaderData?.data?.recipientName
      ? `A group card for ${loaderData.data.recipientName}`
      : 'A group card shared via Thirdnod'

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
  },
  component: GroupNodPage,
})

type GroupData = NonNullable<Awaited<ReturnType<typeof getPublishedGroupNod>>>
type GroupCard = GroupData['cards'][number]

const MESSAGES_SHOWN = 8
const FACES_SHOWN = 11

function GroupNodPage() {
  const { data, defaults } = Route.useLoaderData()
  if (!data) {
    return (
      <PinboardPage>
        <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
          <h1 className="text-title-lg">Card not found</h1>
          <p className="mt-2 text-body text-ink-soft">This card may have been deleted, or it hasn't been sent yet.</p>
          <Link to="/wall" className="mt-6 rounded-full bg-foreground px-6 py-2 text-body font-medium text-white no-underline">
            Back to the wall
          </Link>
        </div>
      </PinboardPage>
    )
  }
  return <GroupNod data={data} defaults={defaults} />
}

function GroupNod({ data, defaults }: { data: GroupData; defaults: ResolvedDefaults }) {
  const [showAll, setShowAll] = useState(false)
  const people = data.cards.filter((c) => !c.isCoverCard)
  const shownCards = showAll ? data.cards : data.cards.slice(0, MESSAGES_SHOWN)

  return (
    <PinboardPage>
      <main className="mx-auto max-w-[1240px] px-[clamp(16px,4vw,40px)]">
        <div className="pb-4 pt-6">
          <Link
            to="/wall"
            className="inline-flex rounded-full bg-background px-4 py-2.5 text-body font-semibold text-foreground no-underline"
          >
            ← Back to the wall
          </Link>
        </div>

        <section className="flex flex-wrap items-center gap-12 pb-12 pt-8">
          <GroupCoverCard data={data} />

          <aside className="flex flex-[1_1_300px] flex-col gap-5">
            <div className="flex flex-col gap-3.5 rounded-2xl bg-background p-6 shadow-[0_1px_0_#d8cab9]">
              <span className="text-headline font-bold leading-none">
                {people.length === 1 ? '1 person signed' : `${people.length} people signed`}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {people.slice(0, FACES_SHOWN).map((c, i) => (
                  <Avatar
                    key={`${c.nodId}-${i}`}
                    src={c.avatarUrl}
                    name={c.contributorName || 'A friend'}
                    size="lg"
                    title={c.contributorName || 'A friend'}
                  />
                ))}
                {people.length > FACES_SHOWN && (
                  <span className="inline-flex size-10 items-center justify-center rounded-full bg-border text-caption font-bold text-ink-soft">
                    +{people.length - FACES_SHOWN}
                  </span>
                )}
              </div>
            </div>
          </aside>
        </section>

        {/* What everyone wrote: each message is its own nod, with its own design */}
        <section aria-labelledby="pb-msgs" className="flex flex-col gap-7 pb-8 pt-2">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="pb-msgs" className="m-0 text-display font-bold leading-none">
              What everyone wrote
            </h2>
            {data.cards.length > MESSAGES_SHOWN && (
              <span className="text-body text-ink-soft">
                Showing {shownCards.length} of {data.cards.length} messages
              </span>
            )}
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-x-8 gap-y-9">
            {shownCards.map((card, i) => (
              <MessageCard key={`${card.nodId}-${i}`} card={card} defaults={defaults} />
            ))}
          </div>
          {!showAll && data.cards.length > MESSAGES_SHOWN && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="mt-2 self-center rounded-full border border-paper-edge bg-background px-8 py-3.5 text-body-lg font-semibold text-foreground shadow-[0_6px_14px_-8px_rgba(60,40,20,0.4)]"
            >
              Show all {data.cards.length} messages
            </button>
          )}
        </section>

        <GroupConversation groupId={data.group.id} names={data.recipientName} />
      </main>
    </PinboardPage>
  )
}

function GroupCoverCard({ data }: { data: GroupData }) {
  const cover = hasCover(data.cover) ? data.cover : null
  useCoverFont(cover?.font ?? null)
  const onPhoto = !!cover?.photoUrl
  const accent = cover?.accent ?? null
  const occasion = getOccasion(data.occasion)
  const heading = data.group.title ?? `For ${data.recipientName ?? 'someone special'}`
  const published = data.group.publishedAt
    ? new Date(data.group.publishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    : null

  return (
    <div
      className={cn(
        'gathering-surface relative isolate flex min-w-0 flex-[999_1_560px] -rotate-[0.8deg] flex-col gap-[18px] rounded px-[clamp(24px,5vw,64px)] pb-11 pt-14 shadow-[0_24px_40px_-20px_rgba(60,40,20,0.45)]',
        onPhoto ? 'text-white' : 'text-foreground',
      )}
      data-occasion={data.occasion ?? undefined}
      style={accent ? ({ '--cover-accent': accent } as React.CSSProperties) : undefined}
    >
      <span aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden rounded">
        <CoverBackground cover={cover} veil />
      </span>
      <Tape rotate={2} className="-top-3.5 h-8 w-[140px]" />
      <span className="inline-flex items-center gap-2 self-start rounded-full bg-white px-3 py-[7px] text-eyebrow uppercase text-contributor-strong">
        <Users aria-hidden="true" className="size-3.5" />
        Group card{occasion ? ` · ${occasion.label}` : ''}
      </span>
      <h1
        className="m-0 text-display-lg font-bold"
        style={cover?.font ? fontStyle(cover.font) : undefined}
      >
        {heading}
      </h1>
      {data.group.description && (
        <p className={cn('m-0 max-w-[560px] text-title-sm leading-relaxed font-normal', onPhoto ? 'text-white' : 'text-foreground')}>
          {data.group.description}
        </p>
      )}
      <div
        className={cn(
          'flex flex-wrap items-center gap-2.5 border-t border-dashed pt-4 text-body',
          onPhoto ? 'border-white/50 text-white' : 'border-[rgba(30,26,23,0.25)] text-ink-soft',
        )}
      >
        {data.organizerName && (
          <span>
            Organised by <strong className={onPhoto ? 'text-white' : 'text-foreground'}>{data.organizerName}</strong>
          </span>
        )}
        {data.organizerName && published && <span aria-hidden="true">·</span>}
        {published && <span>Published {published}</span>}
        {data.hasGift && (
          <span className="ml-auto inline-flex size-9 items-center justify-center rounded-full bg-white text-contributor-strong">
            <GiftMark size={18} />
          </span>
        )}
      </div>
    </div>
  )
}

const PIN_COLORS = ['#c2553a', '#2f7f86', '#5a4fa0', '#8a5a14']

function MessageCard({ card, defaults }: { card: GroupCard; defaults: ResolvedDefaults }) {
  const font = card.font ?? defaults.font
  useCoverFont(font)
  const tilt = tiltFor(card.nodId)
  const paper = resolvePaper(card.swatch, defaults)
  const { ink } = paperInk(paper)
  const name = card.isCoverCard ? 'Everyone' : card.contributorName || 'A friend'

  return (
    <div
      className="relative rounded-lg p-2.5 shadow-[0_10px_20px_-12px_rgba(60,40,20,0.5)]"
      style={{ ...backgroundStyle(card.background, defaults), rotate: `${tilt.rotate}deg` }}
    >
      <span
        aria-hidden="true"
        className="absolute -top-2 left-1/2 z-[1] size-4 -translate-x-1/2 rounded-full shadow-[0_3px_4px_rgba(30,26,23,0.3)]"
        style={{ backgroundColor: PIN_COLORS[Math.abs(Math.round(tilt.rotate * 10)) % PIN_COLORS.length] }}
      />
      <div
        className="flex flex-col gap-2.5 rounded-[5px] px-[18px] pb-4 pt-[22px]"
        style={{ ...paperStyle(paper), color: ink, ...fontStyle(font) }}
      >
        <p className="m-0 whitespace-pre-wrap break-words text-body-lg leading-relaxed">{card.messageBody}</p>
        {card.photoUrl && (
          <img src={card.photoUrl} alt={`Photo from ${name}`} className="max-h-56 w-full rounded-md object-cover" />
        )}
        {card.audioUrl && (
          <audio controls src={card.audioUrl} className="h-10 w-full" aria-label={`Voice note from ${name}`} />
        )}
        <span className="text-right text-title font-bold">— {name}</span>
      </div>
    </div>
  )
}

function GroupConversation({ groupId, names }: { groupId: string; names: string | null }) {
  const [api] = useState(() => ({
    load: () => getGroupNodInteractions({ data: groupId }),
    toggle: (emoji: string) => toggleGroupNodReaction({ data: { groupId, emoji } }),
    add: (responseBody: string) => addGroupNodResponse({ data: { groupId, responseBody } }),
    remove: (id: string) => deleteGroupNodResponse({ data: id }),
  }))
  const { reactions, responses, currentUserId, loaded, toggleReaction, post, deleteResponse } = useInteractions(api)

  if (!loaded) return <div className="min-h-[200px] pb-[88px]" />

  return (
    <div className="flex flex-col gap-12 pb-[88px] pt-6">
      <ReactionsPanel reactions={reactions} signedIn={!!currentUserId} onToggle={toggleReaction} wide />
      <CommentThread
        responses={responses}
        currentUserId={currentUserId}
        placeholder={names ? `Congratulate ${names}…` : 'Write a comment…'}
        onPost={post}
        onDelete={deleteResponse}
      />
    </div>
  )
}
