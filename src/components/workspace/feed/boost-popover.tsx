import { useState } from 'react'
import { Rocket, Loader2 } from 'lucide-react'
import { boostFeedPost, removeFeedBoost } from '@/lib/workspace-feed.functions'
import { cn } from '@/lib/utils'

export function BoostPopover({
  slug,
  postId,
  userHasBoosted,
  onBoosted,
  onUnboosted,
  onClose,
}: {
  slug: string
  postId: string
  userHasBoosted: boolean
  onBoosted: (points: number) => void
  onUnboosted: () => void
  onClose: () => void
}) {
  const [points, setPoints] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleBoost = async () => {
    if (loading) return
    setLoading(true)
    setError(null)
    try {
      await boostFeedPost({ data: { slug, postId, points } })
      onBoosted(points)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to boost')
    } finally {
      setLoading(false)
    }
  }

  const handleUnboost = async () => {
    if (loading) return
    setLoading(true)
    setError(null)
    try {
      await removeFeedBoost({ data: { slug, postId } })
      onUnboosted()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove boost')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-10" onClick={onClose} />
      <div className="absolute bottom-full right-0 z-20 mb-1.5 w-52 rounded-lg border border-border bg-white p-3 shadow-lg">
        {userHasBoosted ? (
          <div className="space-y-2">
            <p className="text-caption text-muted-foreground">
              You've boosted this post.
            </p>
            <button
              type="button"
              onClick={handleUnboost}
              disabled={loading}
              className="flex w-full items-center justify-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-caption font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                'Remove Boost'
              )}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Rocket className="size-4 text-brand" />
              <span className="text-caption font-medium text-foreground">
                Boost this post
              </span>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-caption text-muted-foreground">Points:</label>
              <input
                type="number"
                min={1}
                max={100}
                value={points}
                onChange={(e) =>
                  setPoints(Math.min(Math.max(1, Number(e.target.value) || 1), 100))
                }
                className="w-14 rounded-md border border-border px-2 py-1 text-center text-caption tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-border"
              />
            </div>
            {error && (
              <p className="text-micro text-destructive">{error}</p>
            )}
            <button
              type="button"
              onClick={handleBoost}
              disabled={loading}
              className={cn(
                'flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-caption font-medium text-white transition-colors',
                loading ? 'bg-brand/60' : 'bg-brand hover:bg-brand/90',
              )}
            >
              {loading ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <>
                  <Rocket className="size-3" />
                  Boost ({points} pt{points !== 1 ? 's' : ''})
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </>
  )
}
