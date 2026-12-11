import { useEffect } from 'react'
import { Check, Copy, UserCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { HuggingHeartIllustration } from './illustrations'

export function SuccessModal({
  heading,
  recipientName,
  channels = [],
  contactSaved = false,
  noteUrl,
  linkCopied,
  onCopyLink,
  onSendAnother,
  onGoHome,
}: {
  heading: string
  recipientName: string
  /** How the nod went out beyond its link, e.g. "Emailed to ada@example.com". */
  channels?: string[]
  /** The recipient was added to (or updated in) the sender's contacts. */
  contactSaved?: boolean
  noteUrl: string
  linkCopied: boolean
  onCopyLink: () => void
  onSendAnother: () => void
  onGoHome: () => void
}) {
  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setInterval> | undefined
    import('canvas-confetti').then(({ default: confetti }) => {
      if (cancelled) return
      const fire = () => confetti({ particleCount: 150, spread: 90, origin: { y: 0.5 }, zIndex: 60 })
      fire()
      timer = setInterval(fire, 5000)
    })
    return () => {
      cancelled = true
      if (timer) clearInterval(timer)
    }
  }, [])

  return (
    <Dialog open={true} onOpenChange={() => {}}>
      <DialogContent className="bg-white p-8 text-center">
        <HuggingHeartIllustration />

        <h2 className="mt-5 text-title font-semibold text-foreground">
          {heading}
        </h2>
        <p className="mt-2 text-body text-muted-foreground">
          {recipientName} will receive your nod shortly. We wish you a wonderful day.
        </p>

        {(channels.length > 0 || contactSaved) && (
          <ul className="mt-4 space-y-1.5 text-left text-body text-foreground">
            {channels.map((channel) => (
              <li key={channel} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-brand" />
                {channel}
              </li>
            ))}
            {contactSaved && (
              <li className="flex items-start gap-2">
                <UserCheck className="mt-0.5 size-4 shrink-0 text-brand" />
                {recipientName} saved to your contacts
              </li>
            )}
          </ul>
        )}

        <div className="mt-6 flex items-center gap-2 rounded-full border border-border bg-muted/40 px-4 py-2.5">
          <span className="flex-1 truncate text-left text-body text-muted-foreground">
            {noteUrl}
          </span>
          <button
            type="button"
            onClick={onCopyLink}
            className="flex shrink-0 items-center gap-1.5 text-body font-medium text-foreground transition-colors hover:text-brand-strong"
          >
            {linkCopied ? (
              <><Check className="size-3.5" /> Copied!</>
            ) : (
              <><Copy className="size-3.5" /> Copy link</>
            )}
          </button>
        </div>

        <Button
          variant="brand"
          className="mt-5 w-full rounded-full"
          onClick={onSendAnother}
        >
          Send another nod
        </Button>
        <Button
          variant="outline"
          className="mt-2 w-full rounded-full"
          onClick={onGoHome}
        >
          Continue to home
        </Button>
      </DialogContent>
    </Dialog>
  )
}
