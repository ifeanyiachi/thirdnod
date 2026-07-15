import { useState, useCallback } from 'react'
import { Send, Trash2, Loader2 } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { addFeedComment, deleteFeedComment, getFeedComments } from '@/lib/workspace-feed.functions'
import { cn } from '@/lib/utils'

export type FeedComment = {
  id: string
  body: string
  user: {
    id: string
    name: string
    avatarUrl: string | null
  }
  createdAt: string
}

export function CommentSection({
  slug,
  postId,
  commentCount,
  currentUserId,
  isAdmin,
  onCountChange,
  className,
}: {
  slug: string
  postId: string
  commentCount: number
  currentUserId: string
  isAdmin: boolean
  onCountChange: (delta: number) => void
  className?: string
}) {
  const [comments, setComments] = useState<FeedComment[]>([])
  const [loaded, setLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [newComment, setNewComment] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const loadComments = useCallback(async (cursor?: string) => {
    setLoading(true)
    try {
      const result = await getFeedComments({
        data: { slug, postId, cursor, limit: 20 },
      })
      if (cursor) {
        setComments((prev) => [...prev, ...result.items])
      } else {
        setComments(result.items)
      }
      setNextCursor(result.nextCursor)
      setLoaded(true)
    } finally {
      setLoading(false)
    }
  }, [slug, postId])

  if (!loaded && !loading) {
    loadComments()
  }

  const handleSubmit = async () => {
    const body = newComment.trim()
    if (!body || submitting) return
    setSubmitting(true)
    try {
      const result = await addFeedComment({
        data: { slug, postId, body },
      })
      setComments((prev) => [...prev, result])
      setNewComment('')
      onCountChange(1)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (commentId: string) => {
    try {
      await deleteFeedComment({ data: { slug, commentId } })
      setComments((prev) => prev.filter((c) => c.id !== commentId))
      onCountChange(-1)
    } catch {
      // ignore
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  return (
    <div className={cn('space-y-3', className)}>
      {/* Comment list */}
      {loading && !loaded ? (
        <div className="flex items-center justify-center py-3">
          <Loader2 className="size-4 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          {comments.length === 0 && commentCount === 0 && (
            <p className="py-2 text-center text-xs text-muted-foreground">
              No comments yet. Be the first!
            </p>
          )}

          {comments.map((comment) => (
            <div key={comment.id} className="group flex items-start gap-2.5">
              <Avatar
                src={comment.user.avatarUrl}
                name={comment.user.name}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="rounded-lg bg-muted/60 px-3 py-2">
                  <span className="text-xs font-semibold text-foreground">
                    {comment.user.name}
                  </span>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-foreground">
                    {comment.body}
                  </p>
                </div>
                <div className="mt-0.5 flex items-center gap-2 px-1">
                  <time className="text-[10px] text-muted-foreground">
                    {formatCommentTime(comment.createdAt)}
                  </time>
                  {(comment.user.id === currentUserId || isAdmin) && (
                    <button
                      type="button"
                      onClick={() => handleDelete(comment.id)}
                      className="opacity-0 transition-opacity group-hover:opacity-100"
                    >
                      <Trash2 className="size-3 text-muted-foreground hover:text-destructive" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}

          {nextCursor && (
            <button
              type="button"
              onClick={() => loadComments(nextCursor)}
              disabled={loading}
              className="text-xs font-medium text-brand transition-opacity hover:opacity-80"
            >
              {loading ? 'Loading...' : 'Load more comments'}
            </button>
          )}
        </>
      )}

      {/* Compose */}
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Write a comment..."
            maxLength={2000}
            className="flex-1 rounded-full border border-border bg-muted/40 px-3.5 py-2 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
          />
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!newComment.trim() || submitting}
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-white transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {submitting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}
          </button>
        </div>
        {newComment.length > 1500 && (
          <div className="text-right text-[10px] tabular-nums text-muted-foreground">
            {newComment.length}/2,000
          </div>
        )}
      </div>
    </div>
  )
}

function formatCommentTime(dateStr: string): string {
  const now = Date.now()
  const then = new Date(dateStr).getTime()
  const diffMs = now - then
  const diffMins = Math.floor(diffMs / 60_000)

  if (diffMins < 1) return 'just now'
  if (diffMins < 60) return `${diffMins}m ago`

  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24) return `${diffHours}h ago`

  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
}
