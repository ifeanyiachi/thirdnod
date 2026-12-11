import { RefreshCw } from 'lucide-react'

export function NewPostsBanner({
  count,
  onLoad,
}: {
  count: number
  onLoad: () => void
}) {
  if (count <= 0) return null

  return (
    <button
      type="button"
      onClick={onLoad}
      className="flex w-full items-center justify-center gap-2 rounded-lg border border-brand/20 bg-brand/5 px-4 py-2.5 text-body font-medium text-brand-strong transition-colors hover:bg-brand/10"
    >
      <RefreshCw className="size-3.5" />
      {count} new {count === 1 ? 'post' : 'posts'} — click to load
    </button>
  )
}
