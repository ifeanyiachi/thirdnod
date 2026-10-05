import { Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { Bell, ChevronDown, ChevronRight, ChevronUp, Trash2 } from 'lucide-react'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { cn, formatPrice } from '@/lib/utils'
import { deleteGroupNod, getGroupCoverOptions, sendNudge, toggleAutoNudge, updateGroupNod, type getGroupNod } from '@/lib/group-nods.functions'
import { approveContribution, removeContribution, reorderContributions } from '@/lib/group-contributions.functions'
import { sortDesignsForOccasion, type GroupCoverData } from '@/lib/group-cover'
import { GroupCover } from './group-cover'
import { CoverPicker, coverFromChoice, type CoverChoice, type CoverOptions } from './group-cover-picker'

type GroupData = Awaited<ReturnType<typeof getGroupNod>>
type Group = GroupData['group']
type Contributor = GroupData['contributors'][number]
type Recipient = NonNullable<GroupData['recipient']>
export type ManualReminder = { id: string; name: string; whatsappUrl: string | null }

const inputClass =
  'h-10 w-full rounded-xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] px-3 text-sm text-[var(--gather-ink)] placeholder:text-[var(--gather-ink-soft)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--gather-accent)]/40'
const smallButton =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors disabled:opacity-50'
const primaryButton = cn(smallButton, 'bg-[var(--gather-accent)] text-white hover:bg-[var(--gather-accent)]/90')
const quietButton = cn(smallButton, 'text-[var(--gather-ink-soft)] hover:bg-[var(--gather-ink)]/5 hover:text-[var(--gather-ink)]')

const toDateInput = (d: Date | string | null) => (d ? new Date(d).toISOString().split('T')[0]! : '')

/**
 * Everything the organizer can change about a card, gathered from the old
 * dashboard collapsibles: deadline, who can sign, reminders, gift, cover, where
 * it's sent, the people on it, and delete. Bottom sheet on mobile, side panel on
 * desktop. Must render inside the dashboard's `.gathering-surface`.
 */
export function GroupSettingsSheet({
  open,
  onOpenChange,
  focus,
  group,
  onGroupChange,
  contributors,
  onContributorsChange,
  recipient,
  onRecipientChange,
  cover,
  onCoverChange,
  onManualReminders,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Scroll to this section when opened. */
  focus?: 'people' | null
  group: Group
  onGroupChange: (patch: Partial<Group>) => void
  contributors: Contributor[]
  onContributorsChange: (next: Contributor[]) => void
  recipient: Recipient | null
  onRecipientChange: (patch: Partial<Recipient>) => void
  cover: GroupCoverData | null
  onCoverChange: (cover: GroupCoverData | null) => void
  onManualReminders: (people: ManualReminder[]) => void
}) {
  const navigate = useNavigate()
  const draft = group.status === 'draft'
  const name = recipient?.recipientName?.trim() || null
  const [error, setError] = useState<string | null>(null)
  const peopleRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (open && focus === 'people') peopleRef.current?.scrollIntoView({ block: 'start' })
  }, [open, focus])

  /** Runs a save, surfacing its error in the sheet. */
  const run = async (fn: () => Promise<void>) => {
    setError(null)
    try {
      await fn()
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      return false
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        onClose={() => onOpenChange(false)}
        className="bg-[var(--gather-surface)] lg:inset-x-auto lg:right-0 lg:top-0 lg:h-full lg:max-h-none lg:w-[420px] lg:rounded-none"
      >
        <SheetHeader className="border-b border-[var(--gather-seat-dim)] pb-4">
          <SheetTitle className="font-heading text-xl font-normal text-[var(--gather-ink)]">Card settings</SheetTitle>
        </SheetHeader>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {error && (
            <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          {draft && <DeadlineSection group={group} onGroupChange={onGroupChange} run={run} />}

          {draft && (
            <ToggleRow
              label="Anyone with the link can sign"
              hint={group.isOpen ? 'Cards appear as soon as they’re signed.' : 'You approve each new card first.'}
              checked={!!group.isOpen}
              onChange={(isOpen) =>
                run(async () => {
                  await updateGroupNod({ data: { groupId: group.id, isOpen } })
                  onGroupChange({ isOpen })
                })
              }
            />
          )}

          {draft && (
            <ToggleRow
              label="Automatic reminders"
              hint="3 days and 1 day before the deadline"
              checked={!!group.autoNudgeEnabled}
              onChange={(enabled) =>
                run(async () => {
                  await toggleAutoNudge({ data: { groupId: group.id, enabled } })
                  onGroupChange({ autoNudgeEnabled: enabled })
                })
              }
            />
          )}

          {draft && (
            <Link
              to="/groups/$groupId/gift"
              params={{ groupId: group.id }}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] px-4 py-3 transition-colors hover:border-[var(--gather-accent)]/40"
            >
              <span className="min-w-0">
                <span className="block text-sm font-medium text-[var(--gather-ink)]">Gift</span>
                <span className="block truncate text-xs text-[var(--gather-ink-soft)]">
                  {group.giftMode === 'collective'
                    ? 'Chip in together'
                    : group.giftMode === 'individual'
                      ? 'Everyone brings their own'
                      : 'No gift'}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--gather-accent)]">
                {group.giftMode === 'none' ? 'Add a gift' : 'Edit gift'}
                <ChevronRight className="size-3.5" />
              </span>
            </Link>
          )}

          {draft && (
            <CoverSection
              group={group}
              recipientName={name ?? ''}
              cover={cover}
              onSaved={(choice, next) => {
                onGroupChange({
                  coverDesignId: choice.designId,
                  coverAccent: choice.accent,
                  coverFontId: choice.fontId,
                  coverPhotoUrl: choice.photoUrl,
                })
                onCoverChange(next)
              }}
              run={run}
            />
          )}

          {draft && recipient && (
            <ContactSection groupId={group.id} recipient={recipient} onRecipientChange={onRecipientChange} run={run} />
          )}

          <section ref={peopleRef} className="scroll-mt-4" aria-labelledby="settings-people">
            <h3 id="settings-people" className="text-sm font-medium text-[var(--gather-ink)]">
              People on the card <span className="font-normal text-[var(--gather-ink-soft)]">({contributors.length})</span>
            </h3>
            <PeopleList
              group={group}
              contributors={contributors}
              onContributorsChange={onContributorsChange}
              onManualReminders={onManualReminders}
              run={run}
            />
          </section>

          <DeleteSection
            onDelete={() =>
              run(async () => {
                await deleteGroupNod({ data: group.id })
                navigate({ to: '/groups' })
              })
            }
          />
        </div>
      </SheetContent>
    </Sheet>
  )
}

