import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { X } from 'lucide-react'
import { updateAllowedDomains } from '@/lib/workspace-invites.functions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { inputClass, type WorkspaceCtx } from './types'

export function EmailDomainSection({ workspace }: { workspace: WorkspaceCtx }) {
  const router = useRouter()
  const [domains, setDomains] = useState<string[]>(
    workspace.allowedEmailDomains ?? [],
  )
  const [input, setInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const hasChanges =
    JSON.stringify(domains) !==
    JSON.stringify(workspace.allowedEmailDomains ?? [])

  function addDomain() {
    const d = input.trim().replace(/^@/, '').toLowerCase()
    if (!d || domains.includes(d)) return
    setDomains([...domains, d])
    setInput('')
  }

  function removeDomain(d: string) {
    setDomains(domains.filter((x) => x !== d))
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault()
      addDomain()
    }
  }

  async function handleSave() {
    setSaving(true)
    try {
      await updateAllowedDomains({
        data: { slug: workspace.slug, domains },
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <h2 className="text-body font-semibold text-foreground">
        Email Domain Whitelist
      </h2>
      <p className="mt-1 text-caption text-muted-foreground">
        When set, only users with matching email domains can join via the join
        link. Leave empty to allow anyone.
      </p>

      <div className="mt-4">
        {domains.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2">
            {domains.map((d) => (
              <Badge
                key={d}
                variant="secondary"
                shape="pill"
                className="gap-1"
              >
                @{d}
                <button
                  type="button"
                  onClick={() => removeDomain(d)}
                  className="ml-0.5 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="example.com"
            className={cn(inputClass, 'w-56')}
          />
          <Button size="sm" variant="outline" type="button" onClick={addDomain}>
            Add
          </Button>
        </div>
      </div>

      {hasChanges && (
        <div className="mt-4 flex items-center gap-3">
          <Button size="sm" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save Domains'}
          </Button>
          {saved && (
            <span className="text-caption text-success-strong">Saved!</span>
          )}
        </div>
      )}
    </div>
  )
}
