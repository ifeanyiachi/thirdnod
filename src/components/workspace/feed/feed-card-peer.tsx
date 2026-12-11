import { useNavigate } from '@tanstack/react-router'
import { Coins } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { FeedPost } from './feed-card'

export function FeedCardPeer({ post, workspaceSlug }: { post: FeedPost; workspaceSlug?: string }) {
  return (
    <>
      {/* Message body */}
      <div className="text-body leading-relaxed text-foreground/90">
        {post.messagePreview.length < post.messageBody.replace(/<[^>]*>/g, '').length ? (
          <>
            <HighlightHashtags text={post.messagePreview} slug={workspaceSlug} />
            <span className="text-brand-strong cursor-pointer text-caption font-medium">
              {' '}Read more
            </span>
          </>
        ) : (
          <HighlightHashtags text={post.messagePreview} slug={workspaceSlug} />
        )}
      </div>

      {/* Media */}
      {post.mediaUrl && (
        <div className="mt-3 overflow-hidden rounded-lg">
          <img
            src={post.mediaUrl}
            alt=""
            className="max-h-96 w-full object-contain"
            loading="lazy"
            style={
              post.mediaWidth && post.mediaHeight
                ? { aspectRatio: `${post.mediaWidth} / ${post.mediaHeight}` }
                : undefined
            }
          />
        </div>
      )}

      {/* Value tags */}
      {post.values.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {post.values.map((v) => (
            <Badge key={v.id} variant="brand" shape="pill">
              {v.emoji && <span>{v.emoji}</span>}
              {v.name}
            </Badge>
          ))}
        </div>
      )}

      {/* Points badge */}
      {post.pointsAwarded != null && post.pointsAwarded > 0 && (
        <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-0.5 text-caption font-medium text-warning-strong">
          <Coins className="size-3" />
          {post.pointsAwarded} pts
        </div>
      )}
    </>
  )
}

function HighlightHashtags({ text, slug }: { text: string; slug?: string }) {
  const navigate = useNavigate()
  const parts = text.split(/(#\w+)/g)
  return (
    <span>
      {parts.map((part, i) =>
        part.startsWith('#') ? (
          <button
            key={i}
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              if (slug) {
                navigate({
                  to: '/workspace/$slug/feed',
                  params: { slug },
                  search: { hashtag: part.slice(1).toLowerCase() },
                })
              }
            }}
            className="font-medium text-brand-strong hover:underline"
          >
            {part}
          </button>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </span>
  )
}
