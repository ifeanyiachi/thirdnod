import { color } from '@/lib/design/tokens'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { fontStack, useLoadFont } from '@/lib/hooks/use-load-fonts'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Heart,
  Share2,
  Copy as CopyIcon,
  Play,
  Pause,
  Gift,
  MessageCircle,
  Link2,
  Download,
  Check,
  Archive,
  ArchiveRestore,
} from 'lucide-react'
import { getSenderNod, getNodAttachments, toggleArchiveNod } from '@/lib/nod-view.functions'
import { getDesignDefaults, proxyImageToDataUrl, type ResolvedDefaults } from '@/lib/assets.functions'
import {
  getNodInteractions,
  toggleReaction,
  deleteNodResponse,
  type ReactionSummary,
  type NodResponse,
} from '@/lib/reactions.functions'
import { SenderGiftPanel } from '@/components/gifts/gift-share'
import { ResponseForm } from '@/components/nods/response-form'
import { DeleteCommentButton } from '@/components/pinboard/interactions'
import { Button } from '@/components/ui/app-button'
import { Spinner } from '@/components/ui/spinner'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { FALLBACK_BG_COLOR } from '@/lib/constants'
import { PHYSICAL_COPY_LABELS } from '@/lib/physical-copy'
import { chipVariants } from '@/components/ui/chip'
import type { WhatsAppProgress } from '@/lib/nod-order-state'
const FALLBACK_SWATCH_COLOR = color.paper

export const Route = createFileRoute('/_protected/nods/$nodId')({
  loader: async ({ params }) => {
    const [nod, defaults] = await Promise.all([
      getSenderNod({ data: params.nodId }),
      getDesignDefaults(),
    ])
    return { nod, defaults }
  },
  component: SenderNodDetailPage,
})

const SHARE_TEMPLATES = [
  { key: 'instagram', label: 'Instagram', width: 1080, height: 1080 },
  { key: 'whatsapp', label: 'WhatsApp Status', width: 1080, height: 1920 },
  { key: 'x', label: 'X (Twitter)', width: 1200, height: 675 },
  { key: 'linkedin', label: 'LinkedIn', width: 1200, height: 627 },
] as const

