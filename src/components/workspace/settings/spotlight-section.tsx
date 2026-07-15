import { useRouter } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import { Star } from 'lucide-react'
import {
  getSpotlightSettings,
  updateSpotlightSettings,
} from '@/lib/workspace-spotlight.functions'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { inputClass } from './types'

export function SpotlightSection({ slug }: { slug: string }) {
  const router = useRouter()

  const [loaded, setLoaded] = useState(false)
  const [managersCanCreate, setManagersCanCreate] = useState(true)
  const [requireApproval, setRequireApproval] = useState(false)
  const [defaultPinDurationHours, setDefaultPinDurationHours] = useState(72)
  const [maxPointsPerSpotlight, setMaxPointsPerSpotlight] = useState(1000)
  const [monthlySpotlightBudget, setMonthlySpotlightBudget] = useState<
    number | null
  >(null)
  const [defaultDistributionMode, setDefaultDistributionMode] = useState<
    'each' | 'split'
  >('each')

  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    getSpotlightSettings({ data: { slug } })
      .then((s) => {
        setManagersCanCreate(s.managersCanCreate ?? true)
        setRequireApproval(s.requireApproval ?? false)
        setDefaultPinDurationHours(s.defaultPinDurationHours ?? 72)
        setMaxPointsPerSpotlight(s.maxPointsPerSpotlight ?? 1000)
        setMonthlySpotlightBudget(s.monthlySpotlightBudget)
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
      await updateSpotlightSettings({
        data: {
          slug,
          managersCanCreate,
          requireApproval,
          defaultPinDurationHours,
          maxPointsPerSpotlight,
          monthlySpotlightBudget,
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
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Star className="size-4" />
          Spotlights
        </h2>
        <p className="mt-2 text-xs text-muted-foreground">Loading…</p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Star className="size-4" />
        Spotlights
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Configure spotlight recognition settings for your workspace.
      </p>

      <div className="mt-5 space-y-5">
        {/* Managers can create */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-foreground">
              Managers can create spotlights
            </p>
            <p className="text-xs text-muted-foreground">
              Allow managers to create spotlights, not just admins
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
            <p className="text-sm font-medium text-foreground">
              Require admin approval
            </p>
            <p className="text-xs text-muted-foreground">
              Manager-created spotlights require admin approval before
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
          <label className="mb-1 block text-sm font-medium text-foreground">
            Default pin duration
          </label>
          <select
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

        {/* Max points per spotlight */}
        <div>
          <label className="mb-1 block text-sm font-medium text-foreground">
            Max points per spotlight
          </label>
          <input
            type="number"
            min={0}
            max={100000}
            value={maxPointsPerSpotlight}
            onChange={(e) =>
              setMaxPointsPerSpotlight(Math.max(0, Number(e.target.value)))
            }
            className={inputClass}
          />
        </div>

        {/* Monthly spotlight budget */}
        <div>
          <label className="mb-1 block text-sm font-medium text-foreground">
            Monthly spotlight budget{' '}
            <span className="font-normal text-muted-foreground">
              (leave empty for unlimited)
            </span>
          </label>
          <input
            type="number"
            min={0}
            max={1000000}
            value={monthlySpotlightBudget ?? ''}
            onChange={(e) => {
              const v = e.target.value
              setMonthlySpotlightBudget(v === '' ? null : Math.max(0, Number(v)))
            }}
            placeholder="Unlimited"
            className={inputClass}
          />
        </div>

        {/* Default distribution mode */}
        <div>
          <label className="mb-1 block text-sm font-medium text-foreground">
            Default point distribution
          </label>
          <select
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
