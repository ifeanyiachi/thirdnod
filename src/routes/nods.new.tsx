import { useLoadFonts } from '@/lib/hooks/use-load-fonts'
import { useIsDesktop } from '@/lib/hooks/use-is-desktop'
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  Mic,
  Palette,
  Sparkles,
} from 'lucide-react'
import { FloatingChatButton } from '@/components/ai-chat/floating-chat-button'
import { useAiAgentVisibility } from '@/lib/hooks/use-ai-agent'
import { getActiveAssets } from '@/lib/assets.functions'
import { saveNod, getNod, getSuccessHeadings } from '@/lib/nods.functions'
import { uploadNodAudio } from '@/lib/upload.functions'
import { Button } from '@/components/ui/button'
import { GiftStoreModal } from '@/components/shop/gift-store-modal'
import { GiftSpace } from '@/components/nods/composer/gift-space'
import { SendRow, type SendRowGift } from '@/components/nods/composer/send-row'
import { GiftPicksPane } from '@/components/nods/composer/gift-picks-pane'
import { getSendRowGifts } from '@/lib/shop.functions'
import { DeliveryFields, deliveryEmailValid } from '@/components/nods/composer/delivery-fields'
import { VoiceNotePanel } from '@/components/nods/composer/voice-note-panel'
import { HelpMeWrite } from '@/components/nods/composer/help-me-write'
import { NodCheckout, CheckoutSummary } from '@/components/nods/nod-checkout'
import { SuccessModal } from '@/components/nods/success-modal'
import { ThemePicker, sameTheme, type CardTheme } from '@/components/nods/composer/theme-picker'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { CardEditor } from '@/components/nods/composer/card-editor'
import type { Background, Swatch, AppFont } from '@/components/nods/nod-editor.types'
import { Spinner } from '@/components/ui/spinner'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { getActiveCart, clearCart, syncNodGiftCart } from '@/lib/cart.functions'
import type { GiftItem } from '@/lib/gift-cart.types'
import {
  EMPTY_RECIPIENT,
  type RecipientDetails,
  type DeliveryAddress,
} from '@/lib/recipient.types'
import { getSession } from '@/lib/auth.functions'
import { AuthPromptDialog } from '@/components/nods/auth-prompt-dialog'
import {
  saveGuestNodDraft,
  takeGuestNodDraft,
  peekGuestNodDraft,
  clearGuestNodDraft,
  blobToDataUrl,
  type GuestNodDraft,
} from '@/lib/guest-nod-draft'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Public on purpose: guests can compose a nod and are asked to sign in only
// when they send, pay, or save (see AuthPromptDialog). Until then their draft
// autosaves to the device. Resuming a saved draft or a cart still needs an
// account up front.
export const Route = createFileRoute('/nods/new')({
  validateSearch: (search: Record<string, unknown>) => ({
    draftId: typeof search.draftId === 'string' ? search.draftId : undefined,
    fromCart: search.fromCart === true || search.fromCart === 'true' ? true : undefined,
    recipientName: typeof search.recipientName === 'string' ? search.recipientName : undefined,
    recipientEmail: typeof search.recipientEmail === 'string' ? search.recipientEmail : undefined,
    // Optional key so existing links to /nods/new needn't pass it.
    ...(search.resume === 1 || search.resume === '1' || search.resume === true ? { resume: true as const } : {}),
    // Opened from a nod's page; saveNod records it as the new nod's source.
    ...(UUID_RE.test(String(search.fromNod ?? '')) ? { fromNod: String(search.fromNod) } : {}),
  }),
  beforeLoad: async ({ location, search }) => {
    const session = await getSession()
    if (!session && (search.draftId || search.fromCart)) {
      throw redirect({ to: '/login', search: { redirect: location.href }, replace: true })
    }
    return { signedIn: !!session }
  },
  loaderDeps: ({ search }) => ({ draftId: search.draftId, fromCart: search.fromCart }),
  loader: async ({ deps, context }) => {
    const [assets, draft, cartData, successHeadings] = await Promise.all([
      getActiveAssets(),
      deps.draftId ? getNod({ data: deps.draftId }) : null,
      deps.fromCart ? getActiveCart() : null,
      getSuccessHeadings(),
    ])
    return { ...assets, draft, cartData, successHeadings, signedIn: context.signedIn }
  },
  component: NewNotePage,
})

type ComposerTool = 'voice' | 'theme' | 'help'

const TOOL_TITLES: Record<ComposerTool, string> = {
  voice: 'Voice note',
  theme: 'Theme',
  help: 'Help me write',
}

type SaveStatus = 'idle' | 'saving' | 'saved' | 'device' | 'error'

// Autosave waits this long after the last change.
const AUTOSAVE_DELAY_MS = 3000
// The Send row's suggestions refresh this long after the message stops changing.
const SEND_ROW_DELAY_MS = 1000
/** On desktop, the AI picks gifts this long after typing stops. */
const AI_SEND_ROW_DELAY_MS = 1500

