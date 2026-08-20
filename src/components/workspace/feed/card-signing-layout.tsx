import { Avatar } from '@/components/ui/avatar'
import { MiniAudioPlayer } from '@/components/ui/mini-audio-player'
import { cn } from '@/lib/utils'
import { getThemeForEvent, getMilestoneIcon, type CardTheme } from './card-themes'

type SignatureMessage = {
  id: string
  authorName: string
  authorAvatarUrl: string | null
  messageBody: string
  gifUrl: string | null
  audioUrl: string | null
  audioDuration: number | null
  emojiStamp?: string | null
  reactions?: Array<{ emoji: string; count: number; userReacted?: boolean }>
}

export function CardSigningLayout({
  theme: themeProp,
  themeSlug,
  celebrantName,
  celebrantImage,
  milestoneType,
  milestoneLabel,
  headerText,
  eventDate,
  yearsOfService,
  messages,
  compact,
  children,
  footer,
}: {
  theme?: CardTheme
  themeSlug?: string | null
  celebrantName: string
  celebrantImage?: string | null
  milestoneType: string
  milestoneLabel?: string
  headerText?: string
  eventDate?: string | null
  yearsOfService?: number | null
  messages: SignatureMessage[]
  compact?: boolean
  children?: React.ReactNode
  footer?: React.ReactNode
}) {
  const theme = themeProp ?? getThemeForEvent(themeSlug)
  const Icon = getMilestoneIcon(milestoneType)

  const label =
    milestoneLabel ??
    (milestoneType === 'birthday'
      ? 'Birthday'
      : milestoneType === 'work_anniversary'
        ? 'Work Anniversary'
        : 'Milestone')

  return (
    <div className={cn('overflow-hidden rounded-2xl shadow-lg', theme.cardBg)}>
      {/* Header */}
      <div
        className={cn(
          'bg-gradient-to-b px-6 pb-5 pt-6 text-center',
          theme.headerGradient,
          compact && 'px-4 pb-3 pt-4',
        )}
      >
        <div
          className={cn(
            'mx-auto mb-3 flex size-12 items-center justify-center rounded-full',
            theme.iconBg,
            compact && 'mb-2 size-10',
          )}
        >
          <Icon className={cn('size-5', compact && 'size-4')} />
        </div>

        {celebrantImage && (
          <img
            src={celebrantImage}
            alt=""
            className={cn(
              'mx-auto mb-2 size-16 rounded-full border-4 border-white object-cover shadow-md',
              compact && 'size-12 border-2',
            )}
          />
        )}

        <h2
          className={cn(
            'font-heading text-xl text-foreground',
            theme.fontClass,
            compact && 'text-base',
          )}
        >
          {headerText ?? `Happy ${label}, ${celebrantName}!`}
        </h2>

        {milestoneType === 'work_anniversary' && yearsOfService != null && (
          <p className={cn('mt-0.5 text-sm font-medium', theme.accent, compact && 'text-xs')}>
            {yearsOfService} {yearsOfService === 1 ? 'Year' : 'Years'} of Service
          </p>
        )}

        {eventDate && !compact && (
          <p className="mt-0.5 text-xs text-muted-foreground">
            {new Date(eventDate + 'T00:00:00').toLocaleDateString('en-US', {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </p>
        )}
      </div>

      {/* Signatures grid */}
      {messages.length > 0 && (
        <div
          className={cn(
            'border-t border-border/30 px-6 py-5',
            compact && 'px-4 py-3',
          )}
        >
          {!compact && (
            <p className="mb-3 text-center text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
              Signatures
            </p>
          )}
          <div
            className={cn(
              'grid gap-3',
              compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
            )}
          >
            {messages.map((msg) => (
              <SignatureCard
                key={msg.id}
                msg={msg}
                theme={theme}
                compact={compact}
              />
            ))}
          </div>
        </div>
      )}

      {/* Compose slot */}
      {children && (
        <div className="border-t border-border/30 px-6 py-4">
          {children}
        </div>
      )}

      {/* Footer slot */}
      {footer && (
        <div
          className={cn(
            'border-t border-border/20 px-6 py-3 text-center',
            theme.footerBg,
          )}
        >
          {footer}
        </div>
      )}
    </div>
  )
}

function SignatureCard({
  msg,
  theme,
  compact,
}: {
  msg: SignatureMessage
  theme: CardTheme
  compact?: boolean
}) {
  const reactions = msg.reactions ?? []

  return (
    <div
      className={cn(
        'rounded-xl border p-3',
        theme.signatureBg,
        theme.signatureBorder,
        compact && 'p-2',
      )}
    >
      <div className="mb-1.5 flex items-center gap-2">
        <Avatar src={msg.authorAvatarUrl} name={msg.authorName} size="xs" />
        <span className="text-xs font-medium text-foreground">
          {msg.authorName}
        </span>
        {msg.emojiStamp && (
          <span className="ml-auto text-base">{msg.emojiStamp}</span>
        )}
      </div>

      <p
        className={cn(
          'text-sm leading-relaxed text-foreground/80',
          compact && 'text-xs',
        )}
      >
        {msg.messageBody.length > 280
          ? `${msg.messageBody.slice(0, 277)}…`
          : msg.messageBody}
      </p>

      {msg.gifUrl && (
        <img
          src={msg.gifUrl}
          alt=""
          className="mt-2 max-h-28 rounded-lg"
          loading="lazy"
        />
      )}

      {msg.audioUrl && (
        <MiniAudioPlayer src={msg.audioUrl} duration={msg.audioDuration} />
      )}

      {reactions.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {reactions.map((r) => (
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
  )
}
