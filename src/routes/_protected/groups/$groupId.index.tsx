import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Copy, Check, Trash2, ChevronUp, ChevronDown, ChevronRight, Users, Eye, ShieldCheck, Mail, MessageSquare, Clock, CalendarDays, Lock, Globe, Pencil, Bell, Send, Gift, PenLine } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { getGroupNod, updateGroupNod, deleteGroupNod, sendNudge, toggleAutoNudge } from '@/lib/group-nods.functions'
import { approveContribution, removeContribution, reorderContributions } from '@/lib/group-contributions.functions'
import { publishGroupNod } from '@/lib/group-publish.functions'
import { GatheringSurface, type GatheringSeat } from '@/components/nods/gathering-surface'
import { InvitePanel } from '@/components/nods/invite-panel'
import { resolveOccasionKey, getOccasion } from '@/lib/occasions'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn, formatPrice } from '@/lib/utils'

export const Route = createFileRoute('/_protected/groups/$groupId/')({
  loader: ({ params }) => getGroupNod({ data: params.groupId }),
  component: ManageGroupNotePage,
})

function timeAgo(value: Date | string | null): string {
  if (!value) return ''
  const t = typeof value === 'string' ? new Date(value).getTime() : value.getTime()
  const diff = Date.now() - t
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

function ManageGroupNotePage() {
  const data = Route.useLoaderData()
  const navigate = useNavigate()

  const { group: initialGroup, contributors: initialContributors, recipient, isOrganizer, inviteUrl, collectiveGift, totalPledged } = data

  const [group, setGroup] = useState(initialGroup)
  const [contributors, setContributors] = useState(initialContributors)
  const [copied, setCopied] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [approvingId, setApprovingId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)

  const [editingDeadline, setEditingDeadline] = useState(false)
  const [deadlineValue, setDeadlineValue] = useState(
    group.submissionDeadline
      ? new Date(group.submissionDeadline).toISOString().split('T')[0]
      : '',
  )
  const [savingSettings, setSavingSettings] = useState(false)

  const [nudging, setNudging] = useState(false)
  const [nudgeSuccess, setNudgeSuccess] = useState<string | null>(null)
  const [nudgeError, setNudgeError] = useState<string | null>(null)

  const [remindingOpened, setRemindingOpened] = useState(false)
  const [remindOpenedMsg, setRemindOpenedMsg] = useState<string | null>(null)

  // "Save a seat" spatial nudge: tapping an empty seat targets one person.
  const [nudgeSeat, setNudgeSeat] = useState<{ id: string; name: string } | null>(null)
  const [seatNudging, setSeatNudging] = useState(false)
  const [seatNudgeError, setSeatNudgeError] = useState<string | null>(null)

  const [rewriting, setRewriting] = useState(false)

  // People a reminder couldn't email — the organizer reminds them on WhatsApp.
  type ManualReminder = { id: string; name: string; whatsappUrl: string | null }
  const [manualReminders, setManualReminders] = useState<ManualReminder[]>([])
  const addManualReminders = (people: ManualReminder[]) =>
    setManualReminders((prev) => [...prev.filter((p) => !people.some((n) => n.id === p.id)), ...people])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl!)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      const input = document.createElement('input')
      input.value = inviteUrl!
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const handleApprove = async (contributorId: string) => {
    setError(null)
    setApprovingId(contributorId)
    try {
      await approveContribution({ data: contributorId })
      setContributors((prev) =>
        prev.map((c) => (c.id === contributorId ? { ...c, isApproved: true } : c)),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve contribution')
    } finally {
      setApprovingId(null)
    }
  }

  const handleRemove = async (contributorId: string) => {
    setError(null)
    setRemovingId(contributorId)
    try {
      await removeContribution({ data: contributorId })
      setContributors((prev) => prev.filter((c) => c.id !== contributorId))
      setConfirmRemoveId(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove contributor')
    } finally {
      setRemovingId(null)
    }
  }

  const handleMoveUp = async (index: number) => {
    if (index <= 0) return
    setError(null)
    const updated = [...contributors]
    const temp = updated[index]!
    updated[index] = updated[index - 1]!
    updated[index - 1] = temp
    setContributors(updated)

    try {
      await reorderContributions({
        data: { groupId: group.id, orderedIds: updated.map((c) => c.id) },
      })
    } catch {
      setContributors(contributors)
      setError('Something went wrong while reordering contributors. Please try again.')
    }
  }

  const handleMoveDown = async (index: number) => {
    if (index >= contributors.length - 1) return
    setError(null)
    const updated = [...contributors]
    const temp = updated[index]!
    updated[index] = updated[index + 1]!
    updated[index + 1] = temp
    setContributors(updated)

    try {
      await reorderContributions({
        data: { groupId: group.id, orderedIds: updated.map((c) => c.id) },
      })
    } catch {
      setContributors(contributors)
      setError('Something went wrong while reordering contributors. Please try again.')
    }
  }

  const handlePublish = async () => {
    setError(null)
    setPublishing(true)
    try {
      await publishGroupNod({ data: group.id })
      navigate({ to: '/n/group/$groupId', params: { groupId: group.id } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish group nod')
    } finally {
      setPublishing(false)
    }
  }

  const handleDelete = async () => {
    setError(null)
    setDeleting(true)
    try {
      await deleteGroupNod({ data: group.id })
      navigate({ to: '/groups' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete group nod')
    } finally {
      setDeleting(false)
    }
  }

  const handleSaveDeadline = async () => {
    setError(null)
    setSavingSettings(true)
    try {
      await updateGroupNod({
        data: {
          groupId: group.id,
          submissionDeadline: deadlineValue || null,
        },
      })
      setGroup((g) => ({
        ...g,
        submissionDeadline: deadlineValue ? new Date(deadlineValue) : null,
      }))
      setEditingDeadline(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update deadline')
    } finally {
      setSavingSettings(false)
    }
  }

  const handleToggleMode = async () => {
    setError(null)
    setSavingSettings(true)
    const newMode = !group.isOpen
    try {
      await updateGroupNod({
        data: { groupId: group.id, isOpen: newMode },
      })
      setGroup((g) => ({ ...g, isOpen: newMode }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update mode')
    } finally {
      setSavingSettings(false)
    }
  }

  const handleSendNudge = async () => {
    setNudgeError(null)
    setNudgeSuccess(null)
    setNudging(true)
    try {
      const result = await sendNudge({ data: group.id })
      addManualReminders(result.needsManual)
      if (result.sentCount > 0) {
        setNudgeSuccess(`Sent! Emailed ${result.sentCount} contributor${result.sentCount === 1 ? '' : 's'}`)
        setGroup((g) => ({ ...g, lastManualNudgeAt: new Date() }))
        setTimeout(() => setNudgeSuccess(null), 4000)
      }
    } catch (err) {
      setNudgeError(err instanceof Error ? err.message : 'Failed to send reminder')
    } finally {
      setNudging(false)
    }
  }

  const handleNudgeSeat = async () => {
    if (!nudgeSeat) return
    setSeatNudgeError(null)
    setSeatNudging(true)
    try {
      const result = await sendNudge({ data: { groupId: group.id, contributorId: nudgeSeat.id } })
      addManualReminders(result.needsManual)
      setNudgeSeat(null)
    } catch (err) {
      setSeatNudgeError(err instanceof Error ? err.message : 'Failed to send reminder')
    } finally {
      setSeatNudging(false)
    }
  }

  // Rewrite the organizer's own first card: reopen compose with the current
  // card loaded. The old card is only replaced once the new one saves, so
  // backing out leaves it untouched.
  const handleRewrite = () => {
    if (!organizerRow || rewriting) return
    setRewriting(true)
    navigate({ to: '/groups/$groupId/contribute', params: { groupId: group.id }, search: { rewrite: true } })
  }

  const handleToggleAutoNudge = async () => {
    const newVal = !group.autoNudgeEnabled
    try {
      await toggleAutoNudge({ data: { groupId: group.id, enabled: newVal } })
      setGroup((g) => ({ ...g, autoNudgeEnabled: newVal }))
    } catch {
      // silently fail
    }
  }

  // --- Derived state ------------------------------------------------------
  const submittedCount = contributors.filter((c) => c.nodId !== null).length
  const waitingCount = contributors.filter((c) => c.nodId === null).length
  const pendingApproval = contributors.filter((c) => c.nodId !== null && !c.isApproved)
  // At least one written card (a contributor or the organizer's own first card)
  // enables hand-over. The organizer's card is now a regular contribution.
  const hasContributionWithNote = submittedCount > 0

  const openedNotWritten = contributors.filter((c) => c.nodId === null && c.openedAt != null)
  const openedCount = openedNotWritten.length

  // The "room" breakdown describes the guests — the organizer's own seat is
  // represented by the write-first callout, not the invited roster.
  const guests = contributors.filter((c) => c.userId !== group.organizerId)
  const guestWrote = guests.filter((c) => c.nodId !== null).length
  const guestInvited = guests.filter((c) => c.nodId === null && c.openedAt == null).length

  const deadlineDate = group.submissionDeadline ? new Date(group.submissionDeadline) : null
  const now = new Date()
  const daysUntilDeadline = deadlineDate
    ? Math.ceil((deadlineDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
    : null
  const deadlinePassed = daysUntilDeadline !== null && daysUntilDeadline < 0

  const canNudge = waitingCount > 0 && !nudging && !nudgeSuccess
  const lastNudgeDate = group.lastManualNudgeAt ? new Date(group.lastManualNudgeAt) : null
  const nudgeCooldownActive = lastNudgeDate
    ? (Date.now() - lastNudgeDate.getTime()) < 24 * 60 * 60 * 1000
    : false

  const occasion = resolveOccasionKey(group.occasion)
  const occasionLabel = getOccasion(group.occasion)?.label ?? null
  const recipientName = recipient?.recipientName ?? null
  const isPublished = group.status === 'published'
  const isDraftOrganizer = isOrganizer && group.status === 'draft'
  // The organizer's own first card is a regular contribution keyed by their id.
  const organizerRow = contributors.find(
    (c) => c.userId === group.organizerId && c.nodId !== null,
  )
  const organizerWrote = !!organizerRow

  const seats: GatheringSeat[] = contributors.map((c) => ({
    id: c.id,
    name: c.contributorName,
    filled: c.nodId !== null,
    seen: c.nodId === null && c.openedAt != null,
    excerpt: c.messagePreview,
    isOrganizer: c.userId === group.organizerId,
    pending: c.nodId !== null && !c.isApproved,
  }))

  // Activity feed — derived from arrivals (wrote) and opens; newest first.
  const activity = [
    ...contributors
      .filter((c) => c.nodId !== null)
      .map((c) => ({ kind: 'wrote' as const, name: c.contributorName, at: c.updatedAt })),
    ...openedNotWritten.map((c) => ({ kind: 'opened' as const, name: c.contributorName, at: c.openedAt })),
  ]
    .filter((e) => e.at)
    .sort((a, b) => new Date(b.at!).getTime() - new Date(a.at!).getTime())
    .slice(0, 4)

  const tableHeadline = isPublished
    ? recipientName
      ? `You handed it to ${recipientName}.`
      : "You've handed it over."
    : guests.length === 0
      ? "The table's set. Now bring people in."
      : `${guestWrote} wrote · ${openedCount} here, quiet · ${guestInvited} saved`

  const deadlineNote =
    deadlineDate && !isPublished
      ? deadlinePassed
        ? 'Deadline passed'
        : daysUntilDeadline === 0
          ? 'Due today'
          : daysUntilDeadline === 1
            ? '1 day left'
            : `${daysUntilDeadline} days left`
      : null

  const handleRemindOpened = async () => {
    if (openedNotWritten.length === 0 || remindingOpened) return
    setNudgeError(null)
    setRemindOpenedMsg(null)
    setRemindingOpened(true)
    try {
      const results = await Promise.allSettled(
        openedNotWritten.map((c) => sendNudge({ data: { groupId: group.id, contributorId: c.id } })),
      )
      const done = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
      const sent = done.reduce((sum, r) => sum + r.sentCount, 0)
      addManualReminders(done.flatMap((r) => r.needsManual))
      setRemindOpenedMsg(`Emailed ${sent} of ${openedNotWritten.length}`)
      setTimeout(() => setRemindOpenedMsg(null), 4000)
    } catch (err) {
      setNudgeError(err instanceof Error ? err.message : 'Failed to send reminders')
    } finally {
      setRemindingOpened(false)
    }
  }

  const shareMessage = `Hey! We're putting together a group nod for ${recipientName ?? 'someone special'}. Add your message here: ${inviteUrl}`

  return (
    <div className="gathering-surface flex min-h-screen flex-col" data-occasion={occasion ?? undefined}>
      {/* Header */}
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--gather-seat-dim)] bg-[var(--gather-surface)]/85 px-4 backdrop-blur md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link to="/groups">
            <Button variant="outline" size="sm" className="h-8 gap-1.5 rounded-full border-[var(--gather-seat-dim)] bg-transparent px-3.5 text-xs font-medium text-[var(--gather-ink)]">
              <ArrowLeft className="size-3.5" />
              <span className="hidden sm:inline">Go back</span>
            </Button>
          </Link>
          <h1 className="truncate font-heading text-lg font-normal tracking-tight text-[var(--gather-ink)] md:text-xl">
            {recipientName ? `${recipientName}'s table` : group.title || 'Untitled gathering'}
          </h1>
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold',
              isPublished ? 'bg-green-100 text-green-700' : 'bg-[var(--gather-accent)]/12 text-[var(--gather-accent)]',
            )}
          >
            {!isPublished && <span className="size-1.5 rounded-full bg-[var(--gather-accent)]" />}
            {isPublished ? 'Handed over' : 'Collecting'}
          </span>
        </div>

        {isOrganizer && isPublished && (
          <Link to="/n/group/$groupId" params={{ groupId: group.id }}>
            <Button variant="outline" size="sm" className="h-8 gap-1.5 rounded-full border-[var(--gather-seat-dim)] bg-transparent px-3.5 text-xs font-medium text-[var(--gather-ink)]">
              <Eye className="size-3.5" />
              <span className="hidden sm:inline">View published</span>
            </Button>
          </Link>
        )}
      </header>

      <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 md:px-8 md:py-8">
        {error && (
          <div className="mb-5 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
          {/* ============ MAIN PANE — the table ============ */}
          <div className="space-y-5">
            <GatheringSurface
              occasion={occasion}
              seats={seats}
              size="md"
              animate={!isPublished}
              onSeatClick={isDraftOrganizer ? (seat) => setNudgeSeat({ id: seat.id, name: seat.name }) : undefined}
              emptyLabel={isDraftOrganizer ? "No one's arrived yet. Invite people to bring the room to life." : 'No messages yet.'}
            >
              <div className="text-center">
                {occasionLabel && (
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--gather-accent)]">
                    {occasionLabel} · the room so far
                  </p>
                )}
                <h2 className="mt-1.5 text-balance font-heading text-xl font-normal leading-snug text-[var(--gather-ink)] md:text-2xl">
                  {tableHeadline}
                </h2>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[var(--gather-ink-soft)]">
                  {pendingApproval.length > 0 && (
                    <span className="font-medium text-[var(--gather-accent)]">{pendingApproval.length} waiting for your ok</span>
                  )}
                  {deadlineNote && (
                    <span className={cn('inline-flex items-center gap-1', deadlinePassed && 'text-red-600')}>
                      <Clock className="size-3" />
                      {deadlineNote}
                    </span>
                  )}
                </div>
                {isDraftOrganizer && waitingCount > 0 && (
                  <p className="mt-2 text-[11px] text-[var(--gather-ink-soft)]">Tap an empty seat to remind that person.</p>
                )}
              </div>
            </GatheringSurface>

            {/* Legend — three roster states */}
            {contributors.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[11px] text-[var(--gather-ink-soft)]">
                <span className="inline-flex items-center gap-1.5">
                  <i className="size-2.5 rounded-full bg-[var(--gather-accent)]" />
                  Wrote a card · {guestWrote}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <i className="size-2.5 rounded-full border border-[var(--gather-accent)]/50 bg-[var(--gather-accent)]/20" />
                  Opened, not written · {openedCount}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <i className="size-2.5 rounded-full border border-dashed border-[var(--gather-seat-dim)]" />
                  Invited · {guestInvited}
                </span>
              </div>
            )}

            {/* Activity feed */}
            {activity.length > 0 && (
              <div className="space-y-1.5">
                {activity.map((e, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2.5 rounded-xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] px-3 py-2 text-xs text-[var(--gather-ink-soft)]"
                  >
                    {e.kind === 'wrote' ? (
                      <span className="size-2 shrink-0 rounded-full bg-[var(--gather-accent)]" />
                    ) : (
                      <span className="shrink-0 opacity-70">👀</span>
                    )}
                    <span className="min-w-0 flex-1 truncate">
                      <b className="font-semibold text-[var(--gather-ink)]">{e.name}</b>{' '}
                      {e.kind === 'wrote' ? 'added a card' : 'opened the invite'}
                    </span>
                    <span className="shrink-0 tabular-nums">{timeAgo(e.at)}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Needs your ok — approval as a live state */}
            {isDraftOrganizer && pendingApproval.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
                <div className="mb-3 flex items-center gap-2">
                  <ShieldCheck className="size-4 text-amber-600" />
                  <h2 className="text-sm font-medium text-foreground">
                    {pendingApproval.length} message{pendingApproval.length === 1 ? '' : 's'} need your ok
                  </h2>
                </div>
                <div className="space-y-1.5">
                  {pendingApproval.map((c) => (
                    <div key={c.id} className="flex items-center gap-3 rounded-xl border border-amber-200/70 bg-white px-3 py-2.5">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-semibold text-amber-700">
                        {c.contributorName.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{c.contributorName}</p>
                        <p className="truncate text-xs text-muted-foreground">{c.messagePreview || 'Message submitted'}</p>
                      </div>
                      <Button
                        variant="brand"
                        size="sm"
                        onClick={() => handleApprove(c.id)}
                        disabled={approvingId === c.id}
                        className="h-8 shrink-0 gap-1.5 rounded-full px-4 text-xs"
                      >
                        {approvingId === c.id ? <Spinner size="sm" /> : <><Check className="size-3.5" />Approve</>}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Everyone at the table — detailed roster */}
            <Collapsible title="Everyone at the table" icon={Users} badge={contributors.length} defaultOpen={false}>
              {contributors.length === 0 ? (
                <p className="py-2 text-center text-xs text-muted-foreground">No one yet — invite people from the rail.</p>
              ) : (
                <div className="space-y-1.5">
                  {contributors.map((contributor, index) => {
                    const isContributorOrganizer = contributor.userId === group.organizerId
                    const hasSubmitted = contributor.nodId !== null
                    const hasOpened = !hasSubmitted && contributor.openedAt != null
                    return (
                      <div key={contributor.id} className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5">
                        <div className={cn(
                          'flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                          hasSubmitted ? 'bg-green-100 text-green-700' : hasOpened ? 'bg-amber-50 text-amber-700' : 'bg-muted text-muted-foreground',
                        )}>
                          {contributor.contributorName.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-sm font-medium text-foreground">{contributor.contributorName}</span>
                            {isContributorOrganizer && <Badge variant="brand" shape="pill">You</Badge>}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {contributor.messagePreview ||
                              (hasSubmitted ? 'Message submitted' : hasOpened ? "Opened — hasn't written yet" : 'Invited — not opened yet')}
                          </p>
                          {group.giftMode === 'collective' && contributor.chipInAmount != null && contributor.chipInAmount > 0 && (
                            <p className="text-[11px] font-medium text-brand">Pledged {formatPrice(String(contributor.chipInAmount), 'NGN')}</p>
                          )}
                        </div>
                        <div className="shrink-0">
                          {hasSubmitted && contributor.isApproved ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-medium text-green-700">
                              <Check className="size-2.5" />Done
                            </span>
                          ) : hasSubmitted && !contributor.isApproved ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">Pending</span>
                          ) : hasOpened ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                              <Eye className="size-2.5" />Opened
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">Invited</span>
                          )}
                        </div>
                        {isOrganizer && (
                          <div className="flex shrink-0 items-center gap-0.5">
                            {hasSubmitted && !contributor.isApproved && (
                              <Button variant="ghost" size="icon-sm" onClick={() => handleApprove(contributor.id)} disabled={approvingId === contributor.id} title="Approve">
                                {approvingId === contributor.id ? <Spinner size="sm" /> : <ShieldCheck className="size-3.5 text-green-600" />}
                              </Button>
                            )}
                            <Button variant="ghost" size="icon-sm" onClick={() => handleMoveUp(index)} disabled={index === 0} title="Move up">
                              <ChevronUp className="size-3.5" />
                            </Button>
                            <Button variant="ghost" size="icon-sm" onClick={() => handleMoveDown(index)} disabled={index === contributors.length - 1} title="Move down">
                              <ChevronDown className="size-3.5" />
                            </Button>
                            {!isContributorOrganizer && (
                              confirmRemoveId === contributor.id ? (
                                <div className="flex items-center gap-1">
                                  <Button variant="destructive" size="sm" onClick={() => handleRemove(contributor.id)} disabled={removingId === contributor.id} className="h-6 rounded-full px-2.5 text-[10px]">
                                    {removingId === contributor.id ? <Spinner size="sm" /> : 'Confirm'}
                                  </Button>
                                  <Button variant="ghost" size="sm" onClick={() => setConfirmRemoveId(null)} className="h-6 rounded-full px-2 text-[10px]">Cancel</Button>
                                </div>
                              ) : (
                                <Button variant="ghost" size="icon-sm" onClick={() => setConfirmRemoveId(contributor.id)} title="Remove">
                                  <Trash2 className="size-3.5 text-destructive" />
                                </Button>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </Collapsible>

            {/* Danger zone */}
            {isOrganizer && (
              <div className="pt-1">
                {!confirmDelete ? (
                  <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)} className="gap-2 rounded-full text-xs font-medium text-muted-foreground hover:bg-destructive/5 hover:text-destructive">
                    <Trash2 className="size-3.5" />
                    Delete gathering
                  </Button>
                ) : (
                  <div className="flex items-center gap-2">
                    <Button variant="destructive" size="sm" onClick={handleDelete} disabled={deleting} className="gap-2 rounded-full text-xs font-medium">
                      {deleting ? <><Spinner size="sm" />Deleting...</> : 'Confirm delete'}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)} className="rounded-full px-4 text-xs font-medium">Cancel</Button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ============ RIGHT RAIL ============ */}
          {isOrganizer && (
            <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
              {/* Creator writes first — full compose, fills their own seat */}
              {isDraftOrganizer && !organizerWrote && (
                <div className="rounded-2xl border border-[var(--gather-accent)] bg-[var(--gather-accent)]/[0.06] p-4">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--gather-ink)]">
                    <PenLine className="size-4 text-[var(--gather-accent)]" />
                    Your seat is empty
                  </p>
                  <p className="mt-1 text-xs text-[var(--gather-ink-soft)]">
                    Set the tone — write the first card before you hand it over. Yours opens the reveal.
                  </p>
                  <Link to="/groups/$groupId/contribute" params={{ groupId: group.id }} className="mt-3 block">
                    <Button variant="brand" size="sm" className="h-9 w-full rounded-full text-xs font-medium">
                      Write your card
                    </Button>
                  </Link>
                </div>
              )}

              {/* Already seated — your card opens the reveal */}
              {isDraftOrganizer && organizerWrote && (
                <div className="rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] p-4">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--gather-ink)]">
                    <Check className="size-4 text-[var(--gather-accent)]" />
                    You're seated
                  </p>
                  <p className="mt-1 text-xs text-[var(--gather-ink-soft)]">
                    Your card opens the reveal. {organizerRow?.messagePreview ? `“${organizerRow.messagePreview}…”` : ''}
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleRewrite}
                    disabled={rewriting}
                    className="mt-2.5 h-8 gap-1.5 rounded-full px-3 text-xs text-[var(--gather-ink-soft)] hover:text-[var(--gather-ink)]"
                  >
                    {rewriting ? <Spinner size="sm" /> : <><Pencil className="size-3.5" />Rewrite your card</>}
                  </Button>
                </div>
              )}

              {/* Hand it over */}
              {isDraftOrganizer && (
                <div className="space-y-2">
                  <Button
                    variant="brand"
                    size="lg"
                    onClick={handlePublish}
                    disabled={publishing || !hasContributionWithNote}
                    className={cn('w-full gap-2 rounded-full text-sm font-medium', (!hasContributionWithNote || publishing) && 'cursor-default opacity-60')}
                  >
                    {publishing ? <><Spinner size="sm" />Handing it over...</> : recipientName ? `Hand it to ${recipientName}` : 'Hand it over'}
                  </Button>
                  {!hasContributionWithNote ? (
                    <p className="text-center text-xs text-[var(--gather-ink-soft)]">Add at least one message before you hand it over.</p>
                  ) : (
                    <Link to="/n/group/$groupId" params={{ groupId: group.id }} className="block">
                      <Button variant="outline" size="sm" className="w-full gap-2 rounded-full border-[var(--gather-seat-dim)] bg-transparent text-xs font-medium text-[var(--gather-ink)]">
                        <Eye className="size-3.5" />
                        Preview what they'll open
                      </Button>
                    </Link>
                  )}
                </div>
              )}

              {isOrganizer && isPublished && (
                <Link to="/n/group/$groupId" params={{ groupId: group.id }} className="block">
                  <Button variant="brand" size="lg" className="w-full gap-2 rounded-full text-sm font-medium">
                    <Eye className="size-4" />
                    View what they opened
                  </Button>
                </Link>
              )}

              {/* Group gift */}
              {group.giftMode === 'collective' && collectiveGift && (
                <div className="rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] p-4">
                  <div className="flex items-center gap-2.5">
                    {collectiveGift.imageUrl && <img src={collectiveGift.imageUrl} alt={collectiveGift.name} className="size-10 rounded-lg object-cover" />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[var(--gather-ink)]">{collectiveGift.name}</p>
                      <p className="text-xs text-[var(--gather-ink-soft)]">{formatPrice(collectiveGift.price, 'NGN')}</p>
                    </div>
                  </div>
                  <div className="mt-3">
                    <div className="mb-1 flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-[var(--gather-ink)]">{formatPrice(String(totalPledged), 'NGN')} <span className="font-normal text-[var(--gather-ink-soft)]">pledged</span></span>
                      {group.collectiveGiftTarget ? <span className="text-[var(--gather-ink-soft)]">of {formatPrice(String(group.collectiveGiftTarget), 'NGN')}</span> : null}
                    </div>
                    {group.collectiveGiftTarget && group.collectiveGiftTarget > 0 && (
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--gather-seat-dim)]">
                        <div className="h-full rounded-full bg-[var(--gather-accent)] transition-all duration-500" style={{ width: `${Math.min(100, (totalPledged / group.collectiveGiftTarget) * 100)}%` }} />
                      </div>
                    )}
                  </div>
                  <p className="mt-2 text-[10px] text-[var(--gather-ink-soft)]">Pledges, not payments — tracked here, never charged.</p>
                </div>
              )}

              {/* Gift management entry */}
              {isDraftOrganizer && (
                <Link
                  to="/groups/$groupId/gift"
                  params={{ groupId: group.id }}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] px-4 py-3 transition-colors hover:border-[var(--gather-accent)]/40"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Gift className="size-4 shrink-0 text-[var(--gather-ink-soft)]" />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-[var(--gather-ink)]">Gift</span>
                      <span className="block truncate text-xs text-[var(--gather-ink-soft)]">
                        {group.giftMode === 'collective' ? 'One shared gift' : group.giftMode === 'individual' ? 'Everyone brings their own' : 'Card only'}
                      </span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--gather-accent)]">
                    {group.giftMode === 'none' ? 'Set up' : 'Edit'}
                    <ChevronRight className="size-3.5" />
                  </span>
                </Link>
              )}

              {/* Remind */}
              {isDraftOrganizer && waitingCount > 0 && (
                <div className="rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] p-4">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--gather-ink)]">
                    <Bell className="size-4 text-[var(--gather-accent)]" />
                    Nudge who's not written
                  </p>
                  {nudgeError && <p className="mt-2 text-xs text-destructive">{nudgeError}</p>}

                  {openedCount > 0 && (
                    <Button
                      variant="brand"
                      size="sm"
                      onClick={handleRemindOpened}
                      disabled={remindingOpened}
                      className="mt-3 h-9 w-full gap-1.5 rounded-full bg-[#25683f] text-xs font-medium hover:bg-[#25683f]/90"
                    >
                      {remindingOpened ? <Spinner size="sm" /> : remindOpenedMsg ? <><Check className="size-3.5" />{remindOpenedMsg}</> : `Remind the ${openedCount} who opened`}
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSendNudge}
                    disabled={!canNudge || nudgeCooldownActive}
                    className={cn('mt-2 h-9 w-full gap-1.5 rounded-full border-[var(--gather-seat-dim)] bg-transparent text-xs font-medium text-[var(--gather-ink)]', nudgeSuccess && 'border-green-300 text-green-700')}
                  >
                    {nudging ? <Spinner size="sm" /> : nudgeSuccess ? <><Check className="size-3.5" />{nudgeSuccess}</> : <><Send className="size-3.5" />Remind everyone waiting</>}
                  </Button>

                  {nudgeCooldownActive && !nudgeSuccess && lastNudgeDate && (
                    <p className="mt-2 text-[11px] text-[var(--gather-ink-soft)]">
                      Last sent {lastNudgeDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </p>
                  )}

                  {manualReminders.length > 0 && (
                    <div className="mt-3 space-y-1.5 rounded-lg border border-[var(--gather-seat-dim)] p-3">
                      <p className="text-[11px] text-[var(--gather-ink-soft)]">
                        We couldn&rsquo;t email {manualReminders.length === 1 ? 'this person' : 'these people'}. Remind them yourself:
                      </p>
                      {manualReminders.map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="min-w-0 truncate font-medium text-[var(--gather-ink)]">{p.name}</span>
                          {p.whatsappUrl ? (
                            <a
                              href={p.whatsappUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex shrink-0 items-center gap-1 font-medium text-[var(--gather-accent)] hover:underline"
                            >
                              <MessageSquare className="size-3.5" />
                              WhatsApp
                            </a>
                          ) : (
                            <span className="shrink-0 text-[var(--gather-ink-soft)]">No contact saved</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-between border-t border-[var(--gather-seat-dim)] pt-3">
                    <div>
                      <p className="text-xs font-medium text-[var(--gather-ink)]">Automated reminders</p>
                      <p className="text-[11px] text-[var(--gather-ink-soft)]">3 days &amp; 1 day before deadline</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!!group.autoNudgeEnabled}
                      aria-label="Automated reminders"
                      onClick={handleToggleAutoNudge}
                      className={cn('relative h-5 w-9 shrink-0 rounded-full transition-colors', group.autoNudgeEnabled ? 'bg-[var(--gather-accent)]' : 'bg-[var(--gather-ink-soft)]/30')}
                    >
                      <span className={cn('absolute top-0.5 block size-4 rounded-full bg-white shadow transition-transform', group.autoNudgeEnabled ? 'translate-x-[18px]' : 'translate-x-0.5')} />
                    </button>
                  </div>
                </div>
              )}

              {/* Invite & share */}
              {isDraftOrganizer && (
                <Collapsible title="Invite &amp; share" icon={Send} defaultOpen={submittedCount === 0}>
                  <InvitePanel
                    groupId={group.id}
                    onInvited={(invited) =>
                      setContributors((prev) => [
                        ...prev,
                        ...invited.map((r) => ({
                          id: r.id,
                          userId: null,
                          contributorName: r.name,
                          nodId: null,
                          chipInAmount: null,
                          isApproved: true,
                          displayOrder: 0,
                          createdAt: new Date(),
                          updatedAt: new Date(),
                          nudgeSentAt: null,
                          openedAt: null,
                          inviteChannel: r.channel,
                          messagePreview: null,
                        })),
                      ] as typeof prev)
                    }
                  />
                  <div className="mt-4 border-t border-border pt-3">
                    <p className="mb-2 text-xs font-medium text-foreground">Or share the link</p>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 truncate rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">{inviteUrl}</div>
                      <Button variant="outline" size="sm" onClick={handleCopy} className="h-8 shrink-0 gap-1.5 rounded-full px-3 text-xs font-medium">
                        {copied ? <><Check className="size-3.5" />Copied</> : <><Copy className="size-3.5" />Copy</>}
                      </Button>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <a href={`https://wa.me/?text=${encodeURIComponent(shareMessage)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-medium text-foreground transition-colors hover:border-green-300 hover:bg-green-50 hover:text-green-700">
                        <MessageSquare className="size-3.5" />WhatsApp
                      </a>
                      <a href={`sms:?body=${encodeURIComponent(shareMessage)}`} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-medium text-foreground transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700">
                        <MessageSquare className="size-3.5" />SMS
                      </a>
                      <a href={`mailto:?subject=${encodeURIComponent(`Contribute to ${recipientName ?? 'a group nod'}'s group nod`)}&body=${encodeURIComponent(`Hey!\n\nWe're putting together a group nod for ${recipientName ?? 'someone special'}. It only takes a minute to add your message.\n\nContribute here: ${inviteUrl}\n\nSent via Thirdnod`)}`} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-medium text-foreground transition-colors hover:border-purple-300 hover:bg-purple-50 hover:text-purple-700">
                        <Mail className="size-3.5" />Email
                      </a>
                    </div>
                  </div>
                </Collapsible>
              )}

              {/* Options — deadline & access, default off */}
              {isDraftOrganizer && (
                <Collapsible title="Deadline &amp; access" icon={CalendarDays}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <CalendarDays className="size-4 text-muted-foreground" />
                      <div>
                        <p className="text-sm text-foreground">Submission deadline</p>
                        {!editingDeadline && (
                          <p className="text-xs text-muted-foreground">
                            {group.submissionDeadline
                              ? new Date(group.submissionDeadline).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
                              : 'No deadline set'}
                          </p>
                        )}
                      </div>
                    </div>
                    {!editingDeadline && (
                      <Button variant="ghost" size="sm" onClick={() => setEditingDeadline(true)} className="h-7 gap-1 px-2 text-xs text-muted-foreground">
                        <Pencil className="size-3" />Edit
                      </Button>
                    )}
                  </div>

                  {editingDeadline && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 pl-[26px]">
                      <input type="date" value={deadlineValue} onChange={(e) => setDeadlineValue(e.target.value)} aria-label="Submission deadline" className="h-8 rounded-lg border border-border bg-transparent px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-border" />
                      <Button variant="brand" size="sm" onClick={handleSaveDeadline} disabled={savingSettings} className="h-8 rounded-full px-4 text-xs">
                        {savingSettings ? <Spinner size="sm" /> : 'Save'}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => { setEditingDeadline(false); setDeadlineValue(group.submissionDeadline ? new Date(group.submissionDeadline).toISOString().split('T')[0] : '') }} className="h-8 px-3 text-xs">Cancel</Button>
                    </div>
                  )}

                  <div className="my-4 border-t border-border" />

                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      {group.isOpen ? <Globe className="size-4 text-muted-foreground" /> : <Lock className="size-4 text-muted-foreground" />}
                      <div>
                        <p className="text-sm text-foreground">{group.isOpen ? 'Open' : 'Closed'}</p>
                        <p className="text-xs text-muted-foreground">{group.isOpen ? 'Anyone with link can contribute' : 'New contributions need approval'}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!!group.isOpen}
                      aria-label={group.isOpen ? 'Open contributions' : 'Closed contributions'}
                      onClick={handleToggleMode}
                      disabled={savingSettings}
                      className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors', group.isOpen ? 'bg-brand' : 'bg-muted-foreground/30', savingSettings && 'opacity-50')}
                    >
                      <span className={cn('absolute top-0.5 block size-5 rounded-full bg-white shadow transition-transform', group.isOpen ? 'translate-x-[22px]' : 'translate-x-0.5')} />
                    </button>
                  </div>
                </Collapsible>
              )}
            </aside>
          )}
        </div>
      </div>

      {/* Save-a-seat nudge confirmation */}
      {nudgeSeat && (
        <Modal onClose={() => setNudgeSeat(null)} closeDisabled={seatNudging} labelledBy="nudge-seat-title">
          <h3 id="nudge-seat-title" className="font-heading text-lg font-normal text-foreground">Save {nudgeSeat.name} a seat?</h3>
          <p className="mt-1.5 text-sm text-muted-foreground">We'll email {nudgeSeat.name} a friendly reminder to add their message, or give you a WhatsApp link if we have no email.</p>
          {seatNudgeError && <p className="mt-3 text-xs text-destructive">{seatNudgeError}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setNudgeSeat(null)} disabled={seatNudging} className="rounded-full px-4 text-xs font-medium">Cancel</Button>
            <Button variant="brand" size="sm" onClick={handleNudgeSeat} disabled={seatNudging} className="gap-1.5 rounded-full px-5 text-xs font-medium">
              {seatNudging ? <Spinner size="sm" /> : <><Send className="size-3.5" />Send reminder</>}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function Collapsible({
  title,
  icon: Icon,
  badge,
  defaultOpen = false,
  children,
}: {
  title: string
  icon?: React.ComponentType<{ className?: string }>
  badge?: string | number
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)]">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2.5 px-4 py-3.5 text-left">
        {Icon && <Icon className="size-4 text-[var(--gather-ink-soft)]" />}
        <span className="flex-1 text-sm font-medium text-[var(--gather-ink)]">{title}</span>
        {badge != null && <span className="rounded-full bg-[var(--gather-seat-dim)] px-2 py-0.5 text-[11px] font-medium text-[var(--gather-ink-soft)]">{badge}</span>}
        <ChevronRight className={cn('size-4 text-[var(--gather-ink-soft)] transition-transform', open && 'rotate-90')} />
      </button>
      {open && <div className="border-t border-[var(--gather-seat-dim)] px-4 py-4">{children}</div>}
    </div>
  )
}

/**
 * Accessible modal shell: focuses its first control on open, traps Tab within
 * the dialog, closes on Escape or backdrop click, and returns focus to the
 * element that opened it. Rendered conditionally, so mount/unmount tracks
 * open/close. `closeDisabled` suppresses Escape/backdrop close mid-request.
 */
function Modal({
  onClose,
  closeDisabled = false,
  labelledBy,
  children,
}: {
  onClose: () => void
  closeDisabled?: boolean
  labelledBy?: string
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  const closeDisabledRef = useRef(closeDisabled)
  onCloseRef.current = onClose
  closeDisabledRef.current = closeDisabled

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    const getFocusables = () =>
      Array.from(
        ref.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      )
    getFocusables()[0]?.focus()

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!closeDisabledRef.current) onCloseRef.current()
        return
      }
      if (e.key !== 'Tab') return
      const focusables = getFocusables()
      if (focusables.length === 0) return
      const first = focusables[0]!
      const last = focusables[focusables.length - 1]!
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previouslyFocused?.focus?.()
    }
  }, [])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => !closeDisabled && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={labelledBy} className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  )
}
