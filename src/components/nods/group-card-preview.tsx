import { useEffect, useState } from 'react'
import { getDesignDefaults, type ResolvedDefaults } from '@/lib/assets.functions'
import { getGroupNodPreview } from '@/lib/group-publish.functions'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { GroupEnvelope } from './group-envelope'
import type { EnvelopeData } from './group-envelope-parts'

/** Organizer-only: the envelope as the recipient would open it today. Nothing done in it is saved. */
export function GroupCardPreview({
  groupId,
  open,
  onOpenChange,
}: {
  groupId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [loaded, setLoaded] = useState<{ data: EnvelopeData; defaults: ResolvedDefaults } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoaded(null)
    setError(null)
    Promise.all([getGroupNodPreview({ data: groupId }), getDesignDefaults()])
      .then(([data, defaults]) => {
        if (cancelled) return
        if (data) setLoaded({ data, defaults })
        else setError('This preview is no longer available.')
      })
      .catch(() => {
        if (!cancelled) setError('The preview didn’t load. Close it and try again.')
      })
    return () => {
      cancelled = true
    }
  }, [groupId, open])

  const name = loaded?.data.recipientName?.trim()
  const empty = loaded?.data.cards.length === 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="mx-0 flex h-dvh max-w-none flex-col rounded-none bg-background p-0">
        <div className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border px-5 lg:px-8">
          <div className="min-w-0">
            <DialogTitle className="truncate">{name ? `What ${name} will open` : 'Preview'}</DialogTitle>
            <DialogDescription className="truncate text-body-sm">Approved cards only. Nothing is saved.</DialogDescription>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-border bg-white px-5 text-body font-semibold text-foreground"
          >
            Close<span className="max-sm:sr-only"> preview</span>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {loaded && !empty ? (
            <GroupEnvelope data={loaded.data} defaults={loaded.defaults} recipientKey={undefined} preview />
          ) : (
            <p role="status" className="m-0 flex h-full items-center justify-center px-8 text-center text-body-lg text-ink-soft">
              {error ??
                (empty
                  ? 'No approved cards yet. Sign it yourself or invite someone, and you’ll see it here.'
                  : 'Loading the latest cards…')}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
