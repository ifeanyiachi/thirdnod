import { useState, useEffect, useCallback, lazy, Suspense } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Cake, Trophy, Sparkles, Plus, Pencil, Trash2, Upload, ChevronDown, ChevronUp } from 'lucide-react'
import {
  getMilestoneSettings,
  updateMilestoneSettings,
  createCustomMilestoneType,
  updateCustomMilestoneType,
  deleteCustomMilestoneType,
} from '@/lib/workspace-milestones.functions'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import type { WorkspaceCtx } from './types'
import { Textarea } from '@/components/ui/textarea'

const MilestoneImportModal = lazy(() =>
  import('../milestone-import-modal').then((m) => ({
    default: m.MilestoneImportModal,
  })),
)

type MilestoneConfig = {
  id: string
  milestoneType: string | null
  customMilestoneTypeId: string | null
  enabled: boolean | null
  celebrationMode: string | null
  advanceNoticeDays: number | null
  celebrationFormat: string | null
  cardTheme: string | null
  pileOnEnabled: boolean | null
  pileOnDeadlineDays: number | null
  autoPostTemplate: string | null
  pointsToAward: number | null
  pointsTiers: Record<string, number> | null
  scope: string | null
  scheduledPublishTime: string | null
}

type CustomMilestoneType = {
  id: string
  name: string
  description: string | null
  icon: string | null
  color: string | null
  triggerType: string
  triggerDays: number | null
  isActive: boolean | null
}

type Settings = {
  autoCelebrateBirthdays: boolean | null
  autoCelebrateAnniversaries: boolean | null
  celebrationMode: string | null
  configs: MilestoneConfig[]
  customTypes: CustomMilestoneType[]
}

const selectClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground focus:outline-none focus:ring-1 focus:ring-border'

const CARD_THEME_OPTIONS = [
  { value: 'classic', label: 'Classic', swatch: 'bg-pink-400' },
  { value: 'confetti', label: 'Confetti', swatch: 'bg-gradient-to-r from-yellow-400 via-pink-400 to-purple-400' },
  { value: 'elegant', label: 'Elegant', swatch: 'bg-warning' },
  { value: 'modern', label: 'Modern', swatch: 'bg-gradient-to-r from-blue-400 to-indigo-500' },
  { value: 'minimal', label: 'Minimal', swatch: 'bg-muted-foreground' },
]

