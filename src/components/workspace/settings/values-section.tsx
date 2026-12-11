import { useState, useEffect } from 'react'
import { Archive, Plus } from 'lucide-react'
import {
  listValues,
  createValue,
  archiveValue,
} from '@/lib/workspace-values.functions'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { inputClass } from './types'

type ValueItem = {
  id: string
  name: string
  description: string | null
  emoji: string | null
  color: string | null
  displayOrder: number | null
  isActive: boolean | null
}

export function ValuesSection({ slug }: { slug: string }) {
  const [values, setValues] = useState<ValueItem[]>([])
  const [loaded, setLoaded] = useState(false)
  const [newName, setNewName] = useState('')
  const [newEmoji, setNewEmoji] = useState('')
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    listValues({ data: { slug, activeOnly: false } })
      .then((v) => {
        setValues(v)
        setLoaded(true)
      })
      .catch(() => setLoaded(true))
  }, [slug])

  async function handleAdd() {
    if (!newName.trim()) return
    setAdding(true)
    try {
      const value = await createValue({
        data: {
          slug,
          name: newName.trim(),
          emoji: newEmoji.trim() || undefined,
        },
      })
      setValues((prev) => [...prev, value])
      setNewName('')
      setNewEmoji('')
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to add value')
    } finally {
      setAdding(false)
    }
  }

  async function handleArchive(valueId: string) {
    try {
      await archiveValue({ data: { slug, valueId } })
      setValues((prev) =>
        prev.map((v) => (v.id === valueId ? { ...v, isActive: false } : v)),
      )
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to archive')
    }
  }

  const activeValues = values.filter((v) => v.isActive !== false)
  const archivedValues = values.filter((v) => v.isActive === false)

  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <h2 className="text-body font-semibold text-foreground">
        Company Values
      </h2>
      <p className="mt-1 text-caption text-muted-foreground">
        Define values that members can tag when recognizing teammates.
      </p>

      {!loaded ? (
        <p className="mt-4 text-caption text-muted-foreground">Loading...</p>
      ) : (
        <>
          {activeValues.length > 0 && (
            <div className="mt-4 space-y-2">
              {activeValues.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    {v.emoji && (
                      <span className="text-body-lg">{v.emoji}</span>
                    )}
                    <span className="text-body font-medium text-foreground">
                      {v.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleArchive(v.id)}
                    className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    title="Archive"
                  >
                    <Archive className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeValues.length === 0 && (
            <p className="mt-4 text-caption text-muted-foreground">
              No values defined yet. Add your first company value below.
            </p>
          )}

          <div className="mt-4 flex items-center gap-2">
            <input
              type="text"
              value={newEmoji}
              onChange={(e) => setNewEmoji(e.target.value)}
              placeholder="\u{1F31F}"
              className={cn(inputClass, 'w-14 text-center')}
              maxLength={10}
            />
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAdd()
                }
              }}
              placeholder="e.g. Teamwork"
              className={cn(inputClass, 'flex-1')}
              maxLength={60}
            />
            <Button
              size="sm"
              variant="outline"
              onClick={handleAdd}
              disabled={!newName.trim() || adding}
              className="gap-1"
            >
              <Plus className="size-3.5" />
              Add
            </Button>
          </div>

          {archivedValues.length > 0 && (
            <details className="mt-4">
              <summary className="cursor-pointer text-caption text-muted-foreground hover:text-foreground">
                {archivedValues.length} archived value{archivedValues.length > 1 ? 's' : ''}
              </summary>
              <div className="mt-2 space-y-1">
                {archivedValues.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-caption text-muted-foreground"
                  >
                    {v.emoji && <span>{v.emoji}</span>}
                    <span className="line-through">{v.name}</span>
                  </div>
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </div>
  )
}
