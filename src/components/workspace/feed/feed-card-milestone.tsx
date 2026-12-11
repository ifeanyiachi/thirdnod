import { useState, useCallback, useEffect } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Cake, Trophy, Sparkles, Coins, MessageSquare, MessageSquarePlus, Pencil, PenLine, SmilePlus, Gift, ExternalLink, Users } from 'lucide-react'
import { MiniAudioPlayer } from '@/components/ui/mini-audio-player'
import { Badge } from '@/components/ui/badge'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { MilestonePileOnModal } from './milestone-pile-on-modal'
import { CardSigningModal } from './card-signing-modal'
import { ReactionPicker } from './reaction-picker'
import { getThemeForEvent, getMilestoneIcon } from './card-themes'
import { togglePileOnReaction, generateMilestoneCard, getTeamParticipation } from '@/lib/workspace-milestones.functions'
import type { FeedPost } from './feed-card'

type MilestoneMetadata = {
  milestoneType?: string
  milestoneEventId?: string
  yearsOfService?: number
  customMilestoneIcon?: string
  customMilestoneColor?: string
  customMilestoneName?: string
}

const MILESTONE_ICONS: Record<string, typeof Cake> = {
  birthday: Cake,
  work_anniversary: Trophy,
}

const MILESTONE_LABELS: Record<string, string> = {
  birthday: 'Birthday',
  work_anniversary: 'Work Anniversary',
}

const MILESTONE_COLORS: Record<string, { badge: string; border: string }> = {
  birthday: {
    badge: 'bg-pink-50 text-pink-700',
    border: 'border-l-pink-400',
  },
  work_anniversary: {
    badge: 'bg-info-soft text-info-strong',
    border: 'border-l-blue-400',
  },
}

type MessageReactions = Array<{ emoji: string; count: number; userReacted: boolean }>

