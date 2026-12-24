import { useEffect, useRef } from 'react'
import { useEarlyTyping } from '@/lib/hooks/use-early-typing'
import { fontStack } from '@/lib/hooks/use-load-fonts'
import { Mic } from 'lucide-react'
import { cn } from '@/lib/utils'
import { cardBackgroundStyle, cardPaperStyle } from '@/components/nods/card-styles'
import { paperInk } from '@/components/pinboard/design'
import { RecipientNameInput } from './recipient-name-input'
import type { Background, Swatch, AppFont } from '@/components/nods/nod-editor.types'
import type { RecipientDetails, DeliveryAddress } from '@/lib/recipient.types'

export const MESSAGE_MAX_LENGTH = 3000

/**
 * The composer's card: a "To" line above the themed card, with the message
 * typed straight onto it.
 */
export function CardEditor({
  recipient,
  onRecipientChange,
  onAddressChange,
  allowLookup,
  message,
  onMessageChange,
  selectedBg,
  selectedSwatch,
  selectedFont,
  hasAudio,
  audioDuration,
}: {
  recipient: RecipientDetails
  onRecipientChange: (update: Partial<RecipientDetails>) => void
  onAddressChange: (update: Partial<DeliveryAddress>) => void
  allowLookup: boolean
  message: string
  onMessageChange: (value: string) => void
  selectedBg: Background | null
  selectedSwatch: Swatch | null
  selectedFont: AppFont | null
  hasAudio: boolean
  audioDuration: number | null
}) {
  // Light ink on a dark paper, as the recipient will see it.
  const { ink, soft } = paperInk(selectedSwatch)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  useEarlyTyping(textareaRef, message, onMessageChange)

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = el.scrollHeight + 'px'
  }, [message, selectedFont])

  return (
    <div className="flex w-full max-w-[440px] flex-col gap-3">
      <div className="flex items-center gap-2.5 border-b border-border py-1">
        <span className="text-body text-muted-foreground">To</span>
        <RecipientNameInput
          recipient={recipient}
          onChange={onRecipientChange}
          onAddressChange={onAddressChange}
          allowLookup={allowLookup}
          aria-label="Who is this nod for?"
          className="w-full bg-transparent py-1 pr-6 text-title text-foreground placeholder:font-sans placeholder:text-body-lg placeholder:text-muted-foreground/60 focus:outline-none"
        />
      </div>

      <div
        className="rounded-[18px] p-3 shadow-[0_24px_48px_-30px_rgba(80,40,20,0.45)] transition-colors duration-300 md:p-4"
        style={cardBackgroundStyle(selectedBg)}
      >
        <div
          className={cn(
            'flex min-h-[300px] flex-col rounded-[10px] p-6 shadow-[0_4px_24px_rgba(0,0,0,0.08),0_1.5px_6px_rgba(0,0,0,0.04)] md:min-h-[380px] md:p-8',
            !selectedSwatch && 'bg-paper',
          )}
          style={cardPaperStyle(selectedSwatch, selectedFont)}
        >
          <textarea
            ref={textareaRef}
            value={message}
            onChange={(e) => onMessageChange(e.target.value)}
            maxLength={MESSAGE_MAX_LENGTH}
            rows={6}
            aria-label="Your message"
            placeholder={'What do you want to say?\nWhat made you think of them?\nWhat do you wish you said sooner?'}
            className="w-full flex-1 resize-none overflow-hidden bg-transparent text-body-lg leading-relaxed placeholder:text-current placeholder:opacity-50 focus:outline-none"
            style={{ color: ink, ...(selectedFont ? { fontFamily: fontStack(selectedFont) } : {}) }}
          />

          <div className="mt-4 flex items-end justify-between gap-3">
            {hasAudio ? (
              <span className="flex items-center gap-2 rounded-full bg-white/80 px-3 py-1.5 font-sans shadow-sm backdrop-blur-sm">
                <Mic className="size-3.5 text-brand" />
                <span className="text-caption text-foreground/70">
                  Voice message
                  {audioDuration
                    ? ` (${Math.floor(audioDuration / 60)}:${(audioDuration % 60).toString().padStart(2, '0')})`
                    : ''}
                </span>
              </span>
            ) : (
              <span />
            )}
            <span
              className={cn(
                'font-sans text-micro tabular-nums transition-colors',
                message.length > MESSAGE_MAX_LENGTH * 0.9 && 'text-warning-strong',
                message.length === 0 && 'invisible',
              )}
              style={message.length > MESSAGE_MAX_LENGTH * 0.9 ? undefined : { color: soft }}
            >
              {message.length.toLocaleString()} / {MESSAGE_MAX_LENGTH.toLocaleString()}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
