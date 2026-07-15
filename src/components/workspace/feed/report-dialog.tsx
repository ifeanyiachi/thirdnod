import { useState } from 'react'
import { Flag, Loader2, X } from 'lucide-react'
import { reportFeedPost } from '@/lib/workspace-feed.functions'

const REASONS = [
  { value: 'inappropriate', label: 'Inappropriate content' },
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'spam', label: 'Spam' },
  { value: 'other', label: 'Other' },
] as const

type Reason = (typeof REASONS)[number]['value']

export function ReportDialog({
  slug,
  postId,
  onClose,
}: {
  slug: string
  postId: string
  onClose: () => void
}) {
  const [reason, setReason] = useState<Reason | null>(null)
  const [details, setDetails] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = async () => {
    if (!reason || loading) return
    setLoading(true)
    setError(null)
    try {
      await reportFeedPost({
        data: {
          slug,
          postId,
          reason,
          details: details.trim() || undefined,
        },
      })
      setSubmitted(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to report')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="mx-4 w-full max-w-sm rounded-xl border border-border bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flag className="size-4 text-muted-foreground" />
            <h3 className="text-sm font-semibold text-foreground">
              Report Post
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted/60"
          >
            <X className="size-4" />
          </button>
        </div>

        {submitted ? (
          <div className="py-4 text-center">
            <p className="text-sm font-medium text-foreground">
              Report submitted
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Thank you. A workspace admin will review this post.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-md bg-brand px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-brand/90"
            >
              Close
            </button>
          </div>
        ) : (
          <>
            <p className="mb-3 text-xs text-muted-foreground">
              Why are you reporting this post?
            </p>

            <div className="mb-3 space-y-1.5">
              {REASONS.map((r) => (
                <label
                  key={r.value}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs text-foreground transition-colors hover:bg-muted/60"
                >
                  <input
                    type="radio"
                    name="reason"
                    value={r.value}
                    checked={reason === r.value}
                    onChange={() => setReason(r.value)}
                    className="accent-brand"
                  />
                  {r.label}
                </label>
              ))}
            </div>

            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Additional details (optional)"
              maxLength={500}
              rows={2}
              className="mb-3 w-full resize-none rounded-md border border-border px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-border"
            />

            {error && (
              <p className="mb-2 text-[11px] text-destructive">{error}</p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted/60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!reason || loading}
                className="rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-brand/90 disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  'Submit Report'
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
