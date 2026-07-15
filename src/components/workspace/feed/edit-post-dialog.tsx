import { useState } from 'react'
import { Pencil, Loader2, X } from 'lucide-react'
import { updateFeedPost } from '@/lib/workspace-feed.functions'

export function EditPostDialog({
  slug,
  postId,
  initialBody,
  onClose,
  onUpdated,
}: {
  slug: string
  postId: string
  initialBody: string
  onClose: () => void
  onUpdated: (newBody: string) => void
}) {
  const [body, setBody] = useState(initialBody)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSave = async () => {
    const trimmed = body.trim()
    if (!trimmed || loading) return
    setLoading(true)
    setError(null)
    try {
      await updateFeedPost({
        data: { slug, postId, messageBody: trimmed },
      })
      onUpdated(trimmed)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update')
    } finally {
      setLoading(false)
    }
  }

  const hasChanges = body.trim() !== initialBody

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="mx-4 w-full max-w-lg rounded-xl border border-border bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Pencil className="size-4 text-muted-foreground" />
            <h3 className="text-sm font-semibold text-foreground">Edit Post</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted/60"
          >
            <X className="size-4" />
          </button>
        </div>

        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={5}
          maxLength={5000}
          className="mb-3 w-full resize-none rounded-md border border-border px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-border"
        />

        <p className="mb-3 text-[10px] text-muted-foreground">
          Editing is available for 15 minutes after posting.
        </p>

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
            onClick={handleSave}
            disabled={!hasChanges || !body.trim() || loading}
            className="rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-brand/90 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              'Save Changes'
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