function whatsAppProgressText(progress: WhatsAppProgress, name: string, openedAt: Date | null) {
  switch (progress) {
    case 'opened':
      return `Opened by ${name} from WhatsApp${openedAt ? ` on ${new Date(openedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : ''}.`
    case 'read':
      return `Read by ${name} on WhatsApp.`
    case 'delivered':
      return `Delivered to ${name} on WhatsApp.`
    case 'sent':
      return `Sent to ${name} on WhatsApp.`
  }
}

function SenderNodDetailPage() {
  const { nod, defaults } = Route.useLoaderData()
  const navigate = useNavigate()
  const [linkCopied, setLinkCopied] = useState(false)
  const [attachmentsOpen, setAttachmentsOpen] = useState(false)
  const [downloading, setDownloading] = useState<string | null>(null)
  const [isArchived, setIsArchived] = useState(!!nod?.archivedAt)
  const [archiving, setArchiving] = useState(false)
  const nodCardRef = useRef<HTMLDivElement>(null)

  useLoadFont(nod?.font)

  if (!nod) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background">
        <h1 className="text-title-lg text-foreground">Nod not found</h1>
        <p className="mt-2 text-body text-muted-foreground">
          This nod may have been deleted or you don&apos;t have access.
        </p>
        <Button
          variant="outline"
          className="mt-6"
          onClick={() => navigate({ to: '/dashboard' })}
        >
          Go back
        </Button>
      </div>
    )
  }

  const bgStyle: React.CSSProperties = nod.background
    ? nod.background.colorHex
      ? { backgroundColor: nod.background.colorHex }
      : {
          backgroundImage: `url(${nod.background.fileUrl})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
    : resolveDefaultBg(defaults)

  const fontStyle: React.CSSProperties = nod.font
    ? { fontFamily: fontStack(nod.font) }
    : defaults.font
      ? { fontFamily: fontStack(defaults.font) }
      : {}

  const swatchStyle: React.CSSProperties = nod.swatch?.previewUrl
    ? {
        backgroundImage: `url(${nod.swatch.previewUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : resolveDefaultSwatch(defaults)

  const publishDate = nod.publishedAt
    ? new Date(nod.publishedAt).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : null

  function handleCopyLink() {
    const url = `${window.location.origin}/n/${nod!.slug ?? nod!.id}`
    navigator.clipboard.writeText(url)
    setLinkCopied(true)
    setTimeout(() => setLinkCopied(false), 2000)
  }

  async function handleDownloadPng(template: (typeof SHARE_TEMPLATES)[number]) {
    if (!nodCardRef.current || downloading) return
    setDownloading(template.key)

    try {
      const { toPng } = await import('html-to-image')
      const pr = 2
      const w = template.width
      const h = template.height
      const cw = w * pr
      const ch = h * pr

      // Collect cross-origin image URLs to proxy
      const extractUrl = (style: React.CSSProperties) => {
        const bg = style.backgroundImage as string | undefined
        if (!bg) return null
        const m = bg.match(/url\(["']?(https?:\/\/[^"')]+)["']?\)/)
        return m ? m[1] : null
      }
      const bgUrl = extractUrl(bgStyle)
      const swatchUrl = extractUrl(swatchStyle)
      const urlsToProxy = [bgUrl, swatchUrl].filter(Boolean) as string[]

      // Fetch cross-origin images as data URLs via server proxy
      const proxyResults = urlsToProxy.length > 0
        ? await proxyImageToDataUrl({ data: urlsToProxy })
        : []
      let proxyIdx = 0
      const bgDataUrl = bgUrl ? proxyResults[proxyIdx++] : null
      const swatchDataUrl = swatchUrl ? proxyResults[proxyIdx] : null

      // Helper to load an image from a data URL
      const loadImg = (src: string) =>
        new Promise<HTMLImageElement>((res, rej) => {
          const img = new Image()
          img.onload = () => res(img)
          img.onerror = rej
          img.src = src
        })

      // Create the final canvas
      const canvas = document.createElement('canvas')
      canvas.width = cw
      canvas.height = ch
      const ctx = canvas.getContext('2d')!
      ctx.scale(pr, pr)

      // 1) Draw background: solid color or image
      if (bgDataUrl) {
        const img = await loadImg(bgDataUrl)
        drawCover(ctx, img, w, h)
      } else if (bgStyle.backgroundColor) {
        ctx.fillStyle = bgStyle.backgroundColor
        ctx.fillRect(0, 0, w, h)
      } else {
        ctx.fillStyle = FALLBACK_BG_COLOR
        ctx.fillRect(0, 0, w, h)
      }

      // 2) Render the nod card DOM with html-to-image (transparent bg)
      const clone = nodCardRef.current.cloneNode(true) as HTMLElement
      clone.style.backgroundImage = 'none'
      clone.style.backgroundColor = 'transparent'
      const maxCardW = Math.min(w - 120, 560)
      clone.style.width = `${maxCardW}px`
      clone.style.maxWidth = `${maxCardW}px`
      clone.style.boxShadow = 'none'

      const wrapper = document.createElement('div')
      Object.assign(wrapper.style, {
        position: 'fixed',
        left: '-99999px',
        top: '0',
      })
      wrapper.appendChild(clone)
      document.body.appendChild(wrapper)

      const cardPng = await toPng(clone, {
        pixelRatio: pr,
        skipFonts: true,
        backgroundColor: 'rgba(0,0,0,0)',
      })
      document.body.removeChild(wrapper)

      // 3) Composite layers on canvas
      const cardImg = await loadImg(cardPng)
      const cardW = cardImg.width / pr
      const cardH = cardImg.height / pr
      const cardX = (w - cardW) / 2
      const cardY = (h - cardH) / 2
      const radius = 16

      // Draw swatch (or solid fallback) clipped to rounded card rect
      ctx.save()
      roundedRect(ctx, cardX, cardY, cardW, cardH, radius)
      ctx.clip()
      if (swatchDataUrl) {
        const swatchImg = await loadImg(swatchDataUrl)
        drawCover(ctx, swatchImg, cardW, cardH, cardX, cardY, cardW, cardH)
      } else if (swatchStyle.backgroundColor) {
        ctx.fillStyle = swatchStyle.backgroundColor
        ctx.fillRect(cardX, cardY, cardW, cardH)
      } else {
        ctx.fillStyle = FALLBACK_SWATCH_COLOR
        ctx.fillRect(cardX, cardY, cardW, cardH)
      }
      ctx.restore()

      // Draw the card text (transparent bg) on top
      ctx.drawImage(cardImg, 0, 0, cardImg.width, cardImg.height, cardX, cardY, cardW, cardH)

      const finalUrl = canvas.toDataURL('image/png')
      const link = document.createElement('a')
      link.download = `thirdnod-${template.key}-${nod!.id.slice(0, 8)}.png`
      link.href = finalUrl
      link.click()
    } catch (err) {
      console.error('PNG download failed:', err)
    } finally {
      setDownloading(null)
    }
  }

  function handleDuplicate() {
    navigate({
      to: '/nods/new',
      search: {
        draftId: undefined,
        fromCart: undefined,
        recipientName: nod!.recipientName ?? undefined,
        recipientEmail: undefined,
      },
    })
  }

  async function handleToggleArchive() {
    if (archiving) return
    setArchiving(true)
    try {
      const result = await toggleArchiveNod({ data: nod!.id })
      setIsArchived(result.archived)
    } catch {
      // revert on error
    } finally {
      setArchiving(false)
    }
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* Top bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-white px-4 py-3 md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate({ to: '/dashboard' })}
          >
            <ArrowLeft className="size-3.5" />
            <span className="max-md:sr-only">Go back</span>
          </Button>
          <h1 className="truncate text-title-sm text-foreground">
            To {nod.recipientName || 'Someone'}
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
          <button
            type="button"
            className="flex size-9 items-center justify-center rounded-full border border-border transition-colors hover:bg-muted"
          >
            <Heart className="size-4 text-foreground" />
          </button>

          {/* Share dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger
              className="relative inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-caption font-medium text-foreground transition-colors hover:bg-muted"
            >
              <Share2 className="size-3.5" />
              <span className="max-md:sr-only">Share nod</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={6} className="w-52 rounded-xl p-1">
              <DropdownMenuItem onClick={handleCopyLink}>
                {linkCopied ? <Check className="size-4" /> : <Link2 className="size-4" />}
                {linkCopied ? 'Copied!' : 'Copy public link'}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>Download as PNG</DropdownMenuLabel>
                {SHARE_TEMPLATES.map((t) => (
                  <DropdownMenuItem
                    key={t.key}
                    onClick={() => handleDownloadPng(t)}
                    disabled={!!downloading}
                  >
                    <Download className="size-4" />
                    {downloading === t.key ? 'Generating...' : t.label}
                    <span className="ml-auto text-micro text-muted-foreground">
                      {t.width}×{t.height}
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            variant="outline"
            size="sm"
            onClick={handleDuplicate}
          >
            <CopyIcon className="size-3.5" />
            <span className="max-md:sr-only">Duplicate</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleToggleArchive}
            disabled={archiving}
            title={isArchived ? 'Unarchive nod' : 'Archive nod'}
          >
            {isArchived ? (
              <ArchiveRestore className="size-3.5" />
            ) : (
              <Archive className="size-3.5" />
            )}
            <span className="max-md:sr-only">{isArchived ? 'Unarchive' : 'Archive'}</span>
          </Button>
        </div>
      </div>

      {/* Full-bleed background with centered nod card */}
      <div
        className="flex-1 overflow-auto px-8 pb-8 pt-[40px]"
        style={bgStyle}
      >
        <div
          ref={nodCardRef}
          className="mx-auto w-full max-w-lg rounded-2xl p-10 shadow-lg"
          style={{ ...swatchStyle, ...fontStyle }}
        >
          <p className="whitespace-pre-wrap break-words text-body leading-relaxed text-foreground">
            {nod.messageBody}
          </p>

          {nod.audioUrl && (
            <div className="mt-6">
              <NodAudioPlayer
                src={nod.audioUrl}
                durationSecs={nod.audioDurationSecs ?? 0}
              />
            </div>
          )}

          {publishDate && (
            <p className="mt-8 text-center text-caption text-foreground/40">
              {publishDate}
            </p>
          )}
        </div>

        {(nod.whatsAppState === 'failed' || nod.whatsAppState === 'waiting') && (
          <p className="mx-auto mt-6 w-full max-w-lg rounded-2xl bg-card p-5 text-body text-foreground shadow-sm">
            {nod.whatsAppState === 'failed'
              ? `We couldn’t message ${nod.recipientName || 'them'} on WhatsApp. Copy the link and send it to them yourself.`
              : `Waiting for ${nod.recipientName || 'them'} to reply YES on WhatsApp. They get the link then, or you can copy it and send it yourself.`}
          </p>
        )}

        {nod.whatsAppProgress && (
          <p className="mx-auto mt-6 w-full max-w-lg rounded-2xl bg-card p-5 text-body text-foreground shadow-sm">
            {whatsAppProgressText(nod.whatsAppProgress, nod.recipientName || 'them', nod.whatsAppOpenedAt)}
          </p>
        )}

        {nod.gift && <NodGift gift={nod.gift} recipientName={nod.recipientName} />}

        {/* Reactions + View gifts */}
        <NodInteractions
          nodId={nod.id}
          hasAttachments={nod.hasAttachments}
          onViewGifts={() => setAttachmentsOpen(true)}
        />
      </div>

      {/* Attachments modal */}
      <AttachmentsModal
        nodId={nod.id}
        open={attachmentsOpen}
        onClose={() => setAttachmentsOpen(false)}
      />
    </div>
  )
}

type NodGiftData = NonNullable<NonNullable<Awaited<ReturnType<typeof getSenderNod>>>['gift']>

/** What the sender bought with this nod, and what they need to pass on for it to be claimed. */
function NodGift({ gift, recipientName }: { gift: NodGiftData; recipientName: string | null }) {
  return (
    <section aria-labelledby="nod-gift" className="mx-auto mt-6 w-full max-w-lg rounded-2xl bg-card p-5 shadow-sm">
      <h2 id="nod-gift" className="text-title-sm text-foreground">
        Your gift{recipientName ? ` to ${recipientName}` : ''}
      </h2>
      <ul className="mt-3 flex flex-col gap-3">
        {gift.items.map((item) => (
          <li key={item.id} className="flex items-center gap-3">
            <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
              {item.imageUrl ? <img src={item.imageUrl} alt="" className="size-full object-cover" /> : <Gift className="size-4 text-muted-foreground" />}
            </span>
            <span className="min-w-0 flex-1 truncate text-body font-semibold text-foreground">
              {item.productName}{item.quantity > 1 ? ` × ${item.quantity}` : ''}
            </span>
          </li>
        ))}
      </ul>
      {gift.link && <SenderGiftPanel gift={gift.link} className="mt-4 p-3.5" />}
      <Link to="/shop/order/$orderId" params={{ orderId: gift.orderId }} className="mt-2 inline-flex min-h-11 items-center text-body font-semibold text-brand-strong hover:underline">
        View order
      </Link>
    </section>
  )
}

function resolveDefaultBg(defaults: ResolvedDefaults): React.CSSProperties {
  const d = defaults.background
  if (d?.colorHex) return { backgroundColor: d.colorHex }
  if (d?.fileUrl) return { backgroundImage: `url(${d.fileUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
  return { backgroundColor: FALLBACK_BG_COLOR }
}

function resolveDefaultSwatch(defaults: ResolvedDefaults): React.CSSProperties {
  const d = defaults.swatch
  if (d?.previewUrl) return { backgroundImage: `url(${d.previewUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
  return { backgroundColor: FALLBACK_SWATCH_COLOR }
}

/* ─── Canvas helpers for PNG export ──────────────────────────────────────── */

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cw: number, ch: number,
  dx = 0, dy = 0, dw = cw, dh = ch,
) {
  const scale = Math.max(dw / img.width, dh / img.height)
  const sw = dw / scale
  const sh = dh / scale
  const sx = (img.width - sw) / 2
  const sy = (img.height - sh) / 2
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

/* ─── Reactions ──────────────────────────────────────────────────────────── */

const EMOJI_OPTIONS = ['❤️', '😊', '🎉', '👏', '🙏', '😍']

function NodInteractions({
  nodId,
  hasAttachments,
  onViewGifts,
}: {
  nodId: string
  hasAttachments: boolean
  onViewGifts: () => void
}) {
  const [reactions, setReactions] = useState<ReactionSummary[]>([])
  const [responses, setResponses] = useState<NodResponse[]>([])
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [toggling, setToggling] = useState<string | null>(null)

  const loadInteractions = useCallback(async () => {
    try {
      const data = await getNodInteractions({ data: { nodId } })
      setReactions(data.reactions)
      setResponses(data.responses)
      setCurrentUserId(data.currentUserId)
    } catch {
      // interactions are non-critical
    } finally {
      setLoaded(true)
    }
  }, [nodId])

  useEffect(() => {
    loadInteractions()
  }, [loadInteractions])

  const handleToggleReaction = async (emoji: string) => {
    if (!currentUserId || toggling) return
    setToggling(emoji)

    setReactions((prev) => {
      const existing = prev.find((r) => r.emoji === emoji)
      if (existing?.userReacted) {
        const newCount = existing.count - 1
        return newCount <= 0
          ? prev.filter((r) => r.emoji !== emoji)
          : prev.map((r) => (r.emoji === emoji ? { ...r, count: newCount, userReacted: false } : r))
      }
      if (existing) {
        return prev.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1, userReacted: true } : r))
      }
      return [...prev, { emoji, count: 1, userReacted: true }]
    })

    try {
      await toggleReaction({ data: { nodId, emoji } })
    } catch {
      loadInteractions()
    } finally {
      setToggling(null)
    }
  }

  if (!loaded) return null

  return (
    <div className="mx-auto mt-6 w-full max-w-lg">
      {/* White card for reactions row + view gifts */}
      <div className="flex items-center justify-between rounded-2xl bg-white px-5 py-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {EMOJI_OPTIONS.map((emoji) => {
            const reaction = reactions.find((r) => r.emoji === emoji)
            const active = reaction?.userReacted ?? false
            const count = reaction?.count ?? 0

            return (
              <button
                key={emoji}
                type="button"
                onClick={() => handleToggleReaction(emoji)}
                disabled={!currentUserId}
                title={currentUserId ? (active ? 'Remove reaction' : 'React') : 'Sign in to react'}
                className={chipVariants({ selected: active })}
              >
                <span>{emoji}</span>
                {count > 0 && (
                  <span className="text-caption tabular-nums text-muted-foreground">{count}</span>
                )}
              </button>
            )
          })}
        </div>

        {hasAttachments && (
          <Button
            variant="outline"
            size="sm"
            onClick={onViewGifts}
          >
            <Gift className="size-3.5" />
            View gifts
          </Button>
        )}
      </div>

      {/* Responses */}
      {responses.length > 0 && (
        <div className="mt-4 space-y-3">
          <p className="flex items-center gap-1.5 text-caption font-medium text-foreground/70">
            <MessageCircle className="size-3.5" />
            {responses.length} {responses.length === 1 ? 'response' : 'responses'}
          </p>
          {responses.map((resp) => (
            <div
              key={resp.id}
              className="rounded-xl bg-white px-4 py-3 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-caption font-medium text-foreground">
                  {resp.userName ?? 'Someone'}
                </span>
                <div className="flex items-center gap-2">
                  {resp.createdAt && (
                    <span className="text-micro text-muted-foreground">
                      {new Date(resp.createdAt).toLocaleDateString()}
                    </span>
                  )}
                  {resp.canDelete && (
                    <DeleteCommentButton
                      mine={resp.isMine}
                      author={resp.userName ?? 'Someone'}
                      onDelete={async () => {
                        await deleteNodResponse({ data: { responseId: resp.id } })
                        await loadInteractions()
                      }}
                    />
                  )}
                </div>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-body text-foreground/80">
                {resp.responseBody}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Add response form */}
      {currentUserId && (
        <div className="mt-4 flex justify-center">
          <ResponseForm nodId={nodId} onSubmitted={loadInteractions} variant="pill" />
        </div>
      )}
    </div>
  )
}


/* ─── Attachments Modal ──────────────────────────────────────────────────── */

type AttachmentData = Awaited<ReturnType<typeof getNodAttachments>>

function AttachmentsModal({
  nodId,
  open,
  onClose,
}: {
  nodId: string
  open: boolean
  onClose: () => void
}) {
  const [data, setData] = useState<AttachmentData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!open) return
    setLoading(true)
    getNodAttachments({ data: nodId })
      .then(setData)
      .catch(() => setData({ giftCards: [], physicalNods: [] }))
      .finally(() => setLoading(false))
  }, [nodId, open])

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent onClose={onClose} className="bg-white">
        <DialogHeader>
          <DialogTitle>Gifts & Orders</DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="lg" className="text-brand" />
          </div>
        ) : (
          <div className="max-h-[60vh] space-y-6 overflow-y-auto">
            {/* Gift Cards */}
            {data && data.giftCards.length > 0 && (
              <div>
                <h3 className="mb-3 text-body font-medium text-muted-foreground">Gift Cards</h3>
                <div className="space-y-3">
                  {data.giftCards.map((gc) => (
                    <div
                      key={gc.id}
                      className="flex items-start gap-3 rounded-xl border border-border p-3"
                    >
                      {gc.imageUrl ? (
                        <img
                          src={gc.imageUrl}
                          alt={gc.displayName ?? gc.productName}
                          loading="lazy"
                          decoding="async"
                          className="size-12 shrink-0 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted">
                          <Gift className="size-5 text-muted-foreground" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-body font-medium text-foreground">
                          {gc.displayName ?? gc.productName}
                        </p>
                        <p className="mt-0.5 text-body text-muted-foreground">
                          {formatCurrency(gc.value, gc.currencyCode)}
                        </p>
                        <div className="mt-1.5 flex items-center gap-2">
                          <StatusBadge status={gc.status ?? 'pending'} />
                          {gc.deliveredAt && (
                            <span className="text-micro text-muted-foreground">
                              Delivered {new Date(gc.deliveredAt).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Physical Nods */}
            {data && data.physicalNods.length > 0 && (
              <div>
                <h3 className="mb-3 text-body font-medium text-muted-foreground">Physical Nod</h3>
                <div className="space-y-3">
                  {data.physicalNods.map((pn) => (
                    <div
                      key={pn.id}
                      className="rounded-xl border border-border p-3"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-body font-medium text-foreground">
                          {pn.type ? PHYSICAL_COPY_LABELS[pn.type] : 'Physical'} copy{pn.quantity > 1 && ` × ${pn.quantity}`}
                        </p>
                        <p className="text-body text-muted-foreground">
                          {formatCurrency(pn.totalPrice, pn.currencyCode)}
                        </p>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <StatusBadge status={pn.fulfillmentStatus ?? 'pending'} />
                        {pn.trackingNumber && (
                          <span className="text-micro text-muted-foreground">
                            {pn.carrier ? `${pn.carrier}: ` : ''}{pn.trackingNumber}
                          </span>
                        )}
                      </div>
                      {pn.shippedAt && (
                        <p className="mt-1 text-micro text-muted-foreground">
                          Shipped {new Date(pn.shippedAt).toLocaleDateString()}
                          {pn.deliveredAt && ` · Delivered ${new Date(pn.deliveredAt).toLocaleDateString()}`}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {data && data.giftCards.length === 0 && data.physicalNods.length === 0 && (
              <p className="py-8 text-center text-body text-muted-foreground">
                No attachments found.
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-warning-soft text-warning-strong border-warning/30',
  confirmed: 'bg-info-soft text-info-strong border-info/30',
  processing: 'bg-info-soft text-info-strong border-info/30',
  completed: 'bg-success-soft text-success-strong border-success/30',
  delivered: 'bg-success-soft text-success-strong border-success/30',
  shipped: 'bg-contributor-soft text-contributor-strong border-contributor/30',
  failed: 'bg-destructive-soft text-destructive-strong border-destructive/30',
  cancelled: 'bg-muted text-muted-foreground border-border',
  refunded: 'bg-muted text-muted-foreground border-border',
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        'rounded-full border px-2 py-0.5 text-micro font-medium capitalize',
        STATUS_STYLES[status] ?? 'bg-muted text-muted-foreground border-border',
      )}
    >
      {status}
    </span>
  )
}

function formatCurrency(value: string, currencyCode: string) {
  const num = parseFloat(value)
  if (isNaN(num)) return `${value} ${currencyCode}`
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currencyCode,
  }).format(num)
}

/* ─── Audio Player ───────────────────────────────────────────────────────── */

function NodAudioPlayer({ src, durationSecs }: { src: string; durationSecs: number }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)

  useEffect(() => {
    return () => { audioRef.current?.pause() }
  }, [])

  const toggle = () => {
    if (!audioRef.current) {
      audioRef.current = new Audio(src)
      audioRef.current.onended = () => { setPlaying(false); setCurrentTime(0) }
      audioRef.current.ontimeupdate = () => { setCurrentTime(Math.floor(audioRef.current!.currentTime)) }
    }
    if (playing) { audioRef.current.pause(); setPlaying(false) }
    else { audioRef.current.play(); setPlaying(true) }
  }

  const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`

  return (
    <div className="flex items-center gap-3 rounded-xl bg-white/80 px-4 py-3 shadow-sm backdrop-blur-sm">
      <button
        type="button"
        onClick={toggle}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-white transition-transform hover:scale-105"
      >
        {playing ? <Pause className="size-3.5" /> : <Play className="ml-0.5 size-3.5" />}
      </button>
      <div className="flex flex-1 flex-col gap-1">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
          <div
            className="h-full rounded-full bg-brand transition-all"
            style={{ width: durationSecs > 0 ? `${(currentTime / durationSecs) * 100}%` : '0%' }}
          />
        </div>
        <div className="flex justify-between">
          <span className="text-micro tabular-nums text-foreground/60">{fmt(currentTime)}</span>
          <span className="text-micro tabular-nums text-foreground/60">{fmt(durationSecs)}</span>
        </div>
      </div>
    </div>
  )
}