function NewNotePage() {
  const { backgrounds, swatches, fonts: fontList, draft, cartData, successHeadings, defaults, signedIn: loaderSignedIn } = Route.useLoaderData()
  const { recipientName: prefillName, recipientEmail: prefillEmail, resume, fromNod } = Route.useSearch()
  // State, not the search param: the resume redirect clears the URL, and a
  // parked guest draft carries its own source.
  const [sourceNodId, setSourceNodId] = useState<string | null>(fromNod ?? null)

  const initBg = draft?.nod.customization.backgroundId
    ? backgrounds.find((b) => b.id === draft.nod.customization.backgroundId) ?? null
    : defaults.background
      ? backgrounds.find((b) => b.id === defaults.background!.id) ?? null
      : null
  const initSwatch = draft?.nod.customization.swatchId
    ? swatches.find((s) => s.id === draft.nod.customization.swatchId) ?? null
    : defaults.swatch
      ? swatches.find((s) => s.id === defaults.swatch!.id) ?? null
      : null
  const initFont = draft?.nod.customization.fontId
    ? fontList.find((f) => f.id === draft.nod.customization.fontId) ?? null
    : defaults.font
      ? fontList.find((f) => f.id === defaults.font!.id) ?? null
      : null
  // The "Default" theme preset: the admin defaults (D3).
  const defaultTheme: CardTheme = {
    background: defaults.background ? backgrounds.find((b) => b.id === defaults.background!.id) ?? null : null,
    swatch: defaults.swatch ? swatches.find((s) => s.id === defaults.swatch!.id) ?? null : null,
    font: defaults.font ? fontList.find((f) => f.id === defaults.font!.id) ?? null : null,
  }
  const initRecipient: RecipientDetails = draft?.recipient
    ? {
        recipientName: draft.recipient.recipientName ?? '',
        email: draft.recipient.email ?? '',
        sendToEmail: !!(draft.recipient.email),
        phoneNumber: draft.recipient.phoneNumber ?? '',
        isWhatsApp: false,
        instagramHandle: draft.recipient.instagramHandle ?? '',
        twitterHandle: draft.recipient.twitterHandle ?? '',
        facebookProfile: draft.recipient.facebookProfile ?? '',
        sendPhysicalCopy: draft.recipient.sendPhysicalCopy ?? false,
        physicalType: draft.recipient.physicalType ?? null,
        deliveryAddress: draft.recipient.deliveryAddress
          ? {
              address: (draft.recipient.deliveryAddress as Record<string, string>).address
                ?? (draft.recipient.deliveryAddress as Record<string, string>).streetAddress
                ?? '',
              state: (draft.recipient.deliveryAddress as Record<string, string>).state ?? '',
              country: (draft.recipient.deliveryAddress as Record<string, string>).country ?? '',
            }
          : { address: '', state: '', country: '' },
        saveAsContact: false,
      }
    : prefillName || prefillEmail
      ? {
          ...EMPTY_RECIPIENT,
          recipientName: prefillName ?? '',
          email: prefillEmail ?? '',
        }
      : EMPTY_RECIPIENT

  const [message, setMessage] = useState(draft?.nod.messageBody ?? '')
  const [selectedBg, setSelectedBg] = useState<Background | null>(initBg)
  const [selectedSwatch, setSelectedSwatch] = useState<Swatch | null>(initSwatch)
  const [selectedFont, setSelectedFont] = useState<AppFont | null>(initFont)

  // The gift shop, optionally opened straight on one product.
  const [giftStore, setGiftStore] = useState<{ initialSlug?: string } | null>(null)
  const [sendRow, setSendRow] = useState<Awaited<ReturnType<typeof getSendRowGifts>> | null>(null)
  // The gift just added from the Send row, so it can be undone.
  const [sendRowAdded, setSendRowAdded] = useState<{ id: string; name: string } | null>(null)
  // Send rows with the AI's picks, by recipient name and message.
  const [aiSendRows, setAiSendRows] = useState<Record<string, Awaited<ReturnType<typeof getSendRowGifts>>>>({})
  const [giftItems, setGiftItems] = useState<GiftItem[]>(cartData?.items ?? [])
  const [giftPaneTab, setGiftPaneTab] = useState<'recommended' | 'cart'>(
    cartData?.items?.length ? 'cart' : 'recommended',
  )
  const [hasCart] = useState(!!cartData?.cartId)
  const [recipient, setRecipient] = useState<RecipientDetails>(initRecipient)

  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(draft?.nod.audioUrl ?? null)
  const [audioDuration, setAudioDuration] = useState<number | null>(
    draft?.nod.audioDurationSecs ?? null,
  )

  const [savedNodId, setSavedNodId] = useState<string | null>(draft?.nod.id ?? null)
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [draftSavedFlash, setDraftSavedFlash] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showCheckout, setShowCheckout] = useState(false)
  const [checkoutTotals, setCheckoutTotals] = useState({ shippingCost: 0, discountAmount: 0 })
  const [successData, setSuccessData] = useState<{
    slug: string
    recipientName: string
    heading: string
    channels: string[]
    contactSaved: boolean
  } | null>(null)
  const [linkCopied, setLinkCopied] = useState(false)
  const navigate = useNavigate()

  const [chatOpen, setChatOpen] = useState(false)
  const [chatPrompt, setChatPrompt] = useState<{ key: number; text: string } | undefined>(undefined)
  // Mobile: the tool open in the bottom sheet. Desktop: the panel popover.
  const [openTool, setOpenTool] = useState<ComposerTool | null>(null)
  // Mobile: Send opens "How should [name] get it?" before sending.
  const [deliverySheetOpen, setDeliverySheetOpen] = useState(false)
  const isDesktop = useIsDesktop()

  // Guests compose freely; the server-backed actions below ask for an account.
  const [signedIn, setSignedIn] = useState(loaderSignedIn)
  const [authPromptFor, setAuthPromptFor] = useState<'send' | 'draft' | null>(null)
  // A playable URL for a voice note recorded (or restored) on this device and not uploaded yet.
  const [localAudio, setLocalAudio] = useState<{ previewUrl: string } | null>(null)
  const [restoredNotice, setRestoredNotice] = useState(false)
  // A guest's autosaved draft from an earlier visit, waiting on "Pick up where you left off?".
  const [guestOffer, setGuestOffer] = useState<GuestNodDraft | null>(null)
  // Guests get AI only if the admin turned off "Require authentication" here.
  const { visible: chatVisible, allowsGuests: aiAllowsGuests } = useAiAgentVisibility('nodCreation')
  const showHelp = signedIn || aiAllowsGuests

  const restoreGuestDraft = (parked: GuestNodDraft) => {
    setMessage(parked.message)
    setSelectedBg(backgrounds.find((b) => b.id === parked.backgroundId) ?? initBg)
    setSelectedSwatch(swatches.find((s) => s.id === parked.swatchId) ?? initSwatch)
    setSelectedFont(fontList.find((f) => f.id === parked.fontId) ?? initFont)
    setRecipient(parked.recipient)
    setGiftItems(parked.giftItems)
    setSourceNodId(parked.sourceNodId ?? null)
    if (parked.audioDataUrl) {
      void fetch(parked.audioDataUrl)
        .then((r) => r.blob())
        .then((blob) => {
          setAudioBlob(blob)
          setAudioDuration(parked.audioDuration)
          setLocalAudio({ previewUrl: URL.createObjectURL(blob) })
        })
    }
  }

  useEffect(() => {
    // Back from a sign-in that left the page: restore the parked guest draft.
    if (resume && signedIn) {
      void navigate({
        to: '/nods/new',
        search: { draftId: undefined, fromCart: undefined, recipientName: undefined, recipientEmail: undefined },
        replace: true,
      })
      const parked = takeGuestNodDraft()
      if (!parked) return
      restoreGuestDraft(parked)
      setRestoredNotice(true)
      return
    }
    // A guest coming back to a fresh composer: offer their autosaved draft.
    if (!signedIn && !draft && !cartData) {
      const parked = peekGuestNodDraft()
      if (parked && (parked.message.trim() || parked.recipient.recipientName.trim())) {
        setGuestOffer(parked)
      }
    }
  }, [])

  const handleRecipientChange = (update: Partial<RecipientDetails>) => {
    setRecipient((prev) => ({ ...prev, ...update }))
  }

  const handleAddressChange = (update: Partial<DeliveryAddress>) => {
    setRecipient((prev) => ({
      ...prev,
      deliveryAddress: { ...prev.deliveryAddress, ...update },
    }))
  }

  function handleCopyNoteLink() {
    if (!successData) return
    navigator.clipboard.writeText(`${window.location.origin}/n/${successData.slug}`)
    setLinkCopied(true)
    setTimeout(() => setLinkCopied(false), 2000)
  }

  const handleAddGiftItem = (item: GiftItem) => {
    setGiftPaneTab('cart')
    setGiftItems((prev) => {
      const existing = prev.find(
        (i) => i.productId === item.productId && i.variantId === item.variantId,
      )
      if (existing) {
        return prev.map((i) =>
          i.id === existing.id ? { ...i, quantity: i.quantity + 1 } : i,
        )
      }
      return [...prev, item]
    })
  }

  const handleRemoveGiftItem = (id: string) => {
    setGiftItems((prev) => prev.filter((i) => i.id !== id))
  }

  // Suggestions follow the message (admin keyword rules), a moment after typing stops.
  useEffect(() => {
    let current = true
    const timer = setTimeout(() => {
      getSendRowGifts({ data: { message } })
        .then((result) => { if (current) setSendRow(result) })
        .catch(() => {})
    }, sendRow ? SEND_ROW_DELAY_MS : 0)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [message])

  // The AI's picks replace that row when they arrive, while the row is on
  // screen: on desktop a moment after typing stops, on mobile when the Send
  // sheet opens. No spinner; on failure the row above simply stays.
  const aiKey = `${recipient.recipientName.trim()}
${message.trim()}`
  const wantAiSendRow =
    giftItems.length === 0 &&
    message.trim().length > 0 &&
    recipient.recipientName.trim().length > 0 &&
    (isDesktop || deliverySheetOpen)
  useEffect(() => {
    if (!wantAiSendRow || aiKey in aiSendRows) return
    const timer = setTimeout(() => {
      getSendRowGifts({ data: { message, recipientName: recipient.recipientName.trim(), ai: true } })
        .then((result) => setAiSendRows((prev) => ({ ...prev, [aiKey]: result })))
        .catch(() => {})
    }, isDesktop ? AI_SEND_ROW_DELAY_MS : 0)
    return () => clearTimeout(timer)
  }, [aiKey, wantAiSendRow])
  const shownSendRow = aiSendRows[aiKey] ?? sendRow

  const handleAddFromSendRow = (gift: SendRowGift) => {
    const id = crypto.randomUUID()
    handleAddGiftItem({
      id,
      productId: gift.id,
      productName: gift.name,
      productSlug: gift.slug,
      imageUrl: gift.imageUrl,
      currencyCode: gift.currencyCode,
      variantId: null,
      variantName: null,
      unitPrice: gift.unitPrice,
      originalPrice: gift.originalPrice,
      quantity: 1,
    })
    setSendRowAdded({ id, name: gift.name })
  }

  const openGiftStore = (initialSlug?: string) => {
    setDeliverySheetOpen(false)
    setGiftStore({ initialSlug })
  }

  useLoadFonts(fontList)

  // Every server save goes through one queue and reads the latest draft id,
  // so an autosave in flight and a Send can't create two drafts.
  const nodIdRef = useRef<string | null>(draft?.nod.id ?? null)
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve())
  // Set while publishing (and after), so a late autosave never touches a sent nod.
  const publishedRef = useRef(false)

  const persist = ({ publish, includeAudio }: { publish: boolean; includeAudio: boolean }) => {
    const run = async () => {
      let uploadedAudioUrl = audioUrl
      if (includeAudio && audioBlob && !audioUrl) {
        const formData = new FormData()
        formData.append('file', audioBlob, 'recording.webm')
        const { publicUrl } = await uploadNodAudio({ data: formData })
        uploadedAudioUrl = publicUrl
        setAudioUrl(publicUrl)
        setAudioBlob(null)
      }

      const result = await saveNod({
        data: {
          nodId: nodIdRef.current ?? undefined,
          messageBody: message,
          summary: message.trim().slice(0, 150),
          audioUrl: uploadedAudioUrl ?? undefined,
          audioDurationSecs: uploadedAudioUrl ? audioDuration ?? undefined : undefined,
          customization: {
            backgroundId: selectedBg?.id,
            swatchId: selectedSwatch?.id,
            fontId: selectedFont?.id,
          },
          recipient,
          publish,
          sourceNodId: sourceNodId ?? undefined,
        },
      })

      nodIdRef.current = result.nodId
      setSavedNodId(result.nodId)
      // It's on the server now, so the on-device copy is stale.
      clearGuestNodDraft()
      return result
    }
    const next = saveQueue.current.then(run, run)
    saveQueue.current = next.catch(() => {})
    return next
  }

  const handleSave = async (publish: boolean) => {
    setError(null)
    if (publish) {
      setPublishing(true)
      publishedRef.current = true
    } else setSaving(true)

    try {
      const result = await persist({ publish, includeAudio: true })

      if (publish) {
        if (hasCart) clearCart()
        if (giftItems.length > 0) {
          navigate({ to: '/n/$nodId', params: { nodId: result.slug ?? result.nodId } })
        } else {
          const headings = successHeadings.length > 0 ? successHeadings : ['Thank you for being kind & loving']
          const channels: string[] = []
          if (recipient.email.trim()) channels.push(`Emailed to ${recipient.email.trim()}`)
          if (recipient.sendPhysicalCopy && recipient.physicalType) {
            channels.push(`A ${recipient.physicalType} copy is on its way to ${recipient.deliveryAddress.state.trim() || recipient.deliveryAddress.country.trim()}`)
          }
          setSuccessData({
            slug: result.slug ?? result.nodId,
            recipientName: recipient.recipientName.trim(),
            heading: headings[Math.floor(Math.random() * headings.length)],
            channels,
            contactSaved: result.contactSaved,
          })
        }
      } else {
        lastAutosaveKey.current = autosaveKey
        setSaveStatus('saved')
        setDraftSavedFlash(true)
        setTimeout(() => setDraftSavedFlash(false), 2000)
      }
    } catch (err) {
      if (publish) publishedRef.current = false
      setError(err instanceof Error ? err.message : 'Failed to save nod')
    } finally {
      setSaving(false)
      setPublishing(false)
    }
  }

  const handleContinueToPayment = async () => {
    setError(null)
    setSaving(true)

    try {
      const result = await persist({ publish: false, includeAudio: true })

      await syncNodGiftCart({
        data: {
          nodId: result.nodId,
          items: giftItems.map((item) => ({
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity,
          })),
        },
      })

      setShowCheckout(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to prepare checkout')
    } finally {
      setSaving(false)
    }
  }

  const recipientName = recipient.recipientName.trim()
  const hasMessage = message.trim().length > 0
  const physicalCopyValid =
    !recipient.sendPhysicalCopy || (
      recipient.physicalType !== null &&
      recipient.deliveryAddress.address.trim().length > 0 &&
      recipient.deliveryAddress.state.trim().length > 0 &&
      recipient.deliveryAddress.country.trim().length > 0
    )

  const emailValid = deliveryEmailValid(recipient.email)
  // Name and message: enough to move on to the delivery details.
  const readyForDelivery = hasMessage && recipientName.length > 0
  const canSend = readyForDelivery && physicalCopyValid && emailValid
  const writeHint = !recipientName && !hasMessage
    ? 'Add who it’s for and a message to send'
    : !recipientName
      ? 'Add who it’s for to send'
      : !hasMessage
        ? 'Write your message to send'
        : null
  const deliveryHint = !emailValid
    ? 'Check the email address to send'
    : !physicalCopyValid
      ? 'Finish the physical copy details to send'
      : null
  const sendHint = writeHint ?? deliveryHint
  const sendLabel = giftItems.length > 0 ? 'Continue to payment' : 'Send nod'

  const handleSend = () => {
    if (giftItems.length > 0) handleContinueToPayment()
    else handleSave(true)
  }

  const runAction = (action: 'send' | 'draft') => {
    if (action === 'send') handleSend()
    else handleSave(false)
  }

  const requireAccount = (action: 'send' | 'draft') => {
    if (signedIn) runAction(action)
    else setAuthPromptFor(action)
  }

  const parkGuestDraft = async () => {
    let audioDataUrl: string | null = null
    if (audioBlob) {
      try {
        audioDataUrl = await blobToDataUrl(audioBlob)
      } catch {
        // Fall through without the voice note; saveGuestNodDraft reports it.
      }
    }
    const savedFully = saveGuestNodDraft({
      message,
      backgroundId: selectedBg?.id ?? null,
      swatchId: selectedSwatch?.id ?? null,
      fontId: selectedFont?.id ?? null,
      recipient,
      giftItems,
      audioDataUrl,
      audioDuration: audioDataUrl ? audioDuration : null,
      sourceNodId,
    })
    return savedFully && (!audioBlob || !!audioDataUrl)
  }

  // Autosave (D4). Signed in: a server draft. Guests: this device.
  const autosaveKey = JSON.stringify([
    message,
    recipient,
    selectedBg?.id,
    selectedSwatch?.id,
    selectedFont?.id,
    audioDuration,
    !!audioBlob || !!audioUrl,
    giftItems.map((i) => [i.id, i.quantity]),
  ])
  // Starts as the opening state, so just opening the composer saves nothing.
  const lastAutosaveKey = useRef(autosaveKey)

  useEffect(() => {
    if (autosaveKey === lastAutosaveKey.current) return
    if (publishedRef.current || showCheckout || successData) return
    // Don't create empty drafts: wait for a name or a real start on the message.
    if (!recipientName && message.trim().length < 10) return
    // Don't overwrite the draft a returning guest hasn't chosen about yet.
    if (!signedIn && guestOffer) return

    const timer = setTimeout(async () => {
      if (publishedRef.current) return
      if (signedIn) {
        setSaveStatus('saving')
        try {
          await persist({ publish: false, includeAudio: false })
          lastAutosaveKey.current = autosaveKey
          setSaveStatus('saved')
        } catch {
          setSaveStatus('error')
        }
      } else {
        await parkGuestDraft()
        lastAutosaveKey.current = autosaveKey
        setSaveStatus('device')
      }
    }, AUTOSAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [autosaveKey, signedIn, showCheckout, successData, guestOffer])

  const saveStatusText = {
    idle: null,
    saving: 'Saving…',
    saved: 'Saved',
    device: 'Saved on this device',
    error: 'Couldn’t save',
  }[saveStatus]

  const recipientFirstName = recipientName ? recipientName.split(/\s+/)[0] : null
  const voicePreviewUrl = audioUrl ?? localAudio?.previewUrl ?? null

  const voicePanel = (
    <VoiceNotePanel
      previewUrl={voicePreviewUrl}
      duration={audioDuration}
      recipientFirstName={recipientFirstName}
      onUse={(blob, dur) => {
        setAudioBlob(blob)
        setAudioUrl(null)
        setAudioDuration(dur)
        setLocalAudio({ previewUrl: URL.createObjectURL(blob) })
      }}
      onRemove={() => {
        setAudioBlob(null)
        setAudioUrl(null)
        setAudioDuration(null)
        setLocalAudio(null)
      }}
      onClose={() => setOpenTool(null)}
    />
  )

  const theme: CardTheme = { background: selectedBg, swatch: selectedSwatch, font: selectedFont }
  const themeLabel = sameTheme(theme, defaultTheme) ? 'Default' : 'Custom'

  const themePicker = (
    <ThemePicker
      backgrounds={backgrounds}
      swatches={swatches}
      fonts={fontList}
      theme={theme}
      defaultTheme={defaultTheme}
      onChange={(update) => {
        if ('background' in update) setSelectedBg(update.background ?? null)
        if ('swatch' in update) setSelectedSwatch(update.swatch ?? null)
        if ('font' in update) setSelectedFont(update.font ?? null)
      }}
      onDone={() => setOpenTool(null)}
    />
  )

  const helpPanel = (
    <HelpMeWrite
      message={message}
      onMessageChange={setMessage}
      onAsk={chatVisible ? (question) => {
        setOpenTool(null)
        setChatPrompt({ key: Date.now(), text: question })
        setChatOpen(true)
      } : undefined}
    />
  )

  const formatDuration = (secs: number) => `${Math.floor(secs / 60)}:${(secs % 60).toString().padStart(2, '0')}`
  const hasVoice = !!voicePreviewUrl || !!audioBlob

  const deliveryFields = (
    <DeliveryFields
      recipient={recipient}
      onChange={handleRecipientChange}
      onAddressChange={handleAddressChange}
    />
  )

  const addedFromRow = sendRowAdded && giftItems.some((i) => i.id === sendRowAdded.id) ? sendRowAdded : null
  // Shown until a gift is in; after a one-tap add, an Undo takes its place.
  const sendRowBlock = addedFromRow ? (
    <p role="status" className="flex items-center justify-between gap-2 rounded-xl bg-brand/5 px-3 py-2 text-caption text-foreground">
      <span className="flex min-w-0 items-center gap-1.5">
        <Check className="size-3.5 shrink-0 text-brand" />
        <span className="truncate">Added {addedFromRow.name}</span>
      </span>
      <button
        type="button"
        onClick={() => {
          handleRemoveGiftItem(addedFromRow.id)
          setSendRowAdded(null)
        }}
        className="shrink-0 font-medium text-brand-strong hover:underline"
      >
        Undo
      </button>
    </p>
  ) : giftItems.length === 0 && shownSendRow ? (
    <SendRow
      gifts={shownSendRow.gifts}
      recipientFirstName={recipientFirstName}
      onAdd={handleAddFromSendRow}
      onChoose={(gift) => openGiftStore(gift.slug)}
      onSeeAll={() => openGiftStore()}
    />
  ) : null

  const sendButton = (
    <Button
      variant="brand"
      onClick={() => {
        setDeliverySheetOpen(false)
        requireAccount('send')
      }}
      disabled={!canSend || saving || publishing}
      className="h-11 w-full rounded-full text-body font-semibold"
    >
      {publishing ? (
        <><Spinner size="sm" className="mr-1.5" />Sending...</>
      ) : (
        sendLabel
      )}
    </Button>
  )

  const deliveryHeading = `How ${recipientFirstName ?? 'they'} ${recipientFirstName ? 'gets' : 'get'} it`

  const tools: { value: ComposerTool; label: string; icon: typeof Mic }[] = [
    { value: 'voice', label: 'Voice', icon: Mic },
    { value: 'theme', label: 'Theme', icon: Palette },
    ...(showHelp ? [{ value: 'help' as const, label: 'Help', icon: Sparkles }] : []),
  ]

  const giftsPane = (idPrefix: string) => (
    <GiftPicksPane
      idPrefix={idPrefix}
      gifts={shownSendRow?.gifts ?? []}
      items={giftItems}
      activeTab={giftItems.length > 0 ? giftPaneTab : 'recommended'}
      onTabChange={setGiftPaneTab}
      hasMessage={message.trim().length > 0}
      recipientFirstName={recipientFirstName}
      addedProductIds={new Set(giftItems.map((i) => i.productId))}
      onAdd={handleAddFromSendRow}
      onRemove={(gift) => setGiftItems((prev) => prev.filter((i) => i.productId !== gift.id))}
      onRemoveItem={handleRemoveGiftItem}
      onChoose={(gift) => openGiftStore(gift.slug)}
      onBrowse={() => openGiftStore()}
    />
  )

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {/* Header */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-4 md:px-6">
        <div className="flex min-w-0 items-center gap-3 md:gap-4">
          <Link to={signedIn ? '/nods' : '/'}>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-full px-3.5 text-caption font-medium"
              aria-label="Go back"
            >
              <ArrowLeft className="size-3.5" />
              <span className="hidden md:inline">Go back</span>
            </Button>
          </Link>

          <h1 className="truncate text-body-lg text-foreground md:text-title-lg">
            Send a nod
            {recipientName && (
              <span className="hidden text-muted-foreground md:inline"> to {recipientName}</span>
            )}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {saveStatusText && !draftSavedFlash && (
            <span
              role="status"
              className={cn(
                'flex items-center gap-1 text-caption',
                saveStatus === 'error' ? 'text-destructive' : 'text-muted-foreground',
              )}
            >
              {(saveStatus === 'saved' || saveStatus === 'device') && <Check className="size-3.5" />}
              <span className={cn(saveStatus !== 'error' && 'sr-only sm:not-sr-only')}>{saveStatusText}</span>
            </span>
          )}
          {!showCheckout && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => requireAccount('draft')}
              disabled={saving || publishing}
              className="h-8 rounded-full px-3 text-caption font-medium md:h-9 md:px-5 md:text-body"
            >
              {saving ? (
                <><Spinner size="sm" className="mr-1.5" />Saving...</>
              ) : draftSavedFlash ? (
                <><Check className="mr-1.5 size-3.5" />Draft saved</>
              ) : (
                'Save draft'
              )}
            </Button>
          )}
        </div>
      </div>

      {restoredNotice && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-brand/5 px-4 py-2 text-body text-foreground md:px-6">
          <span>You're all set. Your nod is just as you left it, ready to send.</span>
          <button
            type="button"
            onClick={() => setRestoredNotice(false)}
            className="text-caption font-medium text-muted-foreground hover:text-foreground"
          >
            Dismiss
          </button>
        </div>
      )}

      {guestOffer && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-border bg-brand/5 px-4 py-2 text-body text-foreground md:px-6">
          <span>Pick up where you left off?</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                clearGuestNodDraft()
                setGuestOffer(null)
              }}
              className="text-caption font-medium text-muted-foreground hover:text-foreground"
            >
              Start fresh
            </button>
            <Button
              variant="brand"
              size="sm"
              className="h-7 rounded-full px-3 text-caption"
              onClick={() => {
                restoreGuestDraft(guestOffer)
                setGuestOffer(null)
              }}
            >
              Restore my draft
            </Button>
          </div>
        </div>
      )}

      {showCheckout ? (
        <div className="flex flex-1 overflow-hidden">
          <div className="flex w-full min-h-0 flex-col overflow-hidden px-4 pt-5 pb-4 md:w-[44%] md:shrink-0 md:px-8 md:pt-7">
            <NodCheckout
              nodId={savedNodId!}
              giftItems={giftItems}
              recipient={recipient}
              onBack={() => setShowCheckout(false)}
              onOrderPlaced={async (checkoutUrl) => {
                if (checkoutUrl) {
                  // The nod stays a draft through payment; the payment webhook
                  // publishes it once the payment succeeds.
                  try {
                    await persist({ publish: false, includeAudio: true })
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Failed to save nod')
                    return
                  }
                  if (hasCart) clearCart()
                  window.location.href = checkoutUrl
                } else {
                  // Fully paid with store credit: nothing to wait for.
                  handleSave(true)
                }
              }}
              onCheckoutUpdate={setCheckoutTotals}
            />
          </div>
          <div className="hidden flex-1 items-center justify-center overflow-hidden bg-muted/40 p-5 md:flex">
            <CheckoutSummary
              giftItems={giftItems}
              shippingCost={checkoutTotals.shippingCost}
              discountAmount={checkoutTotals.discountAmount}
            />
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          {/* The card */}
          <main className="min-h-0 flex-1 overflow-y-auto bg-muted/40">
            <div className="mx-auto flex max-w-[440px] flex-col items-center gap-4 px-4 py-5 md:py-10">
              <CardEditor
                recipient={recipient}
                onRecipientChange={handleRecipientChange}
                onAddressChange={handleAddressChange}
                allowLookup={signedIn}
                message={message}
                onMessageChange={setMessage}
                selectedBg={selectedBg}
                selectedSwatch={selectedSwatch}
                selectedFont={selectedFont}
                hasAudio={!!audioBlob || !!audioUrl || !!localAudio}
                audioDuration={audioDuration}
              />

              {/* Mobile tools: Voice, Theme, Help */}
              <div className="w-full md:hidden">
                <div className="flex justify-center gap-2">
                  {tools.map(({ value, label, icon: Icon }) => (
                    <button
                      key={value}
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => setOpenTool(value)}
                      className={cn(
                        'flex h-10 items-center gap-1.5 rounded-full border px-4 text-body font-medium transition-colors',
                        value === 'voice' && hasVoice
                          ? 'border-brand bg-brand/10 text-brand-strong'
                          : 'border-border bg-white text-foreground',
                      )}
                    >
                      <Icon className="size-4" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="w-full md:hidden">
                <GiftSpace
                  items={giftItems}
                  recipientFirstName={recipientFirstName}
                  fromPrice={sendRow?.fromPrice ?? null}
                  onOpenStore={() => openGiftStore()}
                  onRemove={handleRemoveGiftItem}
                />
              </div>
            </div>
          </main>

          {/* Desktop panel: right of the card, or left of it when the gifts pane shows */}
          <aside className="hidden min-h-0 w-[300px] shrink-0 flex-col border-l border-border bg-background md:flex xl:order-first xl:border-l-0 xl:border-r">
            <div className="min-h-[240px] flex-1 overflow-hidden border-b border-border xl:hidden">
              {giftsPane('medium-gifts')}
            </div>
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
              <section>
                <h2 className="text-eyebrow uppercase text-muted-foreground">
                  Theme <span className="font-normal normal-case tracking-normal">· {themeLabel}</span>
                </h2>
                <div className="mt-3">{isDesktop && themePicker}</div>
              </section>

              <section className="space-y-3">
                <h2 className="text-eyebrow uppercase text-muted-foreground">Add to it</h2>
                {isDesktop && (
                  <ToolPopover
                    open={openTool === 'voice'}
                    onOpenChange={(open) => setOpenTool(open ? 'voice' : null)}
                    icon={Mic}
                    label={hasVoice ? `Voice note${audioDuration ? ` · ${formatDuration(audioDuration)}` : ''}` : 'Record a voice note'}
                    title={TOOL_TITLES.voice}
                  >
                    {voicePanel}
                  </ToolPopover>
                )}
                {isDesktop && showHelp && (
                  <ToolPopover
                    open={openTool === 'help'}
                    onOpenChange={(open) => setOpenTool(open ? 'help' : null)}
                    icon={Sparkles}
                    label="Help me write"
                    title={TOOL_TITLES.help}
                  >
                    {helpPanel}
                  </ToolPopover>
                )}
              </section>

              <section>
                <h2 className="text-eyebrow uppercase text-muted-foreground">{deliveryHeading}</h2>
                <div className="mt-3">{isDesktop && deliveryFields}</div>
              </section>
            </div>
            <div className="shrink-0 space-y-2 border-t border-border px-5 py-4">
              {readyForDelivery && sendRowBlock && <div className="xl:hidden">{sendRowBlock}</div>}
              {error && <p role="alert" className="text-caption text-destructive">{error}</p>}
              {sendHint && <p className="text-caption text-muted-foreground">{sendHint}</p>}
              {sendButton}
            </div>
          </aside>

          {/* Wide screens: the gifts pane */}
          <aside aria-label="Gifts" className="hidden w-[340px] shrink-0 flex-col border-l border-border bg-background xl:flex">
            {giftsPane('wide-gifts')}
          </aside>
        </div>
      )}

      {/* Mobile Send */}
      {!showCheckout && (
        <div className="shrink-0 space-y-2 border-t border-border bg-background px-4 py-3 md:hidden">
          {error && <p role="alert" className="text-caption text-destructive">{error}</p>}
          {writeHint && <p className="text-center text-caption text-muted-foreground">{writeHint}</p>}
          <Button
            variant="brand"
            onClick={() => setDeliverySheetOpen(true)}
            disabled={!readyForDelivery || saving || publishing}
            aria-haspopup="dialog"
            className="h-11 w-full rounded-full text-body font-semibold"
          >
            {publishing ? (
              <><Spinner size="sm" className="mr-1.5" />Sending...</>
            ) : recipientFirstName ? `Send to ${recipientFirstName}` : 'Send'}
          </Button>
        </div>
      )}

      <Sheet open={openTool !== null && !isDesktop} onOpenChange={(open) => { if (!open) setOpenTool(null) }}>
        <SheetContent side="bottom" onClose={() => setOpenTool(null)}>
          <SheetHeader>
            <SheetTitle className="text-title">
              {openTool && TOOL_TITLES[openTool]}
              {openTool === 'theme' && <span className="font-sans text-body text-muted-foreground"> · {themeLabel}</span>}
            </SheetTitle>
          </SheetHeader>
          <div className="flex min-h-0 flex-col overflow-y-auto px-5 pb-5 pt-1">
            {openTool === 'voice' && voicePanel}
            {openTool === 'theme' && themePicker}
            {openTool === 'help' && showHelp && helpPanel}
          </div>
        </SheetContent>
      </Sheet>

      {giftStore && (
        <GiftStoreModal
          layout="drawer"
          initialSlug={giftStore.initialSlug}
          recipientFirstName={recipientFirstName}
          onClose={() => setGiftStore(null)}
          onAddItem={handleAddGiftItem}
          giftItems={giftItems}
        />
      )}

      <Sheet open={deliverySheetOpen && !isDesktop} onOpenChange={setDeliverySheetOpen}>
        <SheetContent side="bottom" onClose={() => setDeliverySheetOpen(false)}>
          <SheetHeader>
            <SheetTitle className="text-title">
              How should {recipientFirstName ?? 'they'} get it?
            </SheetTitle>
          </SheetHeader>
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pb-5 pt-1">
            {deliveryFields}
            {sendRowBlock}
            {deliveryHint && <p className="text-center text-caption text-muted-foreground">{deliveryHint}</p>}
            {sendButton}
          </div>
        </SheetContent>
      </Sheet>

      {successData && (
        <SuccessModal
          heading={successData.heading}
          recipientName={successData.recipientName}
          channels={successData.channels}
          contactSaved={successData.contactSaved}
          noteUrl={`${typeof window !== 'undefined' ? window.location.origin : ''}/n/${successData.slug}`}
          linkCopied={linkCopied}
          onCopyLink={handleCopyNoteLink}
          onSendAnother={() => { window.location.href = '/nods/new' }}
          onGoHome={() => navigate({ to: '/dashboard' })}
        />
      )}

      <AuthPromptDialog
        open={authPromptFor !== null}
        onOpenChange={(open) => { if (!open) setAuthPromptFor(null) }}
        verb={authPromptFor === 'draft' ? 'save' : 'send'}
        resumeUrl="/nods/new?resume=1"
        onBeforeSignUp={parkGuestDraft}
        onSignedIn={() => {
          const action = authPromptFor
          setSignedIn(true)
          setAuthPromptFor(null)
          if (action) runAction(action)
        }}
      />

      <FloatingChatButton
        placement="nodCreation"
        signedIn={signedIn}
        open={chatOpen}
        onOpenChange={setChatOpen}
        nodContext={{
          message,
          recipientName: recipient.recipientName,
          giftItems,
        }}
        onApplyMessage={setMessage}
        onAddGiftItem={handleAddGiftItem}
        hideLauncher
        prompt={chatPrompt}
      />
    </div>
  )
}

/** A row in the desktop panel that opens one of the composer tools beside it. */
function ToolPopover({
  open,
  onOpenChange,
  icon: Icon,
  label,
  title,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  icon: typeof Mic
  label: string
  title: string
  children: React.ReactNode
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className="flex w-full items-center gap-2.5 rounded-xl border border-border bg-white px-3 py-2.5 text-left text-body font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Icon className="size-4 text-brand" />
            {label}
          </button>
        }
      />
      <PopoverContent
        side="left"
        align="start"
        sideOffset={12}
        className="w-[340px] rounded-2xl border border-border/60 bg-background p-5 shadow-xl ring-0"
      >
        <p className="mb-3 text-title-sm text-foreground">{title}</p>
        {children}
      </PopoverContent>
    </Popover>
  )
}
