import { useLayoutEffect, useRef, useState } from 'react'
import { Check, Copy, Gift, Link as LinkIcon, Mail, MessageCircle, Printer, UserCheck } from 'lucide-react'
import { Button } from '@/components/ui/app-button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cardBackgroundStyle, cardPaperStyle } from '@/components/nods/card-styles'
import { paperInk } from '@/components/pinboard/design'
import { whatsappReminderUrl } from '@/lib/group-invite-links'
import { useLoadFont } from '@/lib/hooks/use-load-fonts'
import { cn, formatPrice } from '@/lib/utils'
import type { GiftItem } from '@/lib/gift-cart.types'
import type { NodEmailState, WhatsAppState } from '@/lib/nod-order-state'
import { SenderGiftPanel } from '@/components/gifts/gift-share'
import type { SenderGift } from '@/lib/services/sender-gift'
import { SendingBird } from './illustrations'

export type NodTheme = {
  background: { colorHex: string | null; fileUrl: string | null } | null
  swatch: { previewUrl: string | null; colorHex: string | null } | null
  font: { familyName: string; fileUrl: string } | null
}

/** What was paid for along with the nod. */
export type PaidOrder = {
  orderId: string
  gifts: GiftItem[]
  /** Its link and password, when there is something to claim. */
  gift: SenderGift | 'preparing' | null
  total: string
  currencyCode: string
  /** Where the gift is going; null when nothing is posted. */
  deliveryPlace: string | null
}

/**
 * Shown once a nod is out: the card beside how it's getting there. When neither an email nor
 * our WhatsApp message is on its way, it asks the sender to share the link instead.
 */
