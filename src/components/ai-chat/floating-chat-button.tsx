import { useState, useRef } from 'react'
import { cn } from '@/lib/utils'
import { useAiAgentVisibility } from '@/lib/hooks/use-ai-agent'
import { AiChatWidget } from './ai-chat-widget'
import type { AiPlacement } from '@/lib/ai-agent.types'
import type { GiftItem } from '@/lib/gift-cart.types'

const DefaultBotIcon = () => (
  <svg
    className="size-7"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="3" y="11" width="18" height="10" rx="2" />
    <circle cx="12" cy="5" r="2" />
    <path d="M12 7v4" />
    <line x1="8" y1="16" x2="8" y2="16" strokeWidth="2" />
    <line x1="16" y1="16" x2="16" y2="16" strokeWidth="2" />
    <path d="M9 20h6" />
  </svg>
)

type FloatingChatButtonProps = {
  placement: AiPlacement
  open?: boolean
  onOpenChange?: (open: boolean) => void
  nodContext?: { message: string; recipientName: string; giftItems: GiftItem[] }
  /** False for signed-out visitors; the bot then shows only if the admin allows guests. */
  signedIn?: boolean
  onApplyMessage?: (text: string) => void
  onAddGiftItem?: (item: GiftItem) => void
  /** No floating launcher: the page opens the chat itself via `open`. */
  hideLauncher?: boolean
  /** Repositions the launcher where the default corner is taken. */
  launcherClassName?: string
  /** A question to send as soon as the chat opens; a new `key` sends again. */
  prompt?: { key: number; text: string }
}


export function FloatingChatButton({
  placement,
  open: controlledOpen,
  onOpenChange,
  nodContext,
  signedIn = true,
  onApplyMessage,
  onAddGiftItem,
  hideLauncher = false,
  launcherClassName,
  prompt,
}: FloatingChatButtonProps) {
  const [internalOpen, setInternalOpen] = useState(false)
  const { visible, allowsGuests, greeting, sessionMessageLimit, chatIconUrl } = useAiAgentVisibility(placement)

  const isControlled = controlledOpen !== undefined
  const isOpen = isControlled ? controlledOpen : internalOpen

  const setOpen = (value: boolean) => {
    if (onOpenChange) onOpenChange(value)
    if (!isControlled) setInternalOpen(value)
  }

  const hasOpened = useRef(false)
  if (isOpen) hasOpened.current = true

  if (!visible || (!signedIn && !allowsGuests)) return null

  return (
    <>
      {hasOpened.current && (
        <div className={isOpen ? '' : 'hidden'}>
          <AiChatWidget
            nodContext={nodContext}
            onApplyMessage={onApplyMessage}
            onAddGiftItem={onAddGiftItem}
            prompt={prompt}
            placement={placement}
            greeting={greeting}
            sessionMessageLimit={sessionMessageLimit}
            onClose={() => setOpen(false)}
          />
        </div>
      )}
      {!isOpen && !hideLauncher && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            'fixed bottom-6 right-6 z-[9998] flex size-14 items-center justify-center rounded-full bg-brand text-white shadow-lg transition-transform hover:scale-105 active:scale-95 animate-in fade-in zoom-in duration-300',
            launcherClassName,
          )}
          aria-label="Open chat assistant"
        >
          {chatIconUrl ? (
            <img
              src={chatIconUrl}
              alt="Chat assistant"
              className="size-9 rounded-full object-cover"
            />
          ) : (
            <DefaultBotIcon />
          )}
        </button>
      )}
    </>
  )
}
