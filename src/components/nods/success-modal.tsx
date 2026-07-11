import { useEffect } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { HuggingHeartIllustration } from './illustrations'

export function SuccessModal({
  heading,
  recipientName,
  noteUrl,
  linkCopied,
  onCopyLink,
  onSendAnother,
  onGoHome,
}: {
  heading: string
  recipientName: string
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

        <h2 className="mt-5 text-xl font-semibold tracking-tight text-foreground">
          {heading}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {recipientName} will receive your nod shortly. We wish you a wonderful day.
        </p>

        <div className="mt-6 flex items-center gap-2 rounded-full border border-border bg-muted/40 px-4 py-2.5">
          <span className="flex-1 truncate text-left text-sm text-muted-foreground">
            {noteUrl}
          </span>
          <button
            type="button"
            onClick={onCopyLink}
            className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-foreground transition-colors hover:text-brand"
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
