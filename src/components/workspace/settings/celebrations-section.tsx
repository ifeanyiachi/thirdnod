import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Cake } from 'lucide-react'
import { updateWorkspace } from '@/lib/workspace.functions'
import { Switch } from '@/components/ui/switch'
import type { WorkspaceCtx } from './types'

export function CelebrationsSection({ workspace }: { workspace: WorkspaceCtx }) {
  const router = useRouter()
  const [savingBday, setSavingBday] = useState(false)
  const [savingAnniv, setSavingAnniv] = useState(false)
  const [savingMode, setSavingMode] = useState(false)

  const bdayEnabled = workspace.autoCelebrateBirthdays === true
  const annivEnabled = workspace.autoCelebrateAnniversaries === true
  const mode = workspace.celebrationMode ?? 'notify'

  async function toggleBirthdays() {
    setSavingBday(true)
    try {
      await updateWorkspace({
        data: { slug: workspace.slug, autoCelebrateBirthdays: !bdayEnabled },
      })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update')
    } finally {
      setSavingBday(false)
    }
  }

  async function toggleAnniversaries() {
    setSavingAnniv(true)
    try {
      await updateWorkspace({
        data: { slug: workspace.slug, autoCelebrateAnniversaries: !annivEnabled },
      })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update')
    } finally {
      setSavingAnniv(false)
    }
  }

  async function handleModeChange(newMode: string) {
    setSavingMode(true)
    try {
      await updateWorkspace({
        data: { slug: workspace.slug, celebrationMode: newMode as 'notify' | 'auto_post' },
      })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update')
    } finally {
      setSavingMode(false)
    }
  }

  return (
    <div className="mt-10 rounded-xl border border-border bg-card p-6">
      <h2 className="flex items-center gap-2 text-body font-semibold text-foreground">
        <Cake className="size-4" />
        Celebrations
      </h2>
      <p className="mt-1 text-caption text-muted-foreground">
        Automatically celebrate member birthdays and work anniversaries.
      </p>

      <div className="mt-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-body font-medium text-foreground">Birthdays</p>
            <p className="text-caption text-muted-foreground">
              Celebrate members on their birthday
            </p>
          </div>
          <Switch
            checked={bdayEnabled}
            onCheckedChange={() => toggleBirthdays()}
            disabled={savingBday}
          />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-body font-medium text-foreground">Work Anniversaries</p>
            <p className="text-caption text-muted-foreground">
              Celebrate each year of service
            </p>
          </div>
          <Switch
            checked={annivEnabled}
            onCheckedChange={() => toggleAnniversaries()}
            disabled={savingAnniv}
          />
        </div>

        {(bdayEnabled || annivEnabled) && (
          <div>
            <label className="mb-1.5 block text-caption font-medium text-foreground">
              Celebration Mode
            </label>
            <select aria-label="Celebration mode"
              value={mode}
              onChange={(e) => handleModeChange(e.target.value)}
              disabled={savingMode}
              className="w-full rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground focus:outline-none focus:ring-1 focus:ring-border"
            >
              <option value="notify">Notify admins (manual post)</option>
              <option value="auto_post">Auto-post to wall</option>
            </select>
            <p className="mt-1 text-micro text-muted-foreground">
              {mode === 'auto_post'
                ? 'A recognition nod will be automatically posted on the day.'
                : 'Admins will be notified of upcoming milestones to recognize manually.'}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
