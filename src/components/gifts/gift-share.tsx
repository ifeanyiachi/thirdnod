import { useEffect, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Check, Copy, Gift } from 'lucide-react'
import { Button } from '@/components/ui/app-button'
import { Spinner } from '@/components/ui/spinner'
import { resetGiftPassword, sendGiftPasswordForMe } from '@/lib/gift-link.functions'
import type { PasswordChannel, PasswordSend } from '@/lib/services/gift-password-send'
import type { SenderGift } from '@/lib/services/sender-gift'
import { cn } from '@/lib/utils'

const POLL_MS = 2500
/** After this long the page stops asking; the gift will be in the wallet. */
const GIVE_UP_MS = 2 * 60_000

/** A gift's link and password for its sender, in a panel. Waits for them while the payment is confirmed. */
export function SenderGiftPanel({ gift, className }: { gift: SenderGift | 'preparing'; className?: string }) {
  const router = useRouter()
  const preparing = gift === 'preparing'
  const [gaveUp, setGaveUp] = useState(false)

  useEffect(() => {
    if (!preparing || gaveUp) return
    const poll = setInterval(() => void router.invalidate(), POLL_MS)
    const stop = setTimeout(() => setGaveUp(true), GIVE_UP_MS)
    return () => {
      clearInterval(poll)
      clearTimeout(stop)
    }
  }, [preparing, gaveUp, router])

  return (
    <section aria-label="Gift link and password" className={cn('rounded-xl border border-border bg-card p-5', className)}>
      {preparing ? (
        <p role="status" className="flex items-center gap-2.5 text-body text-muted-foreground">
          {gaveUp ? <Gift className="size-4 shrink-0" /> : <Spinner size="sm" />}
          {gaveUp
            ? 'Your payment is still being confirmed. The gift link and password will be in your wallet, under Sent Gifts.'
            : 'Getting the gift link and password ready…'}
        </p>
      ) : (
        <GiftShare gift={gift} />
      )}
    </section>
  )
}

