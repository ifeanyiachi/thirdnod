import { useState, useEffect, useRef, useCallback } from 'react'
import { Search, Loader2, X } from 'lucide-react'
import { searchGifs, getTrendingGifs } from '@/lib/gif.functions'

type GifResult = {
  id: string
  url: string
  preview: string
  width: number
  height: number
}

export function GifPicker({
  onSelect,
  onClose,
}: {
  onSelect: (url: string) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<GifResult[]>([])
  const [loading, setLoading] = useState(false)
  const [nextPos, setNextPos] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null)

  const fetchGifs = useCallback(
    async (q: string, pos?: string) => {
      const isLoadMore = !!pos
      if (isLoadMore) setLoadingMore(true)
      else setLoading(true)

      try {
        const data = q.trim()
          ? await searchGifs({ data: { query: q.trim(), limit: 20, pos } })
          : await getTrendingGifs({ data: { limit: 20 } })

        if (isLoadMore) {
          setResults((prev) => [...prev, ...data.results])
        } else {
          setResults(data.results)
        }
        setNextPos(data.next)
      } catch {
        if (!isLoadMore) setResults([])
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [],
  )

  useEffect(() => {
    fetchGifs('')
  }, [fetchGifs])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      fetchGifs(query)
    }, 300)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query, fetchGifs])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  return (
    <div className="w-[400px] max-w-full overflow-hidden rounded-lg border border-border bg-white shadow-lg">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search GIFs..."
          className="flex-1 bg-transparent text-body text-foreground outline-none placeholder:text-muted-foreground/50"
        />
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="h-[300px] overflow-y-auto p-2">
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : results.length === 0 ? (
          <div className="flex h-full items-center justify-center text-body text-muted-foreground">
            {query ? 'No GIFs found' : 'No trending GIFs available'}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-1.5">
              {results.map((gif) => (
                <button
                  key={gif.id}
                  type="button"
                  onClick={() => onSelect(gif.url)}
                  className="group relative overflow-hidden rounded-md border border-transparent transition-all hover:border-brand/40 hover:shadow-sm"
                >
                  <img
                    src={gif.preview}
                    alt=""
                    loading="lazy"
                    className="aspect-square w-full object-cover"
                  />
                </button>
              ))}
            </div>
            {nextPos && query.trim() && (
              <div className="mt-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => fetchGifs(query, nextPos)}
                  disabled={loadingMore}
                  className="rounded-md border border-border px-3 py-1.5 text-caption text-muted-foreground transition-colors hover:bg-muted disabled:opacity-50"
                >
                  {loadingMore ? (
                    <Loader2 className="inline size-3 animate-spin" />
                  ) : (
                    'Load more'
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <div className="border-t border-border px-3 py-1.5 text-center">
        <span className="text-micro text-muted-foreground">Powered by Tenor</span>
      </div>
    </div>
  )
}
