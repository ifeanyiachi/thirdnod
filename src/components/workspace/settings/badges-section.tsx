import { useState, useEffect, useCallback } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Shield, Award, Plus, Pencil, Trash2, Gift, ChevronDown, ChevronUp } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { type WorkspaceCtx, inputClass } from './types'
import {
  getBadgeDefinitions,
  createBadgeDefinition,
  updateBadgeDefinition,
  deleteBadgeDefinition,
  awardBadge,
  getLevelDefinitions,
  updateLevelDefinitions,
} from '@/lib/workspace-badges.functions'
import {
  getLeaderboardConfig,
  updateLeaderboardConfig,
  resetLeaderboard,
} from '@/lib/workspace-leaderboard.functions'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'

const selectClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground focus:outline-none focus:ring-1 focus:ring-ring/50'

const TRIGGER_TYPE_LABELS: Record<string, string> = {
  recognition_given_count: 'Recognitions given',
  recognition_received_count: 'Recognitions received',
  value_tag_count: 'Value tags used',
  streak_length: 'Streak length (weeks)',
  points_given_total: 'Points given (total)',
  points_earned_total: 'Points earned (total)',
  unique_recipients: 'Unique people recognized',
  reactions_received: 'Reactions received',
}

type BadgeDef = {
  id: string
  name: string
  description: string | null
  emoji: string | null
  category: string
  triggerRule: { type: string; threshold: number; valueId?: string } | null
  bonusPoints: number | null
  isActive: boolean | null
  isDefault: boolean | null
  retiredAt: Date | null
}

type MemberRow = {
  id: string
  userId: string
  userName: string | null
  userImage: string | null
  status: string | null
}

type LevelDef = {
  level: number
  name: string
  minPoints: number
  emoji: string | null
}

