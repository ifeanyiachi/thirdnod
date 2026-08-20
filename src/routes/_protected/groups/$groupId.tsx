import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Copy, Check, Trash2, ChevronUp, ChevronDown, ChevronRight, Users, Eye, ShieldCheck, Mail, MessageSquare, Clock, CalendarDays, Lock, Globe, Pencil, Sparkles, X, Bell, Send, Gift } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { getGroupNod, updateGroupNod, deleteGroupNod, sendNudge, toggleAutoNudge } from '@/lib/group-nods.functions'
import { approveContribution, removeContribution, reorderContributions, saveCoverCard, deleteCoverCard } from '@/lib/group-contributions.functions'
import { publishGroupNod } from '@/lib/group-publish.functions'
import { GatheringSurface, type GatheringSeat } from '@/components/nods/gathering-surface'
import { resolveOccasionKey, getOccasion } from '@/lib/occasions'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn, formatPrice } from '@/lib/utils'

export const Route = createFileRoute('/_protected/groups/$groupId')({
  loader: ({ params }) => getGroupNod({ data: params.groupId }),
  component: ManageGroupNotePage,
})

function ManageGroupNotePage() {
  const data = Route.useLoaderData()
  const navigate = useNavigate()

  const { group: initialGroup, contributors: initialContributors, recipient, isOrganizer, inviteUrl, coverCard: initialCoverCard, collectiveGift, totalPledged } = data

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

  const [coverCard, setCoverCard] = useState<{ id: string; messageBody: string } | null>(initialCoverCard)
  const [coverMessage, setCoverMessage] = useState(initialCoverCard?.messageBody ?? '')
  const [savingCover, setSavingCover] = useState(false)
  const [deletingCover, setDeletingCover] = useState(false)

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

  // "Save a seat" spatial nudge: tapping an empty seat targets one person.
  const [nudgeSeat, setNudgeSeat] = useState<{ id: string; name: string } | null>(null)
  const [seatNudging, setSeatNudging] = useState(false)
  const [seatNudgeError, setSeatNudgeError] = useState<string | null>(null)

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

  const handleSaveCover = async () => {
    if (!coverMessage.trim()) return
    setError(null)
    setSavingCover(true)
    try {
      const result = await saveCoverCard({
        data: { groupId: group.id, messageBody: coverMessage.trim() },
      })
      setCoverCard({ id: result.nodId, messageBody: coverMessage.trim() })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save cover card')
    } finally {
      setSavingCover(false)
    }
  }

  const handleDeleteCover = async () => {
    setError(null)
    setDeletingCover(true)
    try {
      await deleteCoverCard({ data: group.id })
      setCoverCard(null)
      setCoverMessage('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete cover card')
    } finally {
      setDeletingCover(false)
    }
  }

  const handleSendNudge = async () => {
    setNudgeError(null)
    setNudgeSuccess(null)
    setNudging(true)
    try {
      const result = await sendNudge({ data: group.id })
      setNudgeSuccess(`Sent! Reminded ${result.sentCount} contributor${result.sentCount === 1 ? '' : 's'}`)
      setGroup((g) => ({ ...g, lastManualNudgeAt: new Date() }))
      setTimeout(() => setNudgeSuccess(null), 4000)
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
      await sendNudge({ data: { groupId: group.id, contributorId: nudgeSeat.id } })
      setNudgeSeat(null)
    } catch (err) {
      setSeatNudgeError(err instanceof Error ? err.message : 'Failed to send reminder')
    } finally {
      setSeatNudging(false)
    }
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

  const statusLabel =
    group.status === 'draft'
      ? 'Draft'
      : group.status === 'published'
        ? 'Published'
        : group.status

  const statusColor =
    group.status === 'draft'
      ? 'bg-amber-100 text-amber-800'
      : group.status === 'published'
        ? 'bg-green-100 text-green-800'
        : 'bg-muted text-muted-foreground'

  const hasContributionWithNote = contributors.some((c) => c.nodId !== null)
  const submittedCount = contributors.filter((c) => c.nodId !== null).length
  const waitingCount = contributors.filter((c) => c.nodId === null).length
  const pendingApproval = contributors.filter((c) => c.nodId !== null && !c.isApproved)

  const deadlineDate = group.submissionDeadline
    ? new Date(group.submissionDeadline)
    : null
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

  // --- The Gathering: the table fills as people arrive ---
  const occasion = resolveOccasionKey(group.occasion)
  const occasionLabel = getOccasion(group.occasion)?.label ?? null
  const recipientName = recipient?.recipientName ?? null
  const isPublished = group.status === 'published'
  const isDraftOrganizer = isOrganizer && group.status === 'draft'

  const seats: GatheringSeat[] = contributors.map((c) => ({
    id: c.id,
    name: c.contributorName,
    filled: c.nodId !== null,
    excerpt: c.messagePreview,
    isOrganizer: c.userId === group.organizerId,
    pending: c.nodId !== null && !c.isApproved,
  }))

  // Adaptive headline + one clear next action, keyed to where the room is.
  const tableHeadline = isPublished
    ? recipientName
      ? `You handed it to ${recipientName}.`
      : "You've handed it over."
    : submittedCount === 0
      ? "The table's set. Now bring people in."
      : waitingCount > 0
        ? `${submittedCount} here, ${waitingCount} ${waitingCount === 1 ? 'seat' : 'seats'} saved.`
        : `Everyone's here.`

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

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4 md:px-6">
        <div className="flex min-w-0 items-center gap-3 md:gap-4">
          <Link to="/groups">
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-full px-3.5 text-xs font-medium"
            >
              <ArrowLeft className="size-3.5" />
              <span className="hidden sm:inline">Go back</span>
            </Button>
          </Link>

          <h1 className="truncate font-heading text-lg font-normal tracking-tight text-foreground md:text-2xl">
            {group.title || 'Untitled group nod'}
          </h1>

          <span
            className={cn(
              'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize',
              statusColor,
            )}
          >
            {statusLabel}
          </span>
        </div>

        {isOrganizer && group.status === 'published' && (
          <Link to="/n/group/$groupId" params={{ groupId: group.id }}>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-full px-3.5 text-xs font-medium"
            >
              <Eye className="size-3.5" />
              <span className="hidden sm:inline">View published</span>
            </Button>
          </Link>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 py-5 md:px-8 md:py-7">
        <div className="mx-auto max-w-2xl space-y-4 pb-10">
          {error && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {/* The table — the room filling with people who showed up */}
          <GatheringSurface
            occasion={occasion}
            seats={seats}
            size="md"
            animate={!isPublished}
            onSeatClick={
              isDraftOrganizer ? (seat) => setNudgeSeat({ id: seat.id, name: seat.name }) : undefined
            }
            emptyLabel={
              isDraftOrganizer
                ? "No one's arrived yet. Share the link to bring people in."
                : 'No messages yet.'
            }
          >
            <div className="text-center">
              {occasionLabel && (
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--gather-accent)]">
                  {occasionLabel}
                </p>
              )}
              <h2 className="mt-1.5 text-balance font-heading text-xl font-normal leading-snug text-[var(--gather-ink)] md:text-2xl">
                {tableHeadline}
              </h2>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[var(--gather-ink-soft)]">
                {pendingApproval.length > 0 && (
                  <span className="font-medium text-[var(--gather-accent)]">
                    {pendingApproval.length} waiting for your ok
                  </span>
                )}
                {deadlineNote && (
                  <span className={cn('inline-flex items-center gap-1', deadlinePassed && 'text-red-600')}>
                    <Clock className="size-3" />
                    {deadlineNote}
                  </span>
                )}
              </div>
              {isDraftOrganizer && waitingCount > 0 && (
                <p className="mt-2 text-[11px] text-[var(--gather-ink-soft)]">
                  Tap an empty seat to remind that person.
                </p>
              )}
            </div>
          </GatheringSurface>

          {/* One clear next action — hand it over */}
          {isDraftOrganizer && (
            <div className="space-y-2.5">
              <Button
                variant="brand"
                size="lg"
                onClick={handlePublish}
                disabled={publishing || !hasContributionWithNote}
                className={cn(
                  'w-full gap-2 rounded-full text-sm font-medium',
                  (!hasContributionWithNote || publishing) && 'cursor-default opacity-60',
                )}
              >
                {publishing ? (
                  <>
                    <Spinner size="sm" />
                    Handing it over...
                  </>
                ) : recipientName ? (
                  `Hand it to ${recipientName}`
                ) : (
                  'Hand it over'
                )}
              </Button>
              {!hasContributionWithNote ? (
                <p className="text-center text-xs text-muted-foreground">
                  Add at least one message before you hand it over.
                </p>
              ) : (
                <Link
                  to="/n/group/$groupId"
                  params={{ groupId: group.id }}
                  className="block"
                >
                  <Button
                    variant="outline"
                    size="lg"
                    className="w-full gap-2 rounded-full text-sm font-medium"
                  >
                    <Eye className="size-4" />
                    Preview what they'll open
                  </Button>
                </Link>
              )}
            </div>
          )}

          {/* Published — proud, handed-over state */}
          {isOrganizer && isPublished && (
            <Link to="/n/group/$groupId" params={{ groupId: group.id }} className="block">
              <Button variant="brand" size="lg" className="w-full gap-2 rounded-full text-sm font-medium">
                <Eye className="size-4" />
                View what they opened
              </Button>
            </Link>
          )}

          {/* Needs your ok — approval is a live state, not a buried control */}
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
                      <p className="truncate text-xs text-muted-foreground">
                        {c.messagePreview || 'Message submitted'}
                      </p>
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

          {/* Invite & remind (collapsible) */}
          {isDraftOrganizer && (
            <Collapsible
              title="Invite & remind"
              icon={Send}
              defaultOpen={submittedCount === 0}
            >
              <div className="flex items-center gap-2">
                <div className="flex-1 truncate rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
                  {inviteUrl}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCopy}
                  className="h-9 gap-1.5 rounded-full px-4 text-xs font-medium"
                >
                  {copied ? (
                    <>
                      <Check className="size-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" />
                      Copy
                    </>
                  )}
                </Button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Hey! We're putting together a group nod for ${recipient?.recipientName ?? 'someone special'}. Add your message here: ${inviteUrl}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3.5 text-xs font-medium text-foreground transition-colors hover:border-green-300 hover:bg-green-50 hover:text-green-700"
                >
                  <svg className="size-3.5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                  </svg>
                  WhatsApp
                </a>
                <a
                  href={`sms:?body=${encodeURIComponent(`Hey! We're putting together a group nod for ${recipient?.recipientName ?? 'someone special'}. Add your message here: ${inviteUrl}`)}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3.5 text-xs font-medium text-foreground transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  <MessageSquare className="size-3.5" />
                  SMS
                </a>
                <a
                  href={`mailto:?subject=${encodeURIComponent(`Contribute to ${recipient?.recipientName ?? 'a group nod'}'s group nod`)}&body=${encodeURIComponent(`Hey!\n\nWe're putting together a group nod for ${recipient?.recipientName ?? 'someone special'}. It only takes a minute to add your message.\n\nContribute here: ${inviteUrl}\n\nSent via Thirdnod`)}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3.5 text-xs font-medium text-foreground transition-colors hover:border-purple-300 hover:bg-purple-50 hover:text-purple-700"
                >
                  <Mail className="size-3.5" />
                  Email
                </a>
              </div>

              {/* Remind everyone still waiting */}
              {waitingCount > 0 && (
                <div className="mt-4 border-t border-border pt-4">
                  <div className="flex items-start gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand/10">
                      <Bell className="size-4 text-brand" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-foreground">Remind everyone still waiting</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {waitingCount} {waitingCount === 1 ? "hasn't" : "haven't"} written yet
                      </p>
                    </div>
                  </div>

                  {nudgeError && <p className="mt-3 text-xs text-destructive">{nudgeError}</p>}

                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <Button
                      variant="brand"
                      size="sm"
                      onClick={handleSendNudge}
                      disabled={!canNudge || nudgeCooldownActive}
                      className={cn(
                        'h-9 gap-1.5 rounded-full px-5 text-xs font-medium transition-colors',
                        nudgeSuccess && 'bg-green-600 hover:bg-green-600',
                      )}
                    >
                      {nudging ? (
                        <Spinner size="sm" />
                      ) : nudgeSuccess ? (
                        <>
                          <Check className="size-3.5" />
                          {nudgeSuccess}
                        </>
                      ) : (
                        <>
                          <Send className="size-3.5" />
                          Remind everyone
                        </>
                      )}
                    </Button>

                    {nudgeCooldownActive && !nudgeSuccess && lastNudgeDate && (
                      <span className="text-[11px] text-muted-foreground">
                        Last sent {lastNudgeDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                      </span>
                    )}
                  </div>

                  {/* Auto-nudge toggle */}
                  <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                    <div>
                      <p className="text-xs font-medium text-foreground">Automated reminders</p>
                      <p className="text-[11px] text-muted-foreground">
                        Email reminders 3 days and 1 day before deadline
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!!group.autoNudgeEnabled}
                      aria-label="Automated reminders"
                      onClick={handleToggleAutoNudge}
                      className={cn(
                        'relative h-5 w-9 shrink-0 rounded-full transition-colors',
                        group.autoNudgeEnabled ? 'bg-brand' : 'bg-muted-foreground/30',
                      )}
                    >
                      <span
                        className={cn(
                          'absolute top-0.5 block size-4 rounded-full bg-white shadow transition-transform',
                          group.autoNudgeEnabled ? 'translate-x-[18px]' : 'translate-x-0.5',
                        )}
                      />
                    </button>
                  </div>
                </div>
              )}
            </Collapsible>
          )}

          {/* Your message — the first card on the table (collapsible) */}
          {isDraftOrganizer && (
            <Collapsible
              title="Your message"
              icon={Sparkles}
              badge={coverCard ? 'Added' : undefined}
              defaultOpen={!coverCard}
            >
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                  Your personal message appears first in the carousel. Set the tone.
                </p>
                {coverCard && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleDeleteCover}
                    disabled={deletingCover}
                    className="h-7 gap-1 px-2 text-xs text-destructive hover:text-destructive"
                  >
                    {deletingCover ? <Spinner size="sm" /> : <X className="size-3" />}
                    Remove
                  </Button>
                )}
              </div>
              <textarea
                value={coverMessage}
                onChange={(e) => setCoverMessage(e.target.value)}
                placeholder={`Dear ${recipient?.recipientName ?? 'friend'}, from all of us...`}
                rows={3}
                maxLength={3000}
                className="w-full resize-none rounded-xl border border-border bg-muted/30 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-brand/40 focus:outline-none focus:ring-1 focus:ring-brand/20"
              />
              <div className="mt-3 flex items-center justify-between">
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {coverMessage.length}/3000
                </span>
                <Button
                  variant="brand"
                  size="sm"
                  onClick={handleSaveCover}
                  disabled={savingCover || !coverMessage.trim() || coverMessage.trim() === (coverCard?.messageBody ?? '')}
                  className="h-8 rounded-full px-5 text-xs"
                >
                  {savingCover ? <Spinner size="sm" /> : coverCard ? 'Update' : 'Save message'}
                </Button>
              </div>
            </Collapsible>
          )}

          {/* Deadline & access (collapsible) */}
          {isDraftOrganizer && (
            <Collapsible title="Deadline & access" icon={CalendarDays}>
              {/* Deadline */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <CalendarDays className="size-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-foreground">Submission deadline</p>
                    {!editingDeadline && (
                      <p className="text-xs text-muted-foreground">
                        {group.submissionDeadline
                          ? new Date(group.submissionDeadline).toLocaleDateString(
                              'en-US',
                              { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' },
                            )
                          : 'No deadline set'}
                      </p>
                    )}
                  </div>
                </div>
                {!editingDeadline && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditingDeadline(true)}
                    className="h-7 gap-1 px-2 text-xs text-muted-foreground"
                  >
                    <Pencil className="size-3" />
                    Edit
                  </Button>
                )}
              </div>

              {editingDeadline && (
                <div className="mt-2 flex items-center gap-2 pl-[26px]">
                  <input
                    type="date"
                    value={deadlineValue}
                    onChange={(e) => setDeadlineValue(e.target.value)}
                    aria-label="Submission deadline"
                    className="h-8 rounded-lg border border-border bg-transparent px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-border"
                  />
                  <Button
                    variant="brand"
                    size="sm"
                    onClick={handleSaveDeadline}
                    disabled={savingSettings}
                    className="h-8 rounded-full px-4 text-xs"
                  >
                    {savingSettings ? <Spinner size="sm" /> : 'Save'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingDeadline(false)
                      setDeadlineValue(
                        group.submissionDeadline
                          ? new Date(group.submissionDeadline).toISOString().split('T')[0]
                          : '',
                      )
                    }}
                    className="h-8 px-3 text-xs"
                  >
                    Cancel
                  </Button>
                </div>
              )}

              <div className="my-4 border-t border-border" />

              {/* Mode toggle */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  {group.isOpen ? (
                    <Globe className="size-4 text-muted-foreground" />
                  ) : (
                    <Lock className="size-4 text-muted-foreground" />
                  )}
                  <div>
                    <p className="text-sm text-foreground">
                      {group.isOpen ? 'Open' : 'Closed'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {group.isOpen
                        ? 'Anyone with link can contribute'
                        : 'New contributions need approval'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!!group.isOpen}
                  aria-label={group.isOpen ? 'Open contributions' : 'Closed contributions'}
                  onClick={handleToggleMode}
                  disabled={savingSettings}
                  className={cn(
                    'relative h-6 w-11 shrink-0 rounded-full transition-colors',
                    group.isOpen ? 'bg-brand' : 'bg-muted-foreground/30',
                    savingSettings && 'opacity-50',
                  )}
                >
                  <span
                    className={cn(
                      'absolute top-0.5 block size-5 rounded-full bg-white shadow transition-transform',
                      group.isOpen ? 'translate-x-[22px]' : 'translate-x-0.5',
                    )}
                  />
                </button>
              </div>
            </Collapsible>
          )}

          {/* Group gift funding (collapsible) */}
          {isOrganizer && group.giftMode === 'collective' && collectiveGift && (
            <Collapsible title="Group gift" icon={Gift} defaultOpen={false}>
              <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-3">
                {collectiveGift.imageUrl && (
                  <img
                    src={collectiveGift.imageUrl}
                    alt={collectiveGift.name}
                    className="size-12 rounded-md object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{collectiveGift.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatPrice(collectiveGift.price, 'NGN')}
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <div className="flex items-baseline justify-between">
                  <p className="text-sm font-semibold text-foreground">
                    {formatPrice(String(totalPledged), 'NGN')}
                    <span className="text-xs font-normal text-muted-foreground"> pledged</span>
                  </p>
                  {group.collectiveGiftTarget && (
                    <p className="text-xs text-muted-foreground">
                      of {formatPrice(String(group.collectiveGiftTarget), 'NGN')} target
                    </p>
                  )}
                </div>

                {group.collectiveGiftTarget && group.collectiveGiftTarget > 0 && (
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-brand transition-all duration-500"
                      style={{ width: `${Math.min(100, (totalPledged / group.collectiveGiftTarget) * 100)}%` }}
                    />
                  </div>
                )}

                {group.collectiveGiftTarget && group.collectiveGiftTarget > 0 && (
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    {Math.round((totalPledged / group.collectiveGiftTarget) * 100)}% of target
                    {totalPledged >= group.collectiveGiftTarget && (
                      <span className="ml-1 font-medium text-green-600">Target reached!</span>
                    )}
                  </p>
                )}
              </div>
            </Collapsible>
          )}

          {/* Recipient (collapsible) */}
          {recipient && (
            <Collapsible title="Recipient" icon={Users} defaultOpen={false}>
              <p className="text-sm text-foreground">{recipient.recipientName}</p>
              {recipient.email && (
                <p className="mt-1 text-xs text-muted-foreground">{recipient.email}</p>
              )}
            </Collapsible>
          )}

          {/* Contributors — the detailed roster (collapsible) */}
          <Collapsible
            title="Contributors"
            icon={Users}
            badge={contributors.length}
            defaultOpen={contributors.length === 0}
          >
            {contributors.length === 0 ? (
              <div className="flex flex-col items-center py-6 text-center">
                <div className="flex size-12 items-center justify-center rounded-full bg-muted/60">
                  <Users className="size-5 text-muted-foreground" />
                </div>
                <p className="mt-4 text-sm font-medium text-foreground">
                  No contributors yet
                </p>
                <p className="mt-1.5 max-w-xs text-xs text-muted-foreground">
                  Share the invite link to start collecting heartfelt messages
                </p>
                {isOrganizer && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCopy}
                    className="mt-4 h-8 gap-1.5 rounded-full px-4 text-xs font-medium"
                  >
                    <Copy className="size-3.5" />
                    Copy invite link
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                {contributors.map((contributor, index) => {
                  const isContributorOrganizer = contributor.userId === group.organizerId
                  const hasSubmitted = contributor.nodId !== null
                  return (
                    <div
                      key={contributor.id}
                      className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5"
                    >
                      {/* Avatar placeholder */}
                      <div className={cn(
                        'flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                        hasSubmitted ? 'bg-green-100 text-green-700' : 'bg-muted text-muted-foreground',
                      )}>
                        {contributor.contributorName.charAt(0).toUpperCase()}
                      </div>

                      {/* Name + preview */}
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-foreground">
                            {contributor.contributorName}
                          </span>
                          {isContributorOrganizer && (
                            <Badge variant="brand" shape="pill">
                              You
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {contributor.messagePreview || (hasSubmitted ? 'Message submitted' : 'Waiting for message')}
                        </p>
                        {group.giftMode === 'collective' && contributor.chipInAmount != null && contributor.chipInAmount > 0 && (
                          <p className="text-[11px] font-medium text-brand">
                            Pledged {formatPrice(String(contributor.chipInAmount), 'NGN')}
                          </p>
                        )}
                      </div>

                      {/* Status pill */}
                      <div className="shrink-0">
                        {hasSubmitted && contributor.isApproved ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-medium text-green-700">
                            <Check className="size-2.5" />
                            Done
                          </span>
                        ) : hasSubmitted && !contributor.isApproved ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                            Pending
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                            Waiting
                          </span>
                        )}
                      </div>

                      {/* Actions */}
                      {isOrganizer && (
                        <div className="flex shrink-0 items-center gap-0.5">
                          {hasSubmitted && !contributor.isApproved && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => handleApprove(contributor.id)}
                              disabled={approvingId === contributor.id}
                              title="Approve"
                            >
                              {approvingId === contributor.id ? (
                                <Spinner size="sm" />
                              ) : (
                                <ShieldCheck className="size-3.5 text-green-600" />
                              )}
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleMoveUp(index)}
                            disabled={index === 0}
                            title="Move up"
                          >
                            <ChevronUp className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleMoveDown(index)}
                            disabled={index === contributors.length - 1}
                            title="Move down"
                          >
                            <ChevronDown className="size-3.5" />
                          </Button>
                          {!isContributorOrganizer && (
                            <>
                              {confirmRemoveId === contributor.id ? (
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="destructive"
                                    size="sm"
                                    onClick={() => handleRemove(contributor.id)}
                                    disabled={removingId === contributor.id}
                                    className="h-6 rounded-full px-2.5 text-[10px]"
                                  >
                                    {removingId === contributor.id ? (
                                      <Spinner size="sm" />
                                    ) : (
                                      'Confirm'
                                    )}
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setConfirmRemoveId(null)}
                                    className="h-6 rounded-full px-2 text-[10px]"
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              ) : (
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  onClick={() => setConfirmRemoveId(contributor.id)}
                                  title="Remove"
                                >
                                  <Trash2 className="size-3.5 text-destructive" />
                                </Button>
                              )}
                            </>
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
            <div className="pt-2">
              {!confirmDelete ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDelete(true)}
                  className="gap-2 rounded-full text-xs font-medium text-muted-foreground hover:bg-destructive/5 hover:text-destructive"
                >
                  <Trash2 className="size-3.5" />
                  Delete group nod
                </Button>
              ) : (
                <div className="flex items-center gap-2">
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={handleDelete}
                    disabled={deleting}
                    className="gap-2 rounded-full text-xs font-medium"
                  >
                    {deleting ? (
                      <>
                        <Spinner size="sm" />
                        Deleting...
                      </>
                    ) : (
                      'Confirm delete'
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-full px-4 text-xs font-medium"
                  >
                    Cancel
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Save-a-seat nudge confirmation */}
      {nudgeSeat && (
        <Modal
          onClose={() => setNudgeSeat(null)}
          closeDisabled={seatNudging}
          labelledBy="nudge-seat-title"
        >
          <h3 id="nudge-seat-title" className="font-heading text-lg font-normal text-foreground">
            Save {nudgeSeat.name} a seat?
          </h3>
          <p className="mt-1.5 text-sm text-muted-foreground">
            We'll email {nudgeSeat.name} a friendly reminder to add their message.
          </p>
          {seatNudgeError && <p className="mt-3 text-xs text-destructive">{seatNudgeError}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setNudgeSeat(null)}
              disabled={seatNudging}
              className="rounded-full px-4 text-xs font-medium"
            >
              Cancel
            </Button>
            <Button
              variant="brand"
              size="sm"
              onClick={handleNudgeSeat}
              disabled={seatNudging}
              className="gap-1.5 rounded-full px-5 text-xs font-medium"
            >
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
    <div className="overflow-hidden rounded-2xl border border-border bg-white">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2.5 px-5 py-4 text-left"
      >
        {Icon && <Icon className="size-4 text-muted-foreground" />}
        <span className="flex-1 text-sm font-medium text-foreground">{title}</span>
        {badge != null && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {badge}
          </span>
        )}
        <ChevronRight className={cn('size-4 text-muted-foreground transition-transform', open && 'rotate-90')} />
      </button>
      {open && <div className="border-t border-border px-5 py-5">{children}</div>}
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      onClick={() => !closeDisabled && onClose()}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}
