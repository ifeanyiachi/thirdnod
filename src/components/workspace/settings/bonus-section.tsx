import { useState, useEffect } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Zap, Plus, Trash2 } from 'lucide-react'
import {
  getBonusSettings,
  updateBonusSettings,
  getManagerSpendReport,
  allocateManagerBudgets,
  getBonusTemplates,
  saveBonusTemplates,
} from '@/lib/workspace-bonus.functions'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const selectClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground focus:outline-none focus:ring-1 focus:ring-border'

type Settings = {
  enabled: boolean
  defaultManagerBudget: number
  budgetPeriod: 'monthly' | 'quarterly' | 'annual'
  maxPerBonus: number
  minPerBonus: number
  requireReason: boolean
  autoApproveThreshold: number | null
  showAmountInFeed: boolean
  rolloverEnabled: boolean
  rolloverPercentage: number
}

type TemplateRow = {
  id?: string
  label: string
  reason: string
  suggestedPoints: number | null
}

type ManagerBudgetRow = {
  memberId: string
  name: string
  allocated: number
  used: number
  remaining: number
}

export function BonusSection({ slug }: { slug: string }) {
  const router = useRouter()

  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const [enabled, setEnabled] = useState(false)
  const [defaultManagerBudget, setDefaultManagerBudget] = useState(500)
  const [budgetPeriod, setBudgetPeriod] = useState<'monthly' | 'quarterly' | 'annual'>('monthly')
  const [maxPerBonus, setMaxPerBonus] = useState(200)
  const [minPerBonus, setMinPerBonus] = useState(10)
  const [requireReason, setRequireReason] = useState(true)
  const [autoApproveThreshold, setAutoApproveThreshold] = useState<number | null>(null)
  const [showAmountInFeed, setShowAmountInFeed] = useState(true)

  const [rolloverEnabled, setRolloverEnabled] = useState(false)
  const [rolloverPercentage, setRolloverPercentage] = useState(50)

  const [managers, setManagers] = useState<ManagerBudgetRow[]>([])
  const [editingBudgets, setEditingBudgets] = useState<Record<string, number>>({})
  const [savingBudgets, setSavingBudgets] = useState(false)

  const [templates, setTemplates] = useState<TemplateRow[]>([])
  const [savingTemplates, setSavingTemplates] = useState(false)

  useEffect(() => {
    getBonusSettings({ data: { slug } })
      .then((s) => {
        setEnabled(s.enabled ?? false)
        setDefaultManagerBudget(s.defaultManagerBudget ?? 500)
        setBudgetPeriod((s.budgetPeriod as Settings['budgetPeriod']) ?? 'monthly')
        setMaxPerBonus(s.maxPerBonus ?? 200)
        setMinPerBonus(s.minPerBonus ?? 10)
        setRequireReason(s.requireReason ?? true)
        setAutoApproveThreshold(s.autoApproveThreshold)
        setShowAmountInFeed(s.showAmountInFeed ?? true)
        setRolloverEnabled(s.rolloverEnabled ?? false)
        setRolloverPercentage(s.rolloverPercentage ?? 50)
        setLoaded(true)
      })
      .catch(() => setLoaded(true))

    getBonusTemplates({ data: { slug } })
      .then((t) => setTemplates(t.map((r) => ({ id: r.id, label: r.label, reason: r.reason, suggestedPoints: r.suggestedPoints }))))
      .catch(() => {})
  }, [slug])

  useEffect(() => {
    if (!loaded || !enabled) return
    getManagerSpendReport({ data: { slug } })
      .then((r) => setManagers(r.managers))
      .catch(() => {})
  }, [slug, loaded, enabled])

  async function handleSave() {
    setSaving(true)
    try {
      await updateBonusSettings({
        data: {
          slug,
          enabled,
          defaultManagerBudget,
          budgetPeriod,
          maxPerBonus,
          minPerBonus,
          requireReason,
          autoApproveThreshold,
          showAmountInFeed,
          rolloverEnabled,
          rolloverPercentage,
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

  async function handleSaveTemplates() {
    setSavingTemplates(true)
    try {
      await saveBonusTemplates({
        data: {
          slug,
          templates: templates.map((t, i) => ({
            label: t.label,
            reason: t.reason,
            suggestedPoints: t.suggestedPoints,
            sortOrder: i,
          })),
        },
      })
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save templates')
    } finally {
      setSavingTemplates(false)
    }
  }

  async function handleSaveBudgets() {
    const allocations = Object.entries(editingBudgets).map(([memberId, budget]) => ({
      memberId,
      budget,
    }))
    if (allocations.length === 0) return

    setSavingBudgets(true)
    try {
      await allocateManagerBudgets({ data: { slug, allocations } })
      setEditingBudgets({})
      const r = await getManagerSpendReport({ data: { slug } })
      setManagers(r.managers)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update budgets')
    } finally {
      setSavingBudgets(false)
    }
  }

  if (!loaded) {
    return (
      <div className="rounded-xl border border-border bg-card p-6">
        <h2 className="flex items-center gap-2 text-body font-semibold text-foreground">
          <Zap className="size-4" />
          Bonuses
        </h2>
        <p className="mt-2 text-caption text-muted-foreground">Loading…</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Settings card */}
      <div className="rounded-xl border border-border bg-card p-6">
        <h2 className="flex items-center gap-2 text-body font-semibold text-foreground">
          <Zap className="size-4" />
          Bonuses
        </h2>
        <p className="mt-1 text-caption text-muted-foreground">
          Allow managers to give instant point bonuses from their allocated budget.
        </p>

        <div className="mt-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-body font-medium text-foreground">Enable Bonuses</p>
              <p className="text-caption text-muted-foreground">
                Managers can give point bonuses to team members
              </p>
            </div>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </div>

          {enabled && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-caption font-medium text-muted-foreground">
                    Default Manager Budget
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={defaultManagerBudget}
                    onChange={(e) => setDefaultManagerBudget(Number(e.target.value))}
                  />
                  <p className="mt-0.5 text-micro text-muted-foreground">
                    Points per manager per period
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-caption font-medium text-muted-foreground">
                    Budget Period
                  </label>
                  <select aria-label="Budget period"
                    value={budgetPeriod}
                    onChange={(e) => setBudgetPeriod(e.target.value as Settings['budgetPeriod'])}
                    className={selectClass}
                  >
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="annual">Annual</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-caption font-medium text-muted-foreground">
                    Min Per Bonus
                  </label>
                  <Input
                    type="number"
                    min={1}
                    value={minPerBonus}
                    onChange={(e) => setMinPerBonus(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-caption font-medium text-muted-foreground">
                    Max Per Bonus
                  </label>
                  <Input
                    type="number"
                    min={1}
                    value={maxPerBonus}
                    onChange={(e) => setMaxPerBonus(Number(e.target.value))}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-caption font-medium text-muted-foreground">
                  Auto-Approve Threshold
                </label>
                <div className="flex items-center gap-3">
                  <Input
                    type="number"
                    min={1}
                    value={autoApproveThreshold ?? ''}
                    onChange={(e) => {
                      const v = e.target.value
                      setAutoApproveThreshold(v === '' ? null : Number(v))
                    }}
                    placeholder="All auto-approved"
                    className="max-w-[200px]"
                  />
                  <p className="text-micro text-muted-foreground">
                    Bonuses above this amount require admin approval. Leave empty to auto-approve all.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-body font-medium text-foreground">Require Reason</p>
                  <p className="text-caption text-muted-foreground">
                    Manager must explain why the bonus was given
                  </p>
                </div>
                <Switch checked={requireReason} onCheckedChange={setRequireReason} />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-body font-medium text-foreground">Show Amount in Feed</p>
                  <p className="text-caption text-muted-foreground">
                    Display the points amount on the feed card
                  </p>
                </div>
                <Switch checked={showAmountInFeed} onCheckedChange={setShowAmountInFeed} />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-body font-medium text-foreground">Budget Rollover</p>
                  <p className="text-caption text-muted-foreground">
                    Carry unused points to the next period
                  </p>
                </div>
                <Switch checked={rolloverEnabled} onCheckedChange={setRolloverEnabled} />
              </div>

              {rolloverEnabled && (
                <div>
                  <label className="mb-1 block text-caption font-medium text-muted-foreground">
                    Rollover Percentage
                  </label>
                  <div className="flex items-center gap-3">
                    <Input
                      type="number"
                      min={1}
                      max={100}
                      value={rolloverPercentage}
                      onChange={(e) => setRolloverPercentage(Number(e.target.value))}
                      className="max-w-[100px]"
                    />
                    <p className="text-micro text-muted-foreground">
                      % of unused budget carries over to the next period
                    </p>
                  </div>
                </div>
              )}
            </>
          )}

          <div className="flex justify-end pt-2">
            <Button
              variant="brand"
              size="sm"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? 'Saving…' : saved ? 'Saved ✓' : 'Save Settings'}
            </Button>
          </div>
        </div>
      </div>

      {/* Manager budgets card */}
      {enabled && managers.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-6">
          <h3 className="text-body font-semibold text-foreground">Manager Budgets</h3>
          <p className="mt-1 text-caption text-muted-foreground">
            Override individual budgets for this period. Changes take effect immediately.
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-body">
              <thead>
                <tr className="border-b border-border text-left text-caption text-muted-foreground">
                  <th className="pb-2 pr-4 font-medium">Manager</th>
                  <th className="pb-2 pr-4 font-medium">Allocated</th>
                  <th className="pb-2 pr-4 font-medium">Used</th>
                  <th className="pb-2 pr-4 font-medium">Remaining</th>
                  <th className="pb-2 font-medium">Override</th>
                </tr>
              </thead>
              <tbody>
                {managers.map((m) => (
                  <tr key={m.memberId} className="border-b border-border/50">
                    <td className="py-2.5 pr-4 font-medium text-foreground">{m.name}</td>
                    <td className="py-2.5 pr-4 text-muted-foreground">{m.allocated}</td>
                    <td className="py-2.5 pr-4 text-muted-foreground">{m.used}</td>
                    <td className="py-2.5 pr-4 text-muted-foreground">{m.remaining}</td>
                    <td className="py-2.5">
                      <Input
                        type="number"
                        min={0}
                        value={editingBudgets[m.memberId] ?? ''}
                        onChange={(e) => {
                          const v = e.target.value
                          setEditingBudgets((prev) => {
                            if (v === '') {
                              const { [m.memberId]: _, ...rest } = prev
                              return rest
                            }
                            return { ...prev, [m.memberId]: Number(v) }
                          })
                        }}
                        placeholder={String(m.allocated)}
                        className="h-7 w-20 text-caption"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {Object.keys(editingBudgets).length > 0 && (
            <div className="mt-4 flex justify-end">
              <Button
                variant="brand"
                size="sm"
                onClick={handleSaveBudgets}
                disabled={savingBudgets}
              >
                {savingBudgets ? 'Saving…' : 'Update Budgets'}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Templates card */}
      {enabled && (
        <div className="rounded-xl border border-border bg-card p-6">
          <h3 className="text-body font-semibold text-foreground">Bonus Templates</h3>
          <p className="mt-1 text-caption text-muted-foreground">
            Pre-built reasons managers can select when giving bonuses.
          </p>

          <div className="mt-4 space-y-3">
            {templates.map((t, i) => (
              <div key={i} className="flex items-start gap-2">
                <div className="grid flex-1 grid-cols-3 gap-2">
                  <Input
                    value={t.label}
                    onChange={(e) => {
                      const next = [...templates]
                      next[i] = { ...next[i], label: e.target.value }
                      setTemplates(next)
                    }}
                    placeholder="Label"
                    className="text-caption"
                  />
                  <Input
                    value={t.reason}
                    onChange={(e) => {
                      const next = [...templates]
                      next[i] = { ...next[i], reason: e.target.value }
                      setTemplates(next)
                    }}
                    placeholder="Reason text"
                    className="text-caption"
                  />
                  <Input
                    type="number"
                    value={t.suggestedPoints ?? ''}
                    onChange={(e) => {
                      const next = [...templates]
                      next[i] = {
                        ...next[i],
                        suggestedPoints: e.target.value ? Number(e.target.value) : null,
                      }
                      setTemplates(next)
                    }}
                    placeholder="Pts (optional)"
                    className="text-caption"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setTemplates(templates.filter((_, j) => j !== i))}
                  className="mt-1.5 text-muted-foreground hover:text-destructive-strong"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}

            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setTemplates([...templates, { label: '', reason: '', suggestedPoints: null }])
              }
              className="gap-1"
            >
              <Plus className="size-3.5" />
              Add Template
            </Button>
          </div>

          {templates.length > 0 && (
            <div className="mt-4 flex justify-end">
              <Button
                variant="brand"
                size="sm"
                onClick={handleSaveTemplates}
                disabled={savingTemplates}
              >
                {savingTemplates ? 'Saving…' : 'Save Templates'}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