export function SuccessModal({
  recipientName,
  message,
  theme,
  email,
  emailState,
  phoneNumber,
  whatsAppState,
  contactSaved = false,
  copyNote,
  noteUrl,
  order,
  onSendAnother,
  onGoHome,
}: {
  recipientName: string
  message: string
  theme: NodTheme
  email: string
  /** How that email went; ignored without an email. */
  emailState: NodEmailState | 'limited'
  phoneNumber: string
  /** How our WhatsApp message is going; null when we don't send one. */
  whatsAppState: WhatsAppState | null
  /** The recipient was added to (or updated in) the sender's contacts. */
  contactSaved?: boolean
  /** The physical copy on its way, e.g. "A printed copy is on its way to Lagos". */
  copyNote?: string | null
  noteUrl: string
  order?: PaidOrder
  onSendAnother: () => void
  onGoHome: () => void
}) {
  const [copied, setCopied] = useState(false)
  const firstName = recipientName.split(/\s+/)[0] || 'them'
  const hasEmail = email.trim().length > 0
  const emailed = hasEmail && (emailState === 'sent' || emailState === 'sending')
  const onWhatsApp = whatsAppState === 'sent' || whatsAppState === 'sending'
  const delivered = emailed || onWhatsApp
  const whatsApp = delivered ? null : whatsappReminderUrl(phoneNumber, `I sent you a nod: ${noteUrl}`)
  const shownUrl = noteUrl.replace(/^https?:\/\//, '')

  const copyLink = () => {
    void navigator.clipboard.writeText(noteUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  const copyLabel = copied ? <><Check className="size-3.5" />Copied!</> : <><Copy className="size-3.5" />{order?.gift ? 'Copy nod link' : 'Copy link'}</>

  return (
    <Dialog open={true} onOpenChange={() => {}}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col overflow-y-auto bg-card p-0 md:max-w-[860px] md:flex-row md:overflow-hidden">
        <div className="hidden w-[380px] shrink-0 flex-col items-center justify-center gap-5 bg-brand-soft px-9 py-10 md:flex">
          <SentCard message={message} theme={theme} noteUrl={noteUrl} />
          <SendingBird className="h-36" />
        </div>
        <div className="flex shrink-0 items-center gap-4 bg-brand-soft px-6 py-4 md:hidden">
          <SendingBird className="h-24" />
          <p className="line-clamp-2 min-w-0 break-words text-body-sm text-ink-soft">“{message.trim()}”</p>
        </div>

        {/* From md up only this side scrolls, so the card stays in view. */}
        <div className="flex min-w-0 flex-1 flex-col justify-center-safe gap-5 p-6 *:shrink-0 md:overflow-y-auto md:p-10">
          <div>
            <DialogTitle className="text-title-lg md:text-headline">
              {delivered ? `Sent to ${firstName}` : `Your nod is ready for ${firstName}`}
            </DialogTitle>
            <DialogDescription className="mt-1">
              {delivered ? 'Here’s how your nod is getting there.' : `Share the link so ${firstName} can open it.`}
            </DialogDescription>
          </div>

          <ul className="flex flex-col gap-3.5">
            {emailed && <Detail icon={Mail} title={`${emailState === 'sending' ? 'Emailing' : 'Emailed to'} ${email.trim()}`} note="It opens straight to your card" />}
            {hasEmail && !emailed && (
              <Detail
                icon={Mail}
                title={emailState === 'limited' ? 'You’ve reached today’s email limit' : `We couldn’t email ${email.trim()}`}
                note={delivered ? undefined : 'Share the link below instead'}
              />
            )}
            {onWhatsApp && (
              <Detail icon={MessageCircle} title={`${whatsAppState === 'sending' ? 'Sending to' : 'Sent to'} ${phoneNumber} on WhatsApp`} note="It comes from Thirdnod’s number" />
            )}
            {whatsAppState === 'waiting' && (
              <Detail
                icon={MessageCircle}
                title={`We’re asking ${firstName} on WhatsApp if they’d like to read it`}
                note="They get the link when they reply YES. You can share it yourself too"
              />
            )}
            {(whatsAppState === 'failed' || whatsAppState === 'limited' || whatsAppState === 'number-limited') && (
              <Detail
                icon={MessageCircle}
                title={
                  whatsAppState === 'limited'
                    ? 'You’ve reached today’s WhatsApp limit'
                    : whatsAppState === 'number-limited'
                    ? `You can’t send ${firstName} any more WhatsApp nods today`
                    : `We couldn’t message ${phoneNumber} on WhatsApp`
                }
                note={delivered ? undefined : 'Share the link below instead'}
              />
            )}
            {copyNote && <Detail icon={Printer} title={copyNote} />}
            {contactSaved && (
              <Detail icon={UserCheck} title={`${recipientName} saved to your contacts`} note="Pick the name next time, no retyping" />
            )}
            {delivered && !order && <Detail icon={LinkIcon} title="You can share the link too" note="It works in any chat" />}
          </ul>

          {order && (
            <div className="rounded-xl border border-border px-3.5 pt-3.5">
              <ul className="flex flex-col gap-3">
                {order.gifts.map((gift) => (
                  <li key={gift.id} className="flex items-center gap-3">
                    <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                      {gift.imageUrl
                        ? <img src={gift.imageUrl} alt="" className="size-full object-cover" />
                        : <Gift className="size-4 text-muted-foreground" />}
                    </span>
                    <span className="min-w-0 text-body">
                      <span className="block truncate font-semibold text-foreground">
                        {gift.productName}{gift.quantity > 1 ? ` × ${gift.quantity}` : ''}
                      </span>
                      {order.deliveryPlace && (
                        <span className="block text-caption text-muted-foreground">Going to {order.deliveryPlace}</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              <div className={cn('flex min-h-11 items-center justify-between text-body text-foreground', order.gifts.length > 0 && 'mt-3 border-t border-border')}>
                <span>Paid {formatPrice(order.total, order.currencyCode)}</span>
                <a href={`/shop/order/${order.orderId}`} className="flex min-h-11 items-center font-semibold text-brand-strong hover:underline">
                  View order
                </a>
              </div>
            </div>
          )}

          {order?.gift && <SenderGiftPanel gift={order.gift} className="p-3.5" />}

          {whatsApp && (
            <Button
              variant="brand"
              className="w-full"
              nativeButton={false}
              render={<a href={whatsApp} target="_blank" rel="noreferrer" />}
            >
              <MessageCircle />
              Share on WhatsApp
            </Button>
          )}

          <div className="flex flex-col gap-2.5">
            <div className="flex h-11 items-center gap-2 rounded-full border border-border bg-muted/40 pl-4 pr-1.5">
              <span className="min-w-0 flex-1 truncate text-body text-muted-foreground">{shownUrl}</span>
              {(delivered || whatsApp) && (
                <button
                  type="button"
                  onClick={copyLink}
                  className="flex h-full shrink-0 items-center gap-1.5 px-2.5 text-body font-semibold text-foreground transition-colors hover:text-brand-strong"
                >
                  {copyLabel}
                </button>
              )}
            </div>
            {!delivered && !whatsApp && (
              <Button variant="brand" className="w-full" onClick={copyLink}>{copyLabel}</Button>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            <Button variant={delivered ? 'brand' : 'outline'} className="w-full" onClick={onSendAnother}>
              Send another nod
            </Button>
            {delivered ? (
              <Button variant="outline" className="w-full" onClick={onGoHome}>Continue to home</Button>
            ) : (
              <button type="button" onClick={onGoHome} className="h-11 text-body font-semibold text-ink-soft underline underline-offset-4 hover:text-foreground">
                Continue to home
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Detail({ icon: Icon, title, note }: { icon: typeof Mail; title: string; note?: string }) {
  return (
    <li className="flex items-start gap-2.5 text-body text-foreground">
      <Icon className="mt-0.5 size-4 shrink-0 text-brand" />
      <span className="min-w-0 break-words">
        {title}
        {note && <span className="block text-caption text-muted-foreground">{note}</span>}
      </span>
    </li>
  )
}

/** The sender's card, cut short with a link to the whole nod when the message is long. */
function SentCard({ message, theme, noteUrl }: { message: string; theme: NodTheme; noteUrl: string }) {
  useLoadFont(theme.font)
  const textRef = useRef<HTMLParagraphElement>(null)
  const [long, setLong] = useState(false)
  const { ink } = paperInk(theme.swatch)

  useLayoutEffect(() => {
    const el = textRef.current
    if (el) setLong(el.scrollHeight > el.clientHeight + 1)
  }, [message])

  return (
    <div className="w-full rounded-2xl p-3 shadow-[0_14px_30px_rgba(125,47,29,0.16)]" style={cardBackgroundStyle(theme.background)}>
      <div className={cn('overflow-hidden rounded-lg', !theme.swatch && 'bg-paper')} style={{ ...cardPaperStyle(theme.swatch, theme.font), color: ink }}>
        <p
          ref={textRef}
          className={cn(
            'mx-5 mt-5 max-h-56 overflow-hidden whitespace-pre-wrap break-words text-body leading-relaxed',
            long ? '[mask-image:linear-gradient(to_bottom,#000_65%,transparent)]' : 'mb-5',
          )}
        >
          {message.trim()}
        </p>
        {long && (
          <a
            href={noteUrl}
            target="_blank"
            rel="noreferrer"
            className="flex h-11 items-center justify-center border-t border-current/15 font-sans text-body font-semibold hover:underline"
          >
            Read the full nod
          </a>
        )}
      </div>
    </div>
  )
}