type Run = (fn: () => Promise<void>) => Promise<boolean>

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint: string
  checked: boolean
  onChange: (next: boolean) => Promise<unknown>
}) {
  const [saving, setSaving] = useState(false)
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium text-[var(--gather-ink)]">{label}</p>
        <p className="text-xs text-[var(--gather-ink-soft)]">{hint}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={saving}
        onClick={async () => {
          setSaving(true)
          await onChange(!checked)
          setSaving(false)
        }}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60',
          checked ? 'bg-[var(--gather-accent)]' : 'bg-[var(--gather-ink-soft)]/30',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 block size-5 rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-[22px]' : 'translate-x-0.5',
          )}
        />
      </button>
    </div>
  )
}

function DeadlineSection({ group, onGroupChange, run }: { group: Group; onGroupChange: (p: Partial<Group>) => void; run: Run }) {
  const [value, setValue] = useState(toDateInput(group.submissionDeadline))
  const [saving, setSaving] = useState(false)
  const changed = value !== toDateInput(group.submissionDeadline)

  return (
    <section>
      <label htmlFor="settings-deadline" className="text-sm font-medium text-[var(--gather-ink)]">
        Sign by
      </label>
      <div className="mt-2 flex items-center gap-2">
        <input
          id="settings-deadline"
          type="date"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className={inputClass}
        />
        {changed && (
          <button
            type="button"
            disabled={saving}
            className={primaryButton}
            onClick={async () => {
              setSaving(true)
              await run(async () => {
                await updateGroupNod({ data: { groupId: group.id, submissionDeadline: value || null } })
                onGroupChange({ submissionDeadline: value ? new Date(value) : null })
              })
              setSaving(false)
            }}
          >
            {saving ? <Spinner size="sm" /> : 'Save'}
          </button>
        )}
      </div>
      {!value && <p className="mt-1 text-xs text-[var(--gather-ink-soft)]">No deadline. You send it when you’re ready.</p>}
    </section>
  )
}

