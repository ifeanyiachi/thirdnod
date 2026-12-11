import { useRouter } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import { Star } from 'lucide-react'
import {
  getHighlightSettings,
  updateHighlightSettings,
} from '@/lib/workspace-highlight.functions'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { inputClass } from './types'

export function HighlightSection({ slug }: { slug: string }) {
  const router = useRouter()

  const [loaded, setLoaded] = useState(false)
  const [managersCanCreate, setManagersCanCreate] = useState(true)
  const [requireApproval, setRequireApproval] = useState(false)
  const [defaultPinDurationHours, setDefaultPinDurationHours] = useState(72)
  const [maxPointsPerHighlight, setMaxPointsPerHighlight] = useState(1000)
  const [monthlyHighlightBudget, setMonthlyHighlightBudget] = useState<
    number | null
  >(null)
  const [defaultDistributionMode, setDefaultDistributionMode] = useState<
    'each' | 'split'
  >('each')

  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    getHighlightSettings({ data: { slug } })
      .then((s) => {
        setManagersCanCreate(s.managersCanCreate ?? true)
        setRequireApproval(s.requireApproval ?? false)
        setDefaultPinDurationHours(s.defaultPinDurationHours ?? 72)
        setMaxPointsPerHighlight(s.maxPointsPerHighlight ?? 1000)
        setMonthlyHighlightBudget(s.monthlyHighlightBudget)
        setDefaultDistributionMode(
          (s.defaultDistributionMode as 'each' | 'split') ?? 'each',
        )
        setLoaded(true)
      })
      .catch(() => setLoaded(true))
  }, [slug])

  async function handleSave() {
    setSaving(true)
    try {
      await updateHighlightSettings({
        data: {
          slug,
          managersCanCreate,
          requireApproval,
          defaultPinDurationHours,
          maxPointsPerHighlight,
          monthlyHighlightBudget,
          defaultDistributionMode,
        },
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

  if (!loaded) {
    return (
      <div className="rounded-xl border border-border bg-card p-6">
        <h2 className="flex items-center gap-2 text-body font-semibold text-foreground">
          <Star className="size-4" />
          Highlights
        </h2>
        <p className="mt-2 text-caption text-muted-foreground">Loading…</p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <h2 className="flex items-center gap-2 text-body font-semibold text-foreground">
        <Star className="size-4" />
        Highlights
      </h2>
      <p className="mt-1 text-caption text-muted-foreground">
        Configure highlight recognition settings for your workspace.
      </p>

      <div className="mt-5 space-y-5">
        {/* Managers can create */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-body font-medium text-foreground">
              Managers can create highlights
            </p>
            <p className="text-caption text-muted-foreground">
              Allow managers to create highlights, not just admins
            </p>
          </div>
          <Switch
            checked={managersCanCreate}
            onCheckedChange={setManagersCanCreate}
          />
        </div>

        {/* Require approval */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-body font-medium text-foreground">
              Require admin approval
            </p>
            <p className="text-caption text-muted-foreground">
              Manager-created highlights require admin approval before
              publishing
            </p>
          </div>
          <Switch
            checked={requireApproval}
            onCheckedChange={setRequireApproval}
          />
        </div>

        {/* Default pin duration */}
        <div>
          <label className="mb-1 block text-body font-medium text-foreground">
            Default pin duration
          </label>
          <select aria-label="Default pin duration"
            value={defaultPinDurationHours}
            onChange={(e) =>
              setDefaultPinDurationHours(Number(e.target.value))
            }
            className={inputClass}
          >
            <option value={0}>No pin</option>
            <option value={24}>1 day</option>
            <option value={72}>3 days</option>
            <option value={168}>1 week</option>
          </select>
        </div>

        {/* Max points per highlight */}
        <div>
          <label className="mb-1 block text-body font-medium text-foreground">
            Max points per highlight
          </label>
          <input
            type="number"
            min={0}
            max={100000}
            value={maxPointsPerHighlight}
            onChange={(e) =>
              setMaxPointsPerHighlight(Math.max(0, Number(e.target.value)))
            }
            className={inputClass}
          />
        </div>

        {/* Monthly highlight budget */}
        <div>
          <label className="mb-1 block text-body font-medium text-foreground">
            Monthly highlight budget{' '}
            <span className="font-normal text-muted-foreground">
              (leave empty for unlimited)
            </span>
          </label>
          <input
            type="number"
            min={0}
            max={1000000}
            value={monthlyHighlightBudget ?? ''}
            onChange={(e) => {
              const v = e.target.value
              setMonthlyHighlightBudget(v === '' ? null : Math.max(0, Number(v)))
            }}
            placeholder="Unlimited"
            className={inputClass}
          />
        </div>

        {/* Default distribution mode */}
        <div>
          <label className="mb-1 block text-body font-medium text-foreground">
            Default point distribution
          </label>
          <select aria-label="Default distribution mode"
            value={defaultDistributionMode}
            onChange={(e) =>
              setDefaultDistributionMode(e.target.value as 'each' | 'split')
            }
            className={inputClass}
          >
            <option value="each">Each recipient gets full amount</option>
            <option value="split">Split evenly among recipients</option>
          </select>
        </div>
      </div>

      <div className="mt-8">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? 'Saving…' : saved ? 'Saved!' : 'Save Changes'}
        </Button>
      </div>
    </div>
  )
}