export function FeedCardMilestone({
  post,
  workspaceSlug,
  currentUserId,
}: {
  post: FeedPost
  workspaceSlug?: string
  currentUserId?: string
}) {
  const meta = (post.metadata ?? {}) as MilestoneMetadata
  const milestoneType = meta.milestoneType ?? 'birthday'
  const isCustom = !MILESTONE_LABELS[milestoneType]

  const Icon = isCustom ? Sparkles : (MILESTONE_ICONS[milestoneType] ?? Sparkles)
  const label = isCustom ? (meta.customMilestoneName ?? 'Milestone') : MILESTONE_LABELS[milestoneType]
  const colors = isCustom
    ? { badge: 'bg-contributor-soft text-contributor-strong', border: 'border-l-purple-400' }
    : (MILESTONE_COLORS[milestoneType] ?? MILESTONE_COLORS.birthday)

  const pileOn = post.pileOn
  const isCardSigning = pileOn?.celebrationFormat === 'card_signing'
  const [messageReactions, setMessageReactions] = useState<Record<string, MessageReactions>>(() => {
    const map: Record<string, MessageReactions> = {}
    for (const msg of pileOn?.messages ?? []) {
      if (msg.reactions.length > 0) map[msg.id] = msg.reactions
    }
    return map
  })
  const pileOnMessages = pileOn?.messages ?? []
  const [showAllMessages, setShowAllMessages] = useState(false)
  const visibleMessages = showAllMessages ? pileOnMessages : pileOnMessages.slice(0, 3)

  const [showPileOnModal, setShowPileOnModal] = useState(false)
  const [showSigningModal, setShowSigningModal] = useState(false)
  const [pickerOpenFor, setPickerOpenFor] = useState<string | null>(null)

  const now = Date.now()
  const windowOpen = pileOn?.pileOnOpensAt ? new Date(pileOn.pileOnOpensAt).getTime() <= now : false
  const windowClosed = pileOn?.pileOnClosesAt ? new Date(pileOn.pileOnClosesAt).getTime() <= now : true
  const isPileOnActive = windowOpen && !windowClosed
  const isCelebrant = currentUserId != null && pileOn?.celebrantUserId === currentUserId
  const hasContributed = pileOn?.currentUserMessageId != null
  const canPileOn = isPileOnActive && !isCelebrant && currentUserId != null && workspaceSlug != null

  const router = useRouter()
  const [generatingCard, setGeneratingCard] = useState(false)
  const hasCard = !!pileOn?.cardUrl

  const recipientName = post.recipients[0]?.name ?? 'Team Member'
  const recipientImage = post.recipients[0]?.avatarUrl

  const handleToggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      if (!workspaceSlug) return

      setMessageReactions((prev) => {
        const current = prev[messageId] ?? []
        const existing = current.find((r) => r.emoji === emoji)
        let updated: MessageReactions
        if (existing?.userReacted) {
          updated = current
            .map((r) => r.emoji === emoji ? { ...r, count: r.count - 1, userReacted: false } : r)
            .filter((r) => r.count > 0)
        } else if (existing) {
          updated = current.map((r) =>
            r.emoji === emoji ? { ...r, count: r.count + 1, userReacted: true } : r,
          )
        } else {
          updated = [...current, { emoji, count: 1, userReacted: true }]
        }
        return { ...prev, [messageId]: updated }
      })

      try {
        await togglePileOnReaction({ data: { slug: workspaceSlug, messageId, emoji } })
      } catch {
        setMessageReactions((prev) => {
          const current = prev[messageId] ?? []
          const existing = current.find((r) => r.emoji === emoji)
          let reverted: MessageReactions
          if (existing?.userReacted) {
            reverted = current
              .map((r) => r.emoji === emoji ? { ...r, count: r.count - 1, userReacted: false } : r)
              .filter((r) => r.count > 0)
          } else if (existing) {
            reverted = current.map((r) =>
              r.emoji === emoji ? { ...r, count: r.count + 1, userReacted: true } : r,
            )
          } else {
            reverted = [...current, { emoji, count: 1, userReacted: true }]
          }
          return { ...prev, [messageId]: reverted }
        })
      }
    },
    [workspaceSlug],
  )

  return (
    <>
      {/* Milestone type badge */}
      <div className={`-mx-4 -mt-3 mb-3 border-l-4 px-4 pt-3 sm:-mx-5 sm:px-5 ${colors.border}`}>
        <div className="mb-2 flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-eyebrow uppercase ${colors.badge}`}
            style={isCustom && meta.customMilestoneColor ? { backgroundColor: `${meta.customMilestoneColor}15`, color: meta.customMilestoneColor } : undefined}
          >
            {isCustom && meta.customMilestoneIcon ? (
              <span className="text-body">{meta.customMilestoneIcon}</span>
            ) : (
              <Icon className="size-3 fill-current" />
            )}
            {label}
          </span>
          {milestoneType === 'work_anniversary' && meta.yearsOfService && (
            <Badge variant="secondary" shape="pill">
              {meta.yearsOfService} {meta.yearsOfService === 1 ? 'year' : 'years'}
            </Badge>
          )}
        </div>
      </div>

      {/* Message body */}
      <div className="text-body leading-relaxed text-foreground/90">
        {post.messagePreview.length < post.messageBody.replace(/<[^>]*>/g, '').length ? (
          <>
            <span>{post.messagePreview}</span>
            <span className="cursor-pointer text-caption font-medium text-brand-strong"> Read more</span>
          </>
        ) : (
          <span>{post.messagePreview}</span>
        )}
      </div>

      {/* Hero image */}
      {post.mediaUrl && (
        <div className="mt-3 overflow-hidden rounded-lg">
          <img
            src={post.mediaUrl}
            alt=""
            className="max-h-96 w-full object-contain"
            loading="lazy"
          />
        </div>
      )}

      {/* Card signing preview or pile-on messages */}
      {isCardSigning ? (
        <CardSigningPreview
          pileOn={pileOn!}
          milestoneType={milestoneType}
          recipientName={recipientName}
          recipientImage={recipientImage}
          canPileOn={canPileOn}
          hasContributed={hasContributed}
          windowClosed={windowClosed}
          hasCard={hasCard}
          generatingCard={generatingCard}
          isCelebrant={isCelebrant}
          workspaceSlug={workspaceSlug}
          onSign={() => setShowSigningModal(true)}
          onGenerateCard={async () => {
            if (!workspaceSlug || !pileOn) return
            setGeneratingCard(true)
            try {
              await generateMilestoneCard({
                data: { slug: workspaceSlug, milestoneEventId: pileOn.milestoneEventId },
              })
              router.invalidate()
            } finally {
              setGeneratingCard(false)
            }
          }}
        />
      ) : (
        <>
          {/* Pile-on messages */}
          {pileOnMessages.length > 0 && (
            <div className="mt-3 rounded-lg border border-border bg-muted/30 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-caption font-medium text-muted-foreground">
                <MessageSquare className="size-3" />
                {pileOnMessages.length} {pileOnMessages.length === 1 ? 'message' : 'messages'} from the team
              </div>
              <div className="space-y-2.5">
                {visibleMessages.map((msg) => {
                  const reactions = messageReactions[msg.id] ?? []
                  const userReactedEmojis = reactions.filter((r) => r.userReacted).map((r) => r.emoji)

                  return (
                    <div key={msg.id} className="flex gap-2">
                      <Avatar src={msg.authorAvatarUrl} name={msg.authorName} size="xs" />
                      <div className="min-w-0 flex-1">
                        <span className="text-caption font-medium text-foreground">{msg.authorName}</span>
                        <p className="text-caption text-foreground/80">{msg.messageBody}</p>
                        {msg.gifUrl && (
                          <img src={msg.gifUrl} alt="" className="mt-1 max-h-24 rounded" loading="lazy" />
                        )}
                        {msg.audioUrl && (
                          <MiniAudioPlayer src={msg.audioUrl} duration={msg.audioDuration} />
                        )}
                        {(reactions.length > 0 || currentUserId) && (
                          <div className="relative mt-1 flex flex-wrap items-center gap-1">
                            {reactions.map((r) => (
                              <button
                                key={r.emoji}
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault()
                                  e.stopPropagation()
                                  handleToggleReaction(msg.id, r.emoji)
                                }}
                                className={cn(
                                  'inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-micro transition-colors',
                                  r.userReacted
                                    ? 'border-brand/30 bg-brand/5 text-brand-strong'
                                    : 'border-border bg-white text-muted-foreground hover:border-brand/20',
                                )}
                              >
                                <span className="text-caption">{r.emoji}</span>
                                <span>{r.count}</span>
                              </button>
                            ))}
                            {currentUserId && (
                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault()
                                    e.stopPropagation()
                                    setPickerOpenFor(pickerOpenFor === msg.id ? null : msg.id)
                                  }}
                                  className="inline-flex size-5 items-center justify-center rounded-full border border-border bg-white text-muted-foreground transition-colors hover:border-brand/20 hover:text-brand"
                                >
                                  <SmilePlus className="size-3" />
                                </button>
                                {pickerOpenFor === msg.id && (
                                  <ReactionPicker
                                    userReactions={userReactedEmojis}
                                    onToggle={(emoji) => {
                                      handleToggleReaction(msg.id, emoji)
                                      setPickerOpenFor(null)
                                    }}
                                    onClose={() => setPickerOpenFor(null)}
                                  />
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
              {pileOnMessages.length > 3 && !showAllMessages && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setShowAllMessages(true)
                  }}
                  className="mt-2 h-auto px-0 py-0.5 text-caption text-brand-strong"
                >
                  Show {pileOnMessages.length - 3} more messages
                </Button>
              )}
            </div>
          )}

          {/* Pile-on participation bar */}
          {pileOnMessages.length > 0 && !isCelebrant && workspaceSlug && pileOn && (
            <TeamParticipationBar slug={workspaceSlug} milestoneEventId={pileOn.milestoneEventId} />
          )}

          {/* Pile-on CTA */}
          {canPileOn && (
            <Button
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setShowPileOnModal(true)
              }}
              className="mt-3 gap-1.5 text-caption"
            >
              {hasContributed ? (
                <>
                  <Pencil className="size-3" />
                  Edit your message
                </>
              ) : (
                <>
                  <MessageSquarePlus className="size-3" />
                  Add your message
                </>
              )}
            </Button>
          )}

          {/* Pile-on modal */}
          {showPileOnModal && pileOn && workspaceSlug && (
            <MilestonePileOnModal
              slug={workspaceSlug}
              milestoneEventId={pileOn.milestoneEventId}
              celebrantName={recipientName}
              milestoneType={milestoneType}
              existingMessages={pileOnMessages}
              currentUserMessage={hasContributed ? pileOnMessages.find(
                (m) => m.id === pileOn.currentUserMessageId,
              ) : undefined}
              onClose={() => setShowPileOnModal(false)}
            />
          )}

          {/* Card buttons */}
          {pileOnMessages.length > 0 && windowClosed && workspaceSlug && (
            <div className="mt-2 flex items-center gap-2">
              {hasCard ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-caption"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    window.open(pileOn!.cardUrl!, '_blank')
                  }}
                >
                  <ExternalLink className="size-3" />
                  View Card
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-caption"
                  disabled={generatingCard}
                  onClick={async (e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setGeneratingCard(true)
                    try {
                      await generateMilestoneCard({
                        data: {
                          slug: workspaceSlug,
                          milestoneEventId: pileOn!.milestoneEventId,
                        },
                      })
                      router.invalidate()
                    } finally {
                      setGeneratingCard(false)
                    }
                  }}
                >
                  <Gift className="size-3" />
                  {generatingCard ? 'Generating...' : 'Generate Card'}
                </Button>
              )}
            </div>
          )}
        </>
      )}

      {/* Card signing modal */}
      {showSigningModal && pileOn && workspaceSlug && (
        <CardSigningModal
          slug={workspaceSlug}
          milestoneEventId={pileOn.milestoneEventId}
          celebrantName={recipientName}
          celebrantImage={recipientImage}
          milestoneType={milestoneType}
          cardTheme={pileOn.cardTheme}
          existingMessages={pileOnMessages}
          currentUserMessage={hasContributed ? pileOnMessages.find(
            (m) => m.id === pileOn.currentUserMessageId,
          ) : undefined}
          onClose={() => setShowSigningModal(false)}
        />
      )}

      {/* Points callout */}
      {post.pointsAwarded != null && post.pointsAwarded > 0 && (
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-warning-soft px-3 py-1.5 text-caption font-medium text-warning-strong">
          <Coins className="size-3.5" />
          {post.pointsAwarded} pts awarded
        </div>
      )}
    </>
  )
}