export function BadgesSection({ workspace }: { workspace: WorkspaceCtx }) {
  const [badges, setBadges] = useState<BadgeDef[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [editBadge, setEditBadge] = useState<BadgeDef | null>(null)
  const [awardTarget, setAwardTarget] = useState<BadgeDef | null>(null)
  const [showLevels, setShowLevels] = useState(false)
  const [showLeaderboard, setShowLeaderboard] = useState(false)

  const loadBadges = useCallback(async () => {
    try {
      const data = await getBadgeDefinitions({
        data: { slug: workspace.slug, includeRetired: true },
      })
      setBadges(data as BadgeDef[])
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [workspace.slug])

  useEffect(() => {
    loadBadges()
  }, [loadBadges])

  const handleRetire = async (badge: BadgeDef) => {
    if (!confirm(`Retire "${badge.name}"? Members keep earned badges.`)) return
    await deleteBadgeDefinition({
      data: { slug: workspace.slug, badgeDefinitionId: badge.id },
    })
    loadBadges()
  }

  const handleReactivate = async (badge: BadgeDef) => {
    await updateBadgeDefinition({
      data: {
        slug: workspace.slug,
        badgeDefinitionId: badge.id,
        isActive: true,
      },
    })
    loadBadges()
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-title-sm text-foreground">Badges & Gamification</h2>
          <p className="text-body text-muted-foreground">
            Manage achievement badges, levels, and leaderboard settings.
          </p>
        </div>
      </div>

      {/* Badge Definitions Table */}
      <div className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Shield className="size-4 text-brand" />
            <h3 className="text-body font-semibold text-foreground">Badge Definitions</h3>
            <span className="rounded-full bg-muted px-2 py-0.5 text-micro font-medium text-muted-foreground">
              {badges.filter((b) => !b.retiredAt).length}
            </span>
          </div>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="mr-1 size-3.5" />
            Create Badge
          </Button>
        </div>

        {loading ? (
          <div className="space-y-2 p-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex animate-pulse items-center gap-3">
                <div className="size-8 rounded-lg bg-muted" />
                <div className="h-4 w-32 rounded bg-muted" />
                <div className="h-4 w-20 rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : badges.length === 0 ? (
          <div className="p-8 text-center text-body text-muted-foreground">
            No badges yet. Create your first badge or run the seed script to get started.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {badges.map((badge) => (
              <div
                key={badge.id}
                className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/30"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-brand/10 text-body-lg">
                  {badge.emoji || '🏅'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-body font-medium text-foreground">{badge.name}</span>
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-micro font-medium text-muted-foreground">
                      {badge.category}
                    </span>
                    {badge.retiredAt && (
                      <span className="rounded-full bg-destructive-soft px-1.5 py-0.5 text-micro font-medium text-destructive-strong">
                        Retired
                      </span>
                    )}
                  </div>
                  {badge.triggerRule && (
                    <p className="text-caption text-muted-foreground">
                      {TRIGGER_TYPE_LABELS[badge.triggerRule.type] || badge.triggerRule.type}
                      {' ≥ '}{badge.triggerRule.threshold}
                    </p>
                  )}
                </div>
                {badge.bonusPoints != null && badge.bonusPoints > 0 && (
                  <span className="rounded-full bg-warning-soft px-2 py-0.5 text-micro font-medium text-warning-strong">
                    +{badge.bonusPoints} pts
                  </span>
                )}
                <div className="flex shrink-0 items-center gap-1">
                  {badge.category === 'manual' && !badge.retiredAt && (
                    <button
                      className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      title="Award badge"
                      onClick={() => setAwardTarget(badge)}
                    >
                      <Gift className="size-3.5" />
                    </button>
                  )}
                  <button
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    title="Edit"
                    onClick={() => setEditBadge(badge)}
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  {badge.retiredAt ? (
                    <button
                      className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-success-soft hover:text-success-strong"
                      title="Reactivate"
                      onClick={() => handleReactivate(badge)}
                    >
                      <Shield className="size-3.5" />
                    </button>
                  ) : (
                    <button
                      className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-destructive-strong"
                      title="Retire"
                      onClick={() => handleRetire(badge)}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Collapsible sections */}
      <CollapsiblePanel
        title="Level Definitions"
        icon={<Award className="size-4 text-brand" />}
        open={showLevels}
        onToggle={() => setShowLevels(!showLevels)}
      >
        <LevelsEditor slug={workspace.slug} />
      </CollapsiblePanel>

      <CollapsiblePanel
        title="Leaderboard Config"
        icon={<Shield className="size-4 text-brand" />}
        open={showLeaderboard}
        onToggle={() => setShowLeaderboard(!showLeaderboard)}
      >
        <LeaderboardConfigEditor slug={workspace.slug} />
      </CollapsiblePanel>

      {/* Dialogs */}
      {showCreate && (
        <CreateBadgeDialog
          slug={workspace.slug}
          onClose={() => setShowCreate(false)}
          onCreated={loadBadges}
        />
      )}
      {editBadge && (
        <EditBadgeDialog
          slug={workspace.slug}
          badge={editBadge}
          onClose={() => setEditBadge(null)}
          onSaved={loadBadges}
        />
      )}
      {awardTarget && (
        <AwardBadgeDialog
          slug={workspace.slug}
          badge={awardTarget}
          onClose={() => setAwardTarget(null)}
          onAwarded={loadBadges}
        />
      )}
    </div>
  )
}

// ── Collapsible Panel ──────────────────────────────────────────────────

function CollapsiblePanel({
  title,
  icon,
  open,
  onToggle,
  children,
}: {
  title: string
  icon: React.ReactNode
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <div className="rounded-xl border border-border bg-card">
      <button
        className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-muted/30"
        onClick={onToggle}
      >
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="text-body font-semibold text-foreground">{title}</h3>
        </div>
        {open ? (
          <ChevronUp className="size-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="size-4 text-muted-foreground" />
        )}
      </button>
      {open && <div className="border-t border-border px-4 py-4">{children}</div>}
    </div>
  )
}

// ── Create Badge Dialog ────────────────────────────────────────────────

function CreateBadgeDialog({
  slug,
  onClose,
  onCreated,
}: {
  slug: string
  onClose: () => void
  onCreated: () => void
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [emoji, setEmoji] = useState('')
  const [category, setCategory] = useState<'automatic' | 'manual'>('manual')
  const [triggerType, setTriggerType] = useState('recognition_given_count')
  const [threshold, setThreshold] = useState(10)
  const [bonusPoints, setBonusPoints] = useState(0)
  const [saving, setSaving] = useState(false)

  const handleCreate = async () => {
    if (!name.trim()) return
    setSaving(true)
    try {
      await createBadgeDefinition({
        data: {
          slug,
          name: name.trim(),
          description: description.trim() || undefined,
          emoji: emoji.trim() || undefined,
          category,
          triggerRule: category === 'automatic' ? { type: triggerType, threshold } : undefined,
          bonusPoints,
        },
      })
      onCreated()
      onClose()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to create badge')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>Create Badge</DialogTitle>
          <DialogDescription>
            Define a new badge for your workspace.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[80px_1fr]">
            <div>
              <label className="text-caption font-medium text-muted-foreground">Emoji</label>
              <input
                className={inputClass}
                value={emoji}
                onChange={(e) => setEmoji(e.target.value)}
                placeholder="🏅"
                maxLength={10}
              />
            </div>
            <div>
              <label className="text-caption font-medium text-muted-foreground">Name</label>
              <input
                className={inputClass}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Badge name"
                maxLength={100}
              />
            </div>
          </div>

          <div>
            <label className="text-caption font-medium text-muted-foreground">Description</label>
            <input
              className={inputClass}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What this badge is for"
              maxLength={500}
            />
          </div>

          <div>
            <label className="text-caption font-medium text-muted-foreground">Category</label>
            <select aria-label="Badge category"
              className={selectClass}
              value={category}
              onChange={(e) => setCategory(e.target.value as 'automatic' | 'manual')}
            >
              <option value="manual">Manual (admin awards)</option>
              <option value="automatic">Automatic (trigger-based)</option>
            </select>
          </div>

          {category === 'automatic' && (
            <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-3">
              <div>
                <label className="text-caption font-medium text-muted-foreground">Trigger Type</label>
                <select aria-label="Trigger type"
                  className={selectClass}
                  value={triggerType}
                  onChange={(e) => setTriggerType(e.target.value)}
                >
                  {Object.entries(TRIGGER_TYPE_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-caption font-medium text-muted-foreground">Threshold</label>
                <input
                  type="number"
                  className={inputClass}
                  value={threshold}
                  onChange={(e) => setThreshold(parseInt(e.target.value) || 1)}
                  min={1}
                />
              </div>
            </div>
          )}

          <div>
            <label className="text-caption font-medium text-muted-foreground">Bonus Points</label>
            <input
              type="number"
              className={inputClass}
              value={bonusPoints}
              onChange={(e) => setBonusPoints(parseInt(e.target.value) || 0)}
              min={0}
              placeholder="0"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="brand" onClick={handleCreate} disabled={saving || !name.trim()}>
            {saving ? 'Creating...' : 'Create Badge'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Edit Badge Dialog ──────────────────────────────────────────────────

function EditBadgeDialog({
  slug,
  badge,
  onClose,
  onSaved,
}: {
  slug: string
  badge: BadgeDef
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState(badge.name)
  const [description, setDescription] = useState(badge.description || '')
  const [emoji, setEmoji] = useState(badge.emoji || '')
  const [bonusPoints, setBonusPoints] = useState(badge.bonusPoints ?? 0)
  const [triggerType, setTriggerType] = useState(badge.triggerRule?.type || 'recognition_given_count')
  const [threshold, setThreshold] = useState(badge.triggerRule?.threshold || 10)
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    setSaving(true)
    try {
      await updateBadgeDefinition({
        data: {
          slug,
          badgeDefinitionId: badge.id,
          name: name.trim(),
          description: description.trim() || undefined,
          emoji: emoji.trim() || undefined,
          bonusPoints,
          triggerRule: badge.category === 'automatic' ? { type: triggerType, threshold } : undefined,
        },
      })
      onSaved()
      onClose()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to update badge')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>Edit Badge</DialogTitle>
          <DialogDescription>
            Update &quot;{badge.name}&quot; badge settings.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[80px_1fr]">
            <div>
              <label className="text-caption font-medium text-muted-foreground">Emoji</label>
              <input
                className={inputClass}
                value={emoji}
                onChange={(e) => setEmoji(e.target.value)}
                placeholder="🏅"
                maxLength={10}
              />
            </div>
            <div>
              <label className="text-caption font-medium text-muted-foreground">Name</label>
              <input
                className={inputClass}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
              />
            </div>
          </div>

          <div>
            <label className="text-caption font-medium text-muted-foreground">Description</label>
            <input
              className={inputClass}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
            />
          </div>

          {badge.category === 'automatic' && (
            <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-3">
              <div>
                <label className="text-caption font-medium text-muted-foreground">Trigger Type</label>
                <select
                  className={selectClass}
                  value={triggerType}
                  onChange={(e) => setTriggerType(e.target.value)}
                >
                  {Object.entries(TRIGGER_TYPE_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-caption font-medium text-muted-foreground">Threshold</label>
                <input
                  type="number"
                  className={inputClass}
                  value={threshold}
                  onChange={(e) => setThreshold(parseInt(e.target.value) || 1)}
                  min={1}
                />
              </div>
            </div>
          )}

          <div>
            <label className="text-caption font-medium text-muted-foreground">Bonus Points</label>
            <input
              type="number"
              className={inputClass}
              value={bonusPoints}
              onChange={(e) => setBonusPoints(parseInt(e.target.value) || 0)}
              min={0}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="brand" onClick={handleSave} disabled={saving || !name.trim()}>
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Award Badge Dialog ─────────────────────────────────────────────────

function AwardBadgeDialog({
  slug,
  badge,
  onClose,
  onAwarded,
}: {
  slug: string
  badge: BadgeDef
  onClose: () => void
  onAwarded: () => void
}) {
  const [members, setMembers] = useState<MemberRow[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedMemberId, setSelectedMemberId] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')

  useEffect(() => {
    getWorkspaceMembers({ data: { slug } })
      .then((data) => {
        setMembers(
          data
            .filter((m) => m.status === 'active')
            .map((m) => ({
              id: m.id,
              userId: m.userId,
              userName: m.userName,
              userImage: m.userImage,
              status: m.status,
            })),
        )
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [slug])

  const filtered = search.trim()
    ? members.filter((m) =>
        m.userName?.toLowerCase().includes(search.toLowerCase()),
      )
    : members

  const handleAward = async () => {
    if (!selectedMemberId) return
    setSaving(true)
    try {
      await awardBadge({
        data: {
          slug,
          badgeDefinitionId: badge.id,
          memberId: selectedMemberId,
          note: note.trim() || undefined,
        },
      })
      onAwarded()
      onClose()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to award badge')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>
            Award {badge.emoji || '🏅'} {badge.name}
          </DialogTitle>
          <DialogDescription>
            Select a member to award this badge to.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <label className="text-caption font-medium text-muted-foreground">Search members</label>
            <input
              className={inputClass}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Type to search..."
            />
          </div>

          <div className="max-h-48 overflow-y-auto rounded-lg border border-border">
            {loading ? (
              <div className="p-4 text-center text-caption text-muted-foreground">Loading...</div>
            ) : filtered.length === 0 ? (
              <div className="p-4 text-center text-caption text-muted-foreground">No members found</div>
            ) : (
              filtered.map((m) => (
                <button
                  key={m.id}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-body transition-colors hover:bg-muted/50 ${
                    selectedMemberId === m.id ? 'bg-brand/10' : ''
                  }`}
                  onClick={() => setSelectedMemberId(m.id)}
                >
                  <Avatar src={m.userImage} name={m.userName} size="sm" />
                  <span className="truncate">{m.userName || 'Unknown'}</span>
                </button>
              ))
            )}
          </div>

          <div>
            <label className="text-caption font-medium text-muted-foreground">Note (optional)</label>
            <input
              className={inputClass}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Why are you awarding this badge?"
              maxLength={500}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="brand" onClick={handleAward} disabled={saving || !selectedMemberId}>
            {saving ? 'Awarding...' : 'Award Badge'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Levels Editor ──────────────────────────────────────────────────────

function LevelsEditor({ slug }: { slug: string }) {
  const [levels, setLevels] = useState<LevelDef[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const router = useRouter()

  useEffect(() => {
    getLevelDefinitions({ data: { slug } })
      .then((data) =>
        setLevels(
          data.map((d) => ({
            level: d.level,
            name: d.name,
            minPoints: d.minPoints,
            emoji: d.emoji,
          })),
        ),
      )
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [slug])

  const updateLevel = (index: number, field: keyof LevelDef, value: string | number) => {
    setLevels((prev) => {
      const next = [...prev]
      next[index] = { ...next[index]!, [field]: value }
      return next
    })
  }

  const addLevel = () => {
    const last = levels[levels.length - 1]
    setLevels([
      ...levels,
      {
        level: (last?.level ?? 0) + 1,
        name: '',
        minPoints: (last?.minPoints ?? 0) + 500,
        emoji: null,
      },
    ])
  }

  const removeLevel = (index: number) => {
    if (levels.length <= 2) return
    setLevels((prev) => prev.filter((_l, i) => i !== index))
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const sorted = [...levels]
        .sort((a, b) => a.level - b.level)
        .map((l, i) => ({ ...l, level: i + 1 }))

      await updateLevelDefinitions({ data: { slug, levels: sorted } })
      setLevels(sorted)
      router.invalidate()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to save levels')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="text-caption text-muted-foreground">Loading...</div>
  }

  return (
    <div className="space-y-3">
      <p className="text-caption text-muted-foreground">
        Configure the level tiers and point thresholds for your workspace.
      </p>

      <div className="space-y-2">
        {levels.map((level, i) => (
          <div key={i} className="grid grid-cols-[40px_60px_1fr_100px_32px] items-center gap-2">
            <span className="text-center text-caption font-medium text-muted-foreground">
              Lv {level.level}
            </span>
            <input
              className={inputClass}
              value={level.emoji || ''}
              onChange={(e) => updateLevel(i, 'emoji', e.target.value)}
              placeholder="🌱"
              maxLength={10}
            />
            <input
              className={inputClass}
              value={level.name}
              onChange={(e) => updateLevel(i, 'name', e.target.value)}
              placeholder="Level name"
              maxLength={50}
            />
            <input
              type="number"
              className={inputClass}
              value={level.minPoints}
              onChange={(e) => updateLevel(i, 'minPoints', parseInt(e.target.value) || 0)}
              min={0}
              placeholder="Points"
            />
            <button
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-destructive-strong disabled:opacity-30"
              onClick={() => removeLevel(i)}
              disabled={levels.length <= 2}
              title="Remove level"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" onClick={addLevel}>
          <Plus className="mr-1 size-3.5" />
          Add Level
        </Button>
        <Button size="sm" onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : 'Save Levels'}
        </Button>
      </div>
    </div>
  )
}

// ── Leaderboard Config Editor ──────────────────────────────────────────

const METRIC_LABELS: Record<string, string> = {
  recognition_given: 'Recognitions Given',
  recognition_received: 'Recognitions Received',
  points_given: 'Points Given',
  points_received: 'Points Received',
  badges_earned: 'Badges Earned',
  longest_streak: 'Longest Streak',
}

type LbConfig = {
  metricType: string
  visibility: string
  resetPeriod: string
}

function LeaderboardConfigEditor({ slug }: { slug: string }) {
  const [configs, setConfigs] = useState<LbConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const router = useRouter()

  useEffect(() => {
    getLeaderboardConfig({ data: { slug } })
      .then((data) =>
        setConfigs(
          data.map((c) => ({
            metricType: c.metricType,
            visibility: c.visibility ?? 'all',
            resetPeriod: c.resetPeriod ?? 'monthly',
          })),
        ),
      )
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [slug])

  const updateConfig = (index: number, field: keyof LbConfig, value: string) => {
    setConfigs((prev) => {
      const next = [...prev]
      next[index] = { ...next[index]!, [field]: value }
      return next
    })
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await updateLeaderboardConfig({
        data: {
          slug,
          configs: configs.map((c) => ({
            metricType: c.metricType as 'recognition_given',
            visibility: c.visibility as 'all',
            resetPeriod: c.resetPeriod as 'monthly',
          })),
        },
      })
      router.invalidate()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to save config')
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async (metricType: string) => {
    if (!confirm(`Reset the "${METRIC_LABELS[metricType]}" leaderboard? This sets a new start date.`)) return
    await resetLeaderboard({
      data: { slug, metricType: metricType as 'recognition_given' },
    })
    router.invalidate()
  }

  if (loading) {
    return <div className="text-caption text-muted-foreground">Loading...</div>
  }

  return (
    <div className="space-y-3">
      <p className="text-caption text-muted-foreground">
        Control visibility and reset periods for each leaderboard metric.
      </p>

      <div className="space-y-2">
        {configs.map((config, i) => (
          <div
            key={config.metricType}
            className="grid grid-cols-[1fr_120px_120px_32px] items-center gap-2"
          >
            <span className="text-caption font-medium text-foreground">
              {METRIC_LABELS[config.metricType] || config.metricType}
            </span>
            <select aria-label="Visibility"
              className={selectClass}
              value={config.visibility}
              onChange={(e) => updateConfig(i, 'visibility', e.target.value)}
            >
              <option value="all">Everyone</option>
              <option value="managers">Managers</option>
              <option value="admins">Admins</option>
              <option value="off">Off</option>
            </select>
            <select aria-label="Reset period"
              className={selectClass}
              value={config.resetPeriod}
              onChange={(e) => updateConfig(i, 'resetPeriod', e.target.value)}
            >
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="annual">Annual</option>
              <option value="never">Never</option>
            </select>
            <button
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              title="Reset leaderboard"
              onClick={() => handleReset(config.metricType)}
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ))}
      </div>

      <Button size="sm" onClick={handleSave} disabled={saving}>
        {saving ? 'Saving...' : 'Save Config'}
      </Button>
    </div>
  )
}