function CoverSection({
  group,
  recipientName,
  cover,
  onSaved,
  run,
}: {
  group: Group
  recipientName: string
  cover: GroupCoverData | null
  onSaved: (choice: CoverChoice, cover: GroupCoverData) => void
  run: Run
}) {
  const [editing, setEditing] = useState(false)
  const [options, setOptions] = useState<CoverOptions | null>(null)
  const [choice, setChoice] = useState<CoverChoice>({
    designId: group.coverDesignId,
    accent: group.coverAccent,
    fontId: group.coverFontId,
    photoUrl: group.coverPhotoUrl,
  })
  const [saving, setSaving] = useState(false)

  const startEditing = async () => {
    setEditing(true)
    if (!options) await run(async () => setOptions(await getGroupCoverOptions()))
  }

  const preview = options ? coverFromChoice(choice, options) : cover

  return (
    <section>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-[var(--gather-ink)]">Cover</h3>
        {!editing && (
          <button type="button" onClick={startEditing} className={quietButton}>
            Change cover
          </button>
        )}
      </div>
      <GroupCover
        occasion={group.occasion}
        cover={preview}
        recipientName={recipientName}
        title={group.title}
        className="mt-2 py-5"
      />
      {editing && !options && (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      )}
      {editing && options && (
        <div className="mt-3 space-y-3">
          <CoverPicker
            options={options}
            designs={sortDesignsForOccasion(options.designs, group.occasion)}
            choice={choice}
            onChange={(next) => setChoice((c) => ({ ...c, ...next }))}
            recipientName={recipientName}
          />
          <div className="flex justify-end gap-2">
            <button type="button" className={quietButton} onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              className={primaryButton}
              onClick={async () => {
                setSaving(true)
                const ok = await run(async () => {
                  await updateGroupNod({
                    data: {
                      groupId: group.id,
                      coverDesignId: choice.designId,
                      coverAccent: choice.accent,
                      coverFontId: choice.fontId,
                      coverPhotoUrl: choice.photoUrl,
                    },
                  })
                })
                setSaving(false)
                if (ok) {
                  onSaved(choice, coverFromChoice(choice, options))
                  setEditing(false)
                }
              }}
            >
              {saving ? <Spinner size="sm" /> : 'Save cover'}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function ContactSection({
  groupId,
  recipient,
  onRecipientChange,
  run,
}: {
  groupId: string
  recipient: Recipient
  onRecipientChange: (patch: Partial<Recipient>) => void
  run: Run
}) {
  const [email, setEmail] = useState(recipient.email ?? '')
  const [phone, setPhone] = useState(recipient.phoneNumber ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const changed = email.trim() !== (recipient.email ?? '') || phone.trim() !== (recipient.phoneNumber ?? '')

  return (
    <section>
      <h3 className="text-sm font-medium text-[var(--gather-ink)]">Send to {recipient.recipientName}</h3>
      <p className="text-xs text-[var(--gather-ink-soft)]">Where the card goes when you send it.</p>
      <div className="mt-2 space-y-2">
        <input
          type="email"
          aria-label="Recipient email"
          placeholder="Email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            setSaved(false)
          }}
          className={inputClass}
        />
        <input
          type="tel"
          aria-label="Recipient WhatsApp number"
          placeholder="WhatsApp number"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value)
            setSaved(false)
          }}
          className={inputClass}
        />
      </div>
      <div className="mt-2 flex items-center justify-end gap-2">
        {saved && !changed && <span className="text-xs text-[var(--gather-ink-soft)]">Saved</span>}
        {changed && (
          <button
            type="button"
            disabled={saving}
            className={primaryButton}
            onClick={async () => {
              setSaving(true)
              const ok = await run(async () => {
                await updateGroupNod({ data: { groupId, recipientEmail: email.trim(), recipientPhone: phone.trim() } })
                onRecipientChange({ email: email.trim() || null, phoneNumber: phone.trim() || null })
              })
              setSaving(false)
              setSaved(ok)
            }}
          >
            {saving ? <Spinner size="sm" /> : 'Save contact'}
          </button>
        )}
      </div>
    </section>
  )
}