function CardSigningPreview({
  pileOn,
  milestoneType,
  recipientName,
  recipientImage,
  canPileOn,
  hasContributed,
  windowClosed,
  hasCard,
  generatingCard,
  isCelebrant,
  workspaceSlug,
  onSign,
  onGenerateCard,
}: {
  pileOn: NonNullable<FeedPost['pileOn']>
  milestoneType: string
  recipientName: string
  recipientImage?: string | null
  canPileOn: boolean
  hasContributed: boolean
  windowClosed: boolean
  hasCard: boolean
  generatingCard: boolean
  isCelebrant: boolean
  workspaceSlug?: string
  onSign: () => void
  onGenerateCard: () => void
}) {
  const theme = getThemeForEvent(pileOn.cardTheme)
  const ThemeIcon = getMilestoneIcon(milestoneType)
  const messages = pileOn.messages
  const previewAvatars = messages.slice(0, 5)
  const extraCount = messages.length - previewAvatars.length

  const label = milestoneType === 'birthday' ? 'Birthday' : milestoneType === 'work_anniversary' ? 'Work Anniversary' : 'Milestone'

  return (
    <div className="mt-3 space-y-2">
      {/* Card preview thumbnail */}
      <div
        className={cn(
          'overflow-hidden rounded-xl border border-border shadow-sm',
          canPileOn && 'cursor-pointer transition-shadow hover:shadow-md',
        )}
        onClick={canPileOn ? (e) => { e.preventDefault(); e.stopPropagation(); onSign() } : undefined}
      >
        <div className={cn('bg-gradient-to-b px-4 py-4 text-center', theme.headerGradient)}>
          <div className={cn('mx-auto mb-2 flex size-8 items-center justify-center rounded-full', theme.iconBg)}>
            <ThemeIcon className="size-4" />
          </div>
          {recipientImage && (
            <img
              src={recipientImage}
              alt=""
              className="mx-auto mb-1.5 size-10 rounded-full border-2 border-white object-cover shadow-sm"
            />
          )}
          <p className="text-body font-semibold text-foreground">
            Happy {label}, {recipientName}!
          </p>
        </div>

        {messages.length > 0 ? (
          <div className={cn('px-4 py-3', theme.cardBg)}>
            <div className="flex items-center justify-center gap-1">
              {previewAvatars.map((msg) => (
                <Avatar key={msg.id} src={msg.authorAvatarUrl} name={msg.authorName} size="xs" />
              ))}
              {extraCount > 0 && (
                <span className="flex size-6 items-center justify-center rounded-full bg-muted text-micro font-medium text-muted-foreground">
                  +{extraCount}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-center text-micro text-muted-foreground">
              {messages.length} {messages.length === 1 ? 'signature' : 'signatures'}
            </p>
          </div>
        ) : windowClosed ? (
          <div className={cn('px-4 py-3 text-center', theme.cardBg)}>
            <p className="text-micro text-muted-foreground">No signatures yet</p>
          </div>
        ) : null}
      </div>

      {/* Participation bar */}
      {messages.length > 0 && !isCelebrant && workspaceSlug && (
        <TeamParticipationBar slug={workspaceSlug} milestoneEventId={pileOn.milestoneEventId} labelMode="signed" />
      )}

      {/* CTA */}
      {canPileOn && (
        <Button
          variant="outline"
          size="sm"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            onSign()
          }}
          className="gap-1.5 text-caption"
        >
          {hasContributed ? (
            <>
              <Pencil className="size-3" />
              Edit your signature
            </>
          ) : (
            <>
              <PenLine className="size-3" />
              Sign the card
            </>
          )}
        </Button>
      )}

      {/* View/Share card after window closes */}
      {messages.length > 0 && windowClosed && workspaceSlug && (
        <div className="flex items-center gap-2">
          {hasCard ? (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-caption"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                window.open(pileOn.cardUrl!, '_blank')
              }}
            >
              <ExternalLink className="size-3" />
              View Card
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-caption"
              disabled={generatingCard}
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onGenerateCard()
              }}
            >
              <Gift className="size-3" />
              {generatingCard ? 'Generating…' : 'Share Card'}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

function TeamParticipationBar({
  slug,
  milestoneEventId,
  labelMode = 'percentage',
}: {
  slug: string
  milestoneEventId: string
  labelMode?: 'percentage' | 'signed'
}) {
  const [data, setData] = useState<{ contributed: number; eligible: number } | null>(null)

  useEffect(() => {
    getTeamParticipation({ data: { slug, milestoneEventId } })
      .then(setData)
      .catch(() => {})
  }, [slug, milestoneEventId])

  if (!data || data.eligible === 0) return null

  const pct = Math.round((data.contributed / data.eligible) * 100)

  return (
    <div className="mt-2 flex items-center gap-2 text-micro text-muted-foreground">
      <Users className="size-3 shrink-0" />
      <div className="h-1.5 flex-1 rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-brand transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="shrink-0 tabular-nums">
        {labelMode === 'signed'
          ? `${data.contributed}/${data.eligible} have signed`
          : `${pct}% (${data.contributed}/${data.eligible})`}
      </span>
    </div>
  )
}