export function MilestonesSection({ workspace }: { workspace: WorkspaceCtx }) {
  const router = useRouter()
  const [settings, setSettings] = useState<Settings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showCustomForm, setShowCustomForm] = useState(false)
  const [editingCustomType, setEditingCustomType] = useState<CustomMilestoneType | null>(null)
  const [showImportModal, setShowImportModal] = useState(false)
  const [expandedConfig, setExpandedConfig] = useState<string | null>(null)

  const loadSettings = useCallback(() => {
    getMilestoneSettings({ data: { slug: workspace.slug } })
      .then(setSettings)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [workspace.slug])

  useEffect(() => { loadSettings() }, [loadSettings])

  function getConfig(milestoneType: string): MilestoneConfig | undefined {
    return settings?.configs.find((c) => c.milestoneType === milestoneType)
  }

  function getCustomConfig(customTypeId: string): MilestoneConfig | undefined {
    return settings?.configs.find((c) => c.customMilestoneTypeId === customTypeId)
  }

  async function toggleBuiltIn(type: 'birthday' | 'anniversary') {
    setSaving(true)
    try {
      const field = type === 'birthday' ? 'autoCelebrateBirthdays' : 'autoCelebrateAnniversaries'
      const current = type === 'birthday' ? settings?.autoCelebrateBirthdays : settings?.autoCelebrateAnniversaries
      await updateMilestoneSettings({
        data: { slug: workspace.slug, [field]: !current },
      })
      router.invalidate()
      loadSettings()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update')
    } finally {
      setSaving(false)
    }
  }

  async function saveConfig(config: Partial<MilestoneConfig> & { milestoneType?: string | null; customMilestoneTypeId?: string | null }) {
    setSaving(true)
    try {
      await updateMilestoneSettings({
        data: { slug: workspace.slug, configs: [config] },
      })
      loadSettings()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteCustomType(id: string) {
    if (!confirm('Deactivate this custom milestone? Pending events will be skipped.')) return
    setSaving(true)
    try {
      await deleteCustomMilestoneType({ data: { slug: workspace.slug, id } })
      loadSettings()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-card p-6">
        <div className="flex animate-pulse items-center gap-2">
          <div className="size-4 rounded bg-muted" />
          <div className="h-4 w-32 rounded bg-muted" />
        </div>
        <div className="mt-4 space-y-3">
          <div className="h-8 rounded bg-muted" />
          <div className="h-8 rounded bg-muted" />
        </div>
      </div>
    )
  }

  const bdayEnabled = settings?.autoCelebrateBirthdays === true
  const annivEnabled = settings?.autoCelebrateAnniversaries === true
  const bdayConfig = getConfig('birthday')
  const annivConfig = getConfig('work_anniversary')

  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-body font-semibold text-foreground">
            <Cake className="size-4" />
            Milestones & Celebrations
          </h2>
          <p className="mt-1 text-caption text-muted-foreground">
            Automatically celebrate birthdays, work anniversaries, and custom milestones.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowImportModal(true)}
          className="gap-1.5"
        >
          <Upload className="size-3" />
          Import dates
        </Button>
      </div>

      <div className="mt-5 space-y-4">
        {/* Birthday toggle + config */}
        <MilestoneToggleRow
          icon={Cake}
          iconColor="text-pink-500"
          label="Birthdays"
          description="Celebrate members on their birthday"
          enabled={bdayEnabled}
          onToggle={() => toggleBuiltIn('birthday')}
          saving={saving}
          config={bdayConfig}
          expanded={expandedConfig === 'birthday'}
          onToggleExpand={() => setExpandedConfig(expandedConfig === 'birthday' ? null : 'birthday')}
          onSaveConfig={(updates) => saveConfig({ ...updates, milestoneType: 'birthday' })}
        />

        {/* Anniversary toggle + config */}
        <MilestoneToggleRow
          icon={Trophy}
          iconColor="text-info-strong"
          label="Work Anniversaries"
          description="Celebrate each year of service"
          enabled={annivEnabled}
          onToggle={() => toggleBuiltIn('anniversary')}
          saving={saving}
          config={annivConfig}
          expanded={expandedConfig === 'work_anniversary'}
          onToggleExpand={() => setExpandedConfig(expandedConfig === 'work_anniversary' ? null : 'work_anniversary')}
          onSaveConfig={(updates) => saveConfig({ ...updates, milestoneType: 'work_anniversary' })}
        />

        {/* Custom milestones */}
        {settings?.customTypes && settings.customTypes.length > 0 && (
          <div className="border-t border-border pt-4">
            <p className="mb-2 text-eyebrow text-muted-foreground uppercase ">
              Custom Milestones
            </p>
            <div className="space-y-3">
              {settings.customTypes.map((ct) => {
                const cfg = getCustomConfig(ct.id)
                return (
                  <div key={ct.id} className="rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-body-lg">{ct.icon ?? '🎯'}</span>
                        <div>
                          <p className="text-body font-medium text-foreground">{ct.name}</p>
                          {ct.description && (
                            <p className="text-micro text-muted-foreground">{ct.description}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Switch
                          checked={cfg?.enabled !== false}
                          onCheckedChange={(enabled) =>
                            saveConfig({ customMilestoneTypeId: ct.id, enabled })
                          }
                          disabled={saving}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingCustomType(ct)}
                          className="size-7 p-0"
                        >
                          <Pencil className="size-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteCustomType(ct.id)}
                          className="size-7 p-0 text-destructive-strong hover:text-destructive-strong"
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </div>
                    </div>
                    <div className="mt-1.5 flex gap-3 text-micro text-muted-foreground">
                      <span>Trigger: {formatTriggerType(ct.triggerType, ct.triggerDays)}</span>
                      {cfg && <span>Mode: {formatMode(cfg.celebrationMode)}</span>}
                      {cfg?.pointsToAward ? <span>{cfg.pointsToAward} pts</span> : null}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Add custom milestone button */}
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowCustomForm(true)}
          className="gap-1.5"
        >
          <Plus className="size-3" />
          Add custom milestone
        </Button>
      </div>

      {/* Custom milestone create/edit dialog */}
      {(showCustomForm || editingCustomType) && (
        <CustomMilestoneDialog
          slug={workspace.slug}
          existing={editingCustomType}
          onClose={() => {
            setShowCustomForm(false)
            setEditingCustomType(null)
          }}
          onSaved={() => {
            setShowCustomForm(false)
            setEditingCustomType(null)
            loadSettings()
          }}
        />
      )}

      {/* Bulk import modal */}
      {showImportModal && (
        <Suspense fallback={null}>
          <MilestoneImportModal
            slug={workspace.slug}
            onClose={() => setShowImportModal(false)}
            onComplete={() => {
              setShowImportModal(false)
              router.invalidate()
            }}
          />
        </Suspense>
      )}
    </div>
  )
}

// ── Toggle row with expandable config ────────────────────────────────────

function MilestoneToggleRow({
  icon: Icon,
  iconColor,
  label,
  description,
  enabled,
  onToggle,
  saving,
  config,
  expanded,
  onToggleExpand,
  onSaveConfig,
}: {
  icon: typeof Cake
  iconColor: string
  label: string
  description: string
  enabled: boolean
  onToggle: () => void
  saving: boolean
  config: MilestoneConfig | undefined
  expanded: boolean
  onToggleExpand: () => void
  onSaveConfig: (updates: Partial<MilestoneConfig>) => void
}) {
  const [localMode, setLocalMode] = useState(config?.celebrationMode ?? 'auto_post')
  const [localAdvance, setLocalAdvance] = useState(config?.advanceNoticeDays ?? 3)
  const [localPileOn, setLocalPileOn] = useState(config?.pileOnEnabled !== false)
  const [localPileOnDays, setLocalPileOnDays] = useState(config?.pileOnDeadlineDays ?? 1)
  const [localFormat, setLocalFormat] = useState(config?.celebrationFormat ?? 'pile_on')
  const [localCardTheme, setLocalCardTheme] = useState(config?.cardTheme ?? 'classic')
  const [localPoints, setLocalPoints] = useState(config?.pointsToAward ?? 0)
  const [localTemplate, setLocalTemplate] = useState(config?.autoPostTemplate ?? '')
  const [localScope, setLocalScope] = useState(config?.scope ?? 'company')
  const [localPublishTime, setLocalPublishTime] = useState(config?.scheduledPublishTime ?? '')

  useEffect(() => {
    if (config) {
      setLocalMode(config.celebrationMode ?? 'auto_post')
      setLocalAdvance(config.advanceNoticeDays ?? 3)
      setLocalPileOn(config.pileOnEnabled !== false)
      setLocalPileOnDays(config.pileOnDeadlineDays ?? 1)
      setLocalFormat(config.celebrationFormat ?? 'pile_on')
      setLocalCardTheme(config.cardTheme ?? 'classic')
      setLocalPoints(config.pointsToAward ?? 0)
      setLocalTemplate(config.autoPostTemplate ?? '')
      setLocalScope(config.scope ?? 'company')
      setLocalPublishTime(config.scheduledPublishTime ?? '')
    }
  }, [config])

  function handleSave() {
    onSaveConfig({
      celebrationMode: localMode,
      advanceNoticeDays: localAdvance,
      celebrationFormat: localFormat,
      cardTheme: localCardTheme,
      pileOnEnabled: localPileOn,
      pileOnDeadlineDays: localPileOnDays,
      pointsToAward: localPoints,
      autoPostTemplate: localTemplate || null,
      scope: localScope,
      scheduledPublishTime: localPublishTime || null,
    })
  }

  return (
    <div className="rounded-lg border border-border p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon className={`size-4 ${iconColor}`} />
          <div>
            <p className="text-body font-medium text-foreground">{label}</p>
            <p className="text-caption text-muted-foreground">{description}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Switch checked={enabled} onCheckedChange={() => onToggle()} disabled={saving} />
          {enabled && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="rounded p-1 text-muted-foreground hover:bg-muted"
            >
              {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            </button>
          )}
        </div>
      </div>

      {enabled && expanded && (
        <div className="mt-3 space-y-3 border-t border-border pt-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-caption font-medium text-muted-foreground">
                Celebration Mode
              </label>
              <select aria-label="Milestone mode"
                value={localMode}
                onChange={(e) => setLocalMode(e.target.value)}
                className={selectClass}
              >
                <option value="auto_post">Auto-post to feed</option>
                <option value="notify_manager">Notify manager</option>
                <option value="notify_team">Notify team</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-caption font-medium text-muted-foreground">
                Advance Notice (days)
              </label>
              <Input
                type="number"
                min={0}
                max={30}
                value={localAdvance}
                onChange={(e) => setLocalAdvance(Number(e.target.value))}
              />
            </div>
          </div>

          {localMode === 'auto_post' && (
            <div>
              <label className="mb-1 block text-caption font-medium text-muted-foreground">
                Publish Time (UTC)
              </label>
              <select aria-label="Publish time"
                value={localPublishTime}
                onChange={(e) => setLocalPublishTime(e.target.value)}
                className={selectClass}
              >
                <option value="">Immediately (when cron runs)</option>
                <option value="06:00">6:00 AM</option>
                <option value="07:00">7:00 AM</option>
                <option value="08:00">8:00 AM</option>
                <option value="09:00">9:00 AM</option>
                <option value="10:00">10:00 AM</option>
                <option value="11:00">11:00 AM</option>
                <option value="12:00">12:00 PM</option>
                <option value="13:00">1:00 PM</option>
                <option value="14:00">2:00 PM</option>
                <option value="15:00">3:00 PM</option>
                <option value="16:00">4:00 PM</option>
                <option value="17:00">5:00 PM</option>
                <option value="18:00">6:00 PM</option>
              </select>
              <p className="mt-0.5 text-micro text-muted-foreground">
                Schedule when the milestone post appears on the feed
              </p>
            </div>
          )}

          <div>
            <label className="mb-1 block text-caption font-medium text-muted-foreground">
              Visibility
            </label>
            <select aria-label="Scope"
              value={localScope}
              onChange={(e) => setLocalScope(e.target.value)}
              className={selectClass}
            >
              <option value="company">Company-wide — All workspace members</option>
              <option value="department">Department — Same department only</option>
              <option value="team">Team — Same team(s) only</option>
            </select>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-caption font-medium text-foreground">Team messages</p>
              <p className="text-micro text-muted-foreground">
                Let teammates add messages before the celebration
              </p>
            </div>
            <Switch
              checked={localPileOn}
              onCheckedChange={setLocalPileOn}
            />
          </div>

          {localPileOn && (
            <>
              <div>
                <label className="mb-1.5 block text-caption font-medium text-muted-foreground">
                  Celebration format
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLocalFormat('pile_on')}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      localFormat === 'pile_on'
                        ? 'border-brand bg-brand/5 ring-1 ring-brand/20'
                        : 'border-border hover:border-brand/30'
                    }`}
                  >
                    <p className="text-caption font-medium text-foreground">Message board</p>
                    <p className="mt-0.5 text-micro text-muted-foreground">
                      Team adds messages to a list, card generated at the end
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocalFormat('card_signing')}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      localFormat === 'card_signing'
                        ? 'border-brand bg-brand/5 ring-1 ring-brand/20'
                        : 'border-border hover:border-brand/30'
                    }`}
                  >
                    <p className="text-caption font-medium text-foreground">Card signing</p>
                    <p className="mt-0.5 text-micro text-muted-foreground">
                      Team signs a visual card together in real time
                    </p>
                  </button>
                </div>
              </div>

              {localFormat === 'card_signing' && (
                <div>
                  <label className="mb-1.5 block text-caption font-medium text-muted-foreground">
                    Card theme
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {CARD_THEME_OPTIONS.map((theme) => (
                      <button
                        key={theme.value}
                        type="button"
                        onClick={() => setLocalCardTheme(theme.value)}
                        className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-caption transition-colors ${
                          localCardTheme === theme.value
                            ? 'border-brand bg-brand/5 font-medium text-brand-strong'
                            : 'border-border text-muted-foreground hover:border-brand/30'
                        }`}
                      >
                        <span
                          className={`size-3 rounded-full ${theme.swatch}`}
                        />
                        {theme.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-caption font-medium text-muted-foreground">
                  {localFormat === 'card_signing' ? 'Signing deadline (days)' : 'Pile-on deadline (days before event)'}
                </label>
                <Input
                  type="number"
                  min={1}
                  max={14}
                  value={localPileOnDays}
                  onChange={(e) => setLocalPileOnDays(Number(e.target.value))}
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-caption font-medium text-muted-foreground">
              Points to Award
            </label>
            <Input
              type="number"
              min={0}
              value={localPoints}
              onChange={(e) => setLocalPoints(Number(e.target.value))}
            />
          </div>

          {localMode === 'auto_post' && (
            <div>
              <label className="mb-1 block text-caption font-medium text-muted-foreground">
                Post Template (optional)
              </label>
              <Textarea
                value={localTemplate}
                onChange={(e) => setLocalTemplate(e.target.value)}
                placeholder="Happy {milestone}, {name}! 🎉"
                rows={2}
              />
              <p className="mt-0.5 text-micro text-muted-foreground">
                Use {'{name}'}, {'{milestone}'}, {'{years}'} as placeholders
              </p>
            </div>
          )}

          <div className="flex justify-end">
            <Button
              variant="brand"
              size="sm"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? 'Saving…' : 'Save Config'}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Custom milestone create/edit dialog ──────────────────────────────────

function CustomMilestoneDialog({
  slug,
  existing,
  onClose,
  onSaved,
}: {
  slug: string
  existing: CustomMilestoneType | null
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState(existing?.name ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [icon, setIcon] = useState(existing?.icon ?? '')
  const [color, setColor] = useState(existing?.color ?? '#8B5CF6')
  const [triggerType, setTriggerType] = useState(existing?.triggerType ?? 'manual')
  const [triggerDays, setTriggerDays] = useState(existing?.triggerDays ?? 90)
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    if (!name.trim()) return
    setSaving(true)
    try {
      if (existing) {
        await updateCustomMilestoneType({
          data: {
            slug,
            id: existing.id,
            name: name.trim(),
            description: description.trim() || null,
            icon: icon.trim() || null,
            color: color || null,
            triggerType: triggerType as 'days_after_employment_start' | 'annual_employment_date' | 'manual',
            triggerDays: triggerType !== 'manual' ? triggerDays : null,
          },
        })
      } else {
        await createCustomMilestoneType({
          data: {
            slug,
            name: name.trim(),
            description: description.trim() || null,
            icon: icon.trim() || null,
            color: color || null,
            triggerType: triggerType as 'days_after_employment_start' | 'annual_employment_date' | 'manual',
            triggerDays: triggerType !== 'manual' ? triggerDays : null,
          },
        })
      }
      onSaved()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4" />
            {existing ? 'Edit Custom Milestone' : 'New Custom Milestone'}
          </DialogTitle>
          <DialogDescription>
            {existing
              ? 'Update milestone type settings'
              : 'Create a new custom milestone type for your workspace'}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-caption font-medium text-muted-foreground">Name</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. First 90 Days"
              maxLength={100}
            />
          </div>

          <div>
            <label className="mb-1 block text-caption font-medium text-muted-foreground">Description</label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Celebrate new hires at 90 days"
              maxLength={500}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-caption font-medium text-muted-foreground">Icon (emoji)</label>
              <Input
                value={icon}
                onChange={(e) => setIcon(e.target.value)}
                placeholder="🎯"
                maxLength={10}
              />
            </div>
            <div>
              <label className="mb-1 block text-caption font-medium text-muted-foreground">Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="size-9 cursor-pointer rounded border border-border"
                />
                <Input
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="#8B5CF6"
                  maxLength={7}
                  className="flex-1"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-caption font-medium text-muted-foreground">Trigger Rule</label>
            <select aria-label="Trigger type"
              value={triggerType}
              onChange={(e) => setTriggerType(e.target.value)}
              className={selectClass}
            >
              <option value="manual">Manual (admin triggers)</option>
              <option value="days_after_employment_start">Days after employment start</option>
              <option value="annual_employment_date">Annual employment date</option>
            </select>
          </div>

          {triggerType !== 'manual' && (
            <div>
              <label className="mb-1 block text-caption font-medium text-muted-foreground">
                {triggerType === 'days_after_employment_start' ? 'Days after start' : 'Specific year (days)'}
              </label>
              <Input
                type="number"
                min={1}
                value={triggerDays}
                onChange={(e) => setTriggerDays(Number(e.target.value))}
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="brand"
            onClick={handleSave}
            disabled={saving || !name.trim()}
          >
            {saving ? 'Saving…' : existing ? 'Update' : 'Create'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Helpers ──────────────────────────────────────────────────────────────

function formatTriggerType(type: string, days: number | null): string {
  switch (type) {
    case 'days_after_employment_start':
      return `${days ?? '?'} days after start`
    case 'annual_employment_date':
      return 'Annual (employment date)'
    case 'manual':
      return 'Manual'
    default:
      return type
  }
}

function formatMode(mode: string | null): string {
  switch (mode) {
    case 'auto_post':
      return 'Auto-post'
    case 'notify_manager':
      return 'Notify manager'
    case 'notify_team':
      return 'Notify team'
    default:
      return mode ?? 'Auto-post'
  }
}