function PeopleList({
  group,
  contributors,
  onContributorsChange,
  onManualReminders,
  run,
}: {
  group: Group
  contributors: Contributor[]
  onContributorsChange: (next: Contributor[]) => void
  onManualReminders: (people: ManualReminder[]) => void
  run: Run
}) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)
  const [reminded, setReminded] = useState<Set<string>>(new Set())
  const draft = group.status === 'draft'

  const busy = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id)
    await run(fn)
    setBusyId(null)
  }

  const move = (index: number, by: -1 | 1) => {
    const next = [...contributors]
    const [row] = next.splice(index, 1)
    next.splice(index + by, 0, row!)
    const before = contributors
    onContributorsChange(next)
    run(async () => {
      try {
        await reorderContributions({ data: { groupId: group.id, orderedIds: next.map((c) => c.id) } })
      } catch (err) {
        onContributorsChange(before)
        throw err
      }
    })
  }

  if (contributors.length === 0) {
    return <p className="mt-2 text-xs text-[var(--gather-ink-soft)]">No one yet.</p>
  }

  return (
    <ul className="mt-2 divide-y divide-[var(--gather-seat-dim)] rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)]">
      {contributors.map((c, index) => {
        const isOrganizer = c.userId === group.organizerId
        const signed = c.nodId !== null
        const status = signed
          ? c.isApproved
            ? 'Signed'
            : 'Needs your ok'
          : c.openedAt
            ? 'Opened'
            : 'Invited'
        return (
          <li key={c.id} className="flex items-center gap-2 px-3 py-2.5" data-testid="settings-person">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[var(--gather-ink)]">
                {c.contributorName}
                {isOrganizer && <span className="font-normal text-[var(--gather-ink-soft)]"> (you)</span>}
              </p>
              <p
                className={cn(
                  'text-xs',
                  status === 'Needs your ok' ? 'font-medium text-[var(--gather-accent)]' : 'text-[var(--gather-ink-soft)]',
                )}
              >
                {status}
                {c.chipInAmount ? ` · pledged ${formatPrice(String(c.chipInAmount), 'NGN')}` : ''}
              </p>
            </div>

            {busyId === c.id ? (
              <Spinner size="sm" />
            ) : confirmRemoveId === c.id ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className={cn(smallButton, 'bg-destructive text-white')}
                  onClick={() =>
                    busy(c.id, async () => {
                      await removeContribution({ data: c.id })
                      onContributorsChange(contributors.filter((r) => r.id !== c.id))
                      setConfirmRemoveId(null)
                    })
                  }
                >
                  Remove
                </button>
                <button type="button" className={quietButton} onClick={() => setConfirmRemoveId(null)}>
                  Keep
                </button>
              </div>
            ) : (
              <div className="flex shrink-0 items-center">
                {signed && !c.isApproved && (
                  <button
                    type="button"
                    className={primaryButton}
                    onClick={() =>
                      busy(c.id, async () => {
                        await approveContribution({ data: c.id })
                        onContributorsChange(contributors.map((r) => (r.id === c.id ? { ...r, isApproved: true } : r)))
                      })
                    }
                  >
                    Approve
                  </button>
                )}
                {draft && !signed && !isOrganizer && (
                  <button
                    type="button"
                    className={quietButton}
                    disabled={reminded.has(c.id)}
                    onClick={() =>
                      busy(c.id, async () => {
                        const result = await sendNudge({ data: { groupId: group.id, contributorId: c.id } })
                        onManualReminders(result.needsManual)
                        setReminded((s) => new Set(s).add(c.id))
                      })
                    }
                  >
                    <Bell className="size-3.5" />
                    {reminded.has(c.id) ? 'Reminded' : `Remind ${c.contributorName.split(' ')[0]}`}
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Move ${c.contributorName} up`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                  className="rounded-full p-1.5 text-[var(--gather-ink-soft)] hover:bg-[var(--gather-ink)]/5 disabled:opacity-30"
                >
                  <ChevronUp className="size-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${c.contributorName} down`}
                  disabled={index === contributors.length - 1}
                  onClick={() => move(index, 1)}
                  className="rounded-full p-1.5 text-[var(--gather-ink-soft)] hover:bg-[var(--gather-ink)]/5 disabled:opacity-30"
                >
                  <ChevronDown className="size-3.5" />
                </button>
                {!isOrganizer && (
                  <button
                    type="button"
                    aria-label={`Remove ${c.contributorName}`}
                    onClick={() => setConfirmRemoveId(c.id)}
                    className="rounded-full p-1.5 text-[var(--gather-ink-soft)] hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function DeleteSection({ onDelete }: { onDelete: () => Promise<boolean> }) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  return (
    <section className="border-t border-[var(--gather-seat-dim)] pt-5">
      {!confirming ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className={cn(smallButton, 'px-0 text-[var(--gather-ink-soft)] hover:text-destructive')}
        >
          <Trash2 className="size-3.5" />
          Delete this card
        </button>
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-[var(--gather-ink-soft)]">This removes the card and every message on it. It can’t be undone.</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={deleting}
              className={cn(smallButton, 'bg-destructive text-white')}
              onClick={async () => {
                setDeleting(true)
                if (!(await onDelete())) setDeleting(false)
              }}
            >
              {deleting ? <Spinner size="sm" /> : 'Delete card'}
            </button>
            <button type="button" className={quietButton} onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
