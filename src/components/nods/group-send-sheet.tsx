import { useState } from 'react'
import { Check, Copy, Link2, Mail, MessageSquare } from 'lucide-react'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { cn, formatPrice } from '@/lib/utils'
import { sendGroupCard } from '@/lib/group-publish.functions'
import { defaultSendTime, sendProblem, sendTimeLabel, type SendDelivery, type SendWhen } from '@/lib/group-send'
import { fieldClass } from '@/components/ui/input'
import type { WhatsAppState } from '@/lib/nod-order-state'
import { flow } from './group-flow'

type Person = { contributorName: string }

/** `<input type="datetime-local">` wants local "YYYY-MM-DDTHH:mm". */
function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/**
 * "Send to {name}?" (Phase 5, B8 + B2): the only way a card goes out. Asks how
 * it reaches the recipient (or lets the organizer share the link themselves)
 * and when: now, or at a time that defaults to 9:00 in their own timezone.
 * Must render inside the dashboard's `.gathering-surface`.
 */
export function GroupSendSheet({
  open,
  onOpenChange,
  groupId,
  name,
  email,
  phone,
  deadline,
  scheduledAt,
  cards,
  unapproved,
  waiting,
  voiceNotes,
  pledged,
  onScheduled,
  onSent,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  groupId: string
  name: string | null
  email: string | null
  phone: string | null
  deadline: Date | string | null
  /** Already scheduled: the sheet opens on that time so it can be changed. */
  scheduledAt: Date | string | null
  /** Approved cards: the ones the recipient sees. */
  cards: number
  unapproved: Person[]
  waiting: Person[]
  voiceNotes: number
  pledged: number
  onScheduled: (at: string, contact: { email: string }) => void
  onSent: () => void
}) {
  const who = name ?? 'them'
  const [delivery, setDelivery] = useState<SendDelivery>(email ? 'email' : phone ? 'whatsapp' : 'email')
  const [emailValue, setEmailValue] = useState(email ?? '')
  const [phoneValue, setPhoneValue] = useState(phone ?? '')
  const [when, setWhen] = useState<SendWhen>(scheduledAt ? 'scheduled' : 'now')
  const [at, setAt] = useState(() => toLocalInput(scheduledAt ? new Date(scheduledAt) : defaultSendTime(deadline)))
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<{ revealUrl: string; whatsappUrl: string | null; whatsApp: WhatsAppState | null; emailed: boolean; emailLimited: boolean } | null>(null)
  const [copied, setCopied] = useState(false)

  const atDate = at ? new Date(at) : null
  const problem = sendProblem({
    when,
    delivery,
    email: emailValue,
    phone: phoneValue,
    scheduledAt: when === 'scheduled' ? atDate : null,
  })
  const waitingNames = waiting.slice(0, 3).map((p) => p.contributorName.split(' ')[0])
  const others = waiting.length - waitingNames.length

  const summary = [
    `${cards} card${cards === 1 ? '' : 's'}`,
    voiceNotes > 0 && `${voiceNotes} voice note${voiceNotes === 1 ? '' : 's'}`,
    pledged > 0 && `${formatPrice(String(pledged), 'NGN')} pledged`,
  ].filter(Boolean)

  const handleSend = async () => {
    if (problem || sending || cards === 0) return
    setError(null)
    setSending(true)
    try {
      const result = await sendGroupCard({
        data: {
          groupId,
          when,
          delivery,
          scheduledAt: when === 'scheduled' && atDate ? atDate.toISOString() : undefined,
          recipientEmail: delivery === 'email' ? emailValue.trim() : undefined,
          recipientPhone: delivery === 'whatsapp' ? phoneValue.trim() : undefined,
        },
      })
      if (result.status === 'scheduled') {
        onScheduled(result.scheduledAt!, { email: emailValue.trim() })
        onOpenChange(false)
      } else {
        setSent({ revealUrl: result.revealUrl!, whatsappUrl: result.whatsappUrl, whatsApp: result.whatsApp, emailed: result.emailed, emailLimited: result.emailLimited })
        onSent()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send the card')
    } finally {
      setSending(false)
    }
  }

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard blocked: the link is on screen to copy by hand.
    }
  }

  const option = (value: SendDelivery, icon: React.ReactNode, label: string) => (
    <label
      className={cn(
        'flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-body transition-colors',
        delivery === value
          ? 'border-gather-accent bg-gather-accent/[0.06] text-gather-ink'
          : 'border-gather-seat-dim text-gather-ink-soft',
      )}
    >
      <input
        type="radio"
        name="send-delivery"
        value={value}
        checked={delivery === value}
        onChange={() => {
          setDelivery(value)
          if (value !== 'email') setWhen('now')
        }}
        className="accent-gather-accent"
      />
      {icon}
      {label}
    </label>
  )

  return (
    <Sheet open={open} onOpenChange={(o) => !sending && onOpenChange(o)}>
      <SheetContent
        side="bottom"
        onClose={() => !sending && onOpenChange(false)}
        className="bg-gather-surface lg:inset-x-auto lg:right-0 lg:top-0 lg:h-full lg:max-h-none lg:w-[420px] lg:rounded-none"
      >
        <SheetHeader className="border-b border-gather-seat-dim pb-4">
          <SheetTitle className="text-title text-gather-ink">
            {!sent ? `Send to ${who}?` : delivery === 'email' && !sent.emailed ? 'The card is ready' : `Sent to ${who}`}
          </SheetTitle>
        </SheetHeader>

        {sent ? (
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5" data-testid="send-done">
            {delivery === 'email' && (
              <p className="text-body text-gather-ink">
                {sent.emailed
                  ? `We’ve emailed ${who} their card.`
                  : `${sent.emailLimited ? 'You’ve reached today’s email limit' : `We couldn’t email ${who}`}. Share this link with them instead.`}
              </p>
            )}
            {sent.whatsApp === 'sending' && (
              <p className="text-body text-gather-ink">We’re sending {who} their card on WhatsApp, from Thirdnod’s number.</p>
            )}
            {delivery === 'whatsapp' && sent.whatsappUrl && (
              <>
                <p className="text-body text-gather-ink">
                  {sent.whatsApp === null
                    ? `One last tap: send ${who} the link on WhatsApp.`
                    : sent.whatsApp === 'waiting'
                    ? `We’re asking ${who} on WhatsApp if they’d like to open it. They get the link when they reply YES. You can send it yourself too.`
                    : `${sent.whatsApp === 'limited' ? 'You’ve reached today’s WhatsApp limit' : sent.whatsApp === 'number-limited' ? `You can’t send ${who} any more WhatsApp nods today` : `We couldn’t message ${who} on WhatsApp`}. Send them the link yourself instead.`}
                </p>
                <a
                  href={sent.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(flow.primary, 'w-full')}
                >
                  <MessageSquare className="size-4" />
                  Open WhatsApp
                </a>
              </>
            )}
            {delivery === 'link' && <p className="text-body text-gather-ink">Here&rsquo;s {who}&rsquo;s link. Share it however you like.</p>}
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1 truncate rounded-xl border border-gather-seat-dim bg-gather-card px-3 py-2.5 text-body text-gather-ink-soft" data-testid="reveal-link">
                {sent.revealUrl}
              </div>
              <button
                type="button"
                onClick={() => copy(sent.revealUrl)}
                className={flow.neutral}
              >
                {copied ? <><Check className="size-4" />Copied</> : <><Copy className="size-4" />Copy</>}
              </button>
            </div>
            <a
              href={sent.revealUrl}
              className="block text-center text-body font-medium text-gather-ink-soft underline-offset-4 hover:text-gather-ink hover:underline"
            >
              See what {who} opens
            </a>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
              <section>
                <p className="text-body text-gather-ink">{summary.join(' · ')}</p>
                {waiting.length > 0 && (
                  <p className="mt-1.5 text-body text-gather-ink-soft">
                    {waitingNames.join(', ')}
                    {others > 0 ? ` and ${others} other${others === 1 ? '' : 's'}` : ''}{' '}
                    {waiting.length === 1 ? 'hasn’t' : 'haven’t'} signed yet. Once it&rsquo;s sent, no one else can sign.
                  </p>
                )}
                {unapproved.length > 0 && (
                  <p className="mt-1.5 text-body text-gather-accent">
                    {unapproved.length === 1
                      ? `${unapproved[0]!.contributorName.split(' ')[0]}’s card still needs your ok, so it won’t be included.`
                      : `${unapproved.length} cards still need your ok, so they won’t be included.`}
                  </p>
                )}
              </section>

              <fieldset className="space-y-2">
                <legend className="mb-2 text-body font-medium text-gather-ink">Send to</legend>
                {option('email', <Mail className="size-4" />, 'Email')}
                {delivery === 'email' && (
                  <input
                    type="email"
                    aria-label={`${who}’s email`}
                    placeholder="Their email"
                    value={emailValue}
                    onChange={(e) => setEmailValue(e.target.value)}
                    className={fieldClass}
                  />
                )}
                {option('whatsapp', <MessageSquare className="size-4" />, 'WhatsApp')}
                {delivery === 'whatsapp' && (
                  <input
                    type="tel"
                    aria-label={`${who}’s WhatsApp number`}
                    placeholder="Their WhatsApp number"
                    value={phoneValue}
                    onChange={(e) => setPhoneValue(e.target.value)}
                    className={fieldClass}
                  />
                )}
                {option('link', <Link2 className="size-4" />, 'I’ll share the link myself')}
              </fieldset>

              <fieldset>
                <legend className="mb-2 text-body font-medium text-gather-ink">When</legend>
                <div className="flex gap-2">
                  {(['now', 'scheduled'] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      aria-pressed={when === w}
                      disabled={w === 'scheduled' && delivery !== 'email'}
                      onClick={() => setWhen(w)}
                      className={cn(when === w ? flow.primary : flow.neutral, 'min-w-0 flex-1')}
                    >
                      {w === 'now' ? 'Now' : atDate && !Number.isNaN(atDate.getTime()) ? sendTimeLabel(atDate) : 'Later'}
                    </button>
                  ))}
                </div>
                {delivery !== 'email' && (
                  <p className="mt-1.5 text-caption text-gather-ink-soft">Scheduling needs an email address, so we can deliver it for you.</p>
                )}
                {when === 'scheduled' && (
                  <input
                    type="datetime-local"
                    aria-label="Send at"
                    value={at}
                    onChange={(e) => setAt(e.target.value)}
                    className={cn(fieldClass, 'mt-2')}
                  />
                )}
              </fieldset>

              {error && (
                <p role="alert" className="text-body text-destructive">
                  {error}
                </p>
              )}
            </div>

            <div className="border-t border-gather-seat-dim px-5 py-4">
              <button
                type="button"
                onClick={handleSend}
                disabled={!!problem || sending || cards === 0}
                className={cn(flow.primary, 'w-full')}
              >
                {sending ? (
                  <Spinner size="sm" />
                ) : when === 'scheduled' && atDate ? (
                  `Schedule for ${sendTimeLabel(atDate)}`
                ) : (
                  `Send to ${who} now`
                )}
              </button>
              {problem && <p className="mt-2 text-center text-caption text-gather-ink-soft">{problem}</p>}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
