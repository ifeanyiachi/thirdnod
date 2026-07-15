import { useEffect } from 'react'
import { Trophy, Coins } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'

export function ChallengeCelebration({
  challengeName,
  pointsAwarded,
  onClose,
}: {
  challengeName: string
  pointsAwarded: number
  onClose: () => void
}) {
  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    import('canvas-confetti').then(({ default: confetti }) => {
      if (cancelled) return
      confetti({ particleCount: 150, spread: 90, origin: { y: 0.5 }, zIndex: 60 })
      timer = setTimeout(() => {
        if (!cancelled) {
          confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 }, zIndex: 60 })
        }
      }, 1500)
    })
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [])

  return (
    <Dialog open={true} onOpenChange={() => onClose()}>
      <DialogContent className="bg-white p-8 text-center">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-emerald-100">
          <Trophy className="size-8 text-emerald-600" />
        </div>

        <h2 className="mt-5 text-xl font-semibold tracking-tight text-foreground">
          Challenge Complete! 🎉
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          You completed &ldquo;{challengeName}&rdquo;
        </p>

        {pointsAwarded > 0 && (
          <div className="mx-auto mt-4 inline-flex items-center gap-2 rounded-full bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-700">
            <Coins className="size-4" />
            +{pointsAwarded} points earned
          </div>
        )}

        <Button
          variant="brand"
          className="mt-6 w-full rounded-full"
          onClick={onClose}
        >
          Continue
        </Button>
      </DialogContent>
    </Dialog>
  )
}