/** The link and password, copied one at a time so they aren't sent together. */
export function GiftShare({ gift, onNewPassword }: { gift: SenderGift; onNewPassword?: (password: string) => void }) {
  const [reset, setReset] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [origin, setOrigin] = useState('')
  useEffect(() => setOrigin(window.location.origin), [])

  if (gift.status !== 'pending') {
    return (
      <p className="flex items-center gap-2.5 text-body text-foreground">
        <Gift className="size-4 shrink-0 text-brand" />
        {gift.status === 'claimed'
          ? `Claimed${gift.claimedByName ? ` by ${gift.claimedByName}` : ''}`
          : gift.status === 'expired'
            ? 'Nobody claimed this gift in time, so its value went back to your wallet.'
            : 'This gift was cancelled.'}
      </p>
    )
  }

  const password = reset ?? gift.password
  const link = `${origin}/gift/${gift.token}`
  const linkSent = gift.emailed || gift.passwordSend?.linkOnWhatsApp

  const newPassword = async () => {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      const result = await resetGiftPassword({ data: { giftLinkId: gift.id } })
      setReset(result.password)
      onNewPassword?.(result.password)
      setConfirming(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t work. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-body font-semibold text-foreground">Send them their gift</p>
        <p className="mt-0.5 text-caption text-muted-foreground">
          {password && linkSent
            ? 'We send them the link, but without the password. Send them that yourself, or have us do it.'
            : password
            ? 'They need both to claim it. Send the password separately from the link.'
            : 'Anyone with this link can claim the gift. Add a password to protect it.'}
          {gift.needsAddress && ' They’ll add their delivery address when they claim it.'}
        </p>
      </div>
      <CopyRow label="Gift link" value={link} shown={link.replace(/^https?:\/\//, '')} />
      {password && <CopyRow label="Password" value={password} strong />}
      {password && gift.passwordSend && <SendPassword key={password} giftLinkId={gift.id} send={gift.passwordSend} isNew={reset !== null} />}

      {confirming ? (
        <div className="flex flex-col gap-2.5 rounded-lg bg-muted/50 p-3">
          <p className="text-body-sm text-foreground">
            {password ? 'The old password will stop working. You’ll need to send them the new one.' : 'They won’t be able to claim it until you send them the password.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="brand" disabled={saving} onClick={newPassword}>
              {saving ? 'Saving…' : password ? 'Get a new one' : 'Add password'}
            </Button>
            <Button size="sm" variant="outline" disabled={saving} onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button size="sm" variant="ghost" className="-ml-4 self-start" onClick={() => setConfirming(true)}>
          {password ? 'Get a new password' : 'Add a password'}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-caption text-destructive-strong">
          {error}
        </p>
      )}
    </div>
  )
}

/** Has us send the password, for senders who'd rather not contact them. Asks first: a wrong number would get it. */
function SendPassword({ giftLinkId, send, isNew }: { giftLinkId: string; send: PasswordSend; /** Just made here, so what was sent before is out of date. */ isNew: boolean }) {
  const [last, setLast] = useState(isNew ? null : send.last)
  const [choosing, setChoosing] = useState(false)
  const [sending, setSending] = useState<PasswordChannel | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (!send.whatsApp && !send.email) return null

  const sendBy = async (via: PasswordChannel) => {
    if (sending) return
    setSending(via)
    setError(null)
    try {
      setLast(await sendGiftPasswordForMe({ data: { giftLinkId, via } }))
      setChoosing(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t work. Try again.')
    } finally {
      setSending(null)
    }
  }

  const onItsWay = last?.state === 'waiting' || last?.state === 'sending'
  return (
    <div className="flex flex-col gap-2.5">
      {last && (
        <p role="status" className="text-body-sm text-foreground">
          {last.state === 'failed'
            ? 'We couldn’t send the password on WhatsApp.'
            : last.state === 'waiting'
              ? 'We’ll send the password on WhatsApp once they reply YES to your nod.'
              : last.via === 'email'
                ? 'We emailed them the password.'
                : last.state === 'sending'
                  ? 'We’re sending the password on WhatsApp.'
                  : 'We sent the password on WhatsApp.'}
        </p>
      )}
      {choosing ? (
        <div className="flex flex-col gap-2.5 rounded-lg bg-muted/50 p-3">
          <p className="text-body-sm text-foreground">
            Where should we send it? Whoever gets it can claim the gift, so check it’s theirs.
          </p>
          <div className="flex flex-col items-start gap-2">
            {send.whatsApp && (
              <Button size="sm" variant="brand" disabled={!!sending} onClick={() => sendBy('whatsapp')} className="max-w-full">
                <span className="truncate">{sending === 'whatsapp' ? 'Sending…' : `WhatsApp ${send.whatsApp}`}</span>
              </Button>
            )}
            {send.email && (
              <Button size="sm" variant={send.whatsApp ? 'outline' : 'brand'} disabled={!!sending} onClick={() => sendBy('email')} className="max-w-full">
                <span className="truncate">{sending === 'email' ? 'Sending…' : `Email ${send.email}`}</span>
              </Button>
            )}
            <Button size="sm" variant="ghost" disabled={!!sending} onClick={() => setChoosing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        !onItsWay && (
          <Button size="sm" variant={last ? 'ghost' : 'outline'} className={cn('self-start', last && '-ml-4')} onClick={() => setChoosing(true)}>
            {last ? 'Send the password again' : 'Send the password for me'}
          </Button>
        )
      )}
      {error && (
        <p role="alert" className="text-caption text-destructive-strong">
          {error}
        </p>
      )}
    </div>
  )
}

function CopyRow({ label, value, shown = value, strong = false }: { label: string; value: string; shown?: string; strong?: boolean }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard blocked: it is on screen to copy by hand.
    }
  }
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 py-1 pl-3.5 pr-1">
      <div className="min-w-0 flex-1">
        <p className="text-caption text-muted-foreground">{label}</p>
        <p className={cn('truncate text-foreground', strong ? 'text-body-lg font-bold tracking-wider' : 'text-body')}>{shown}</p>
      </div>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? `${label} copied` : `Copy ${label.toLowerCase()}`}
        className="flex h-11 shrink-0 items-center gap-1.5 rounded-md px-3 text-body font-semibold text-foreground transition-colors hover:text-brand-strong"
      >
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  )
}
