import { useLoadFonts } from '@/lib/hooks/use-load-fonts'
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  Sparkles,
} from 'lucide-react'
import { FloatingChatButton } from '@/components/ai-chat/floating-chat-button'
import { useAiAgentVisibility } from '@/lib/hooks/use-ai-agent'
import { getActiveAssets } from '@/lib/assets.functions'
import { saveNod, getNod, getSuccessHeadings } from '@/lib/nods.functions'
import { uploadNodAudio } from '@/lib/upload.functions'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { GiftStoreModal } from '@/components/shop/gift-store-modal'
import { GiftTab } from '@/components/shop/gift-tab'
import { RecipientTab } from '@/components/nods/recipient-tab'
import { AudioRecorder } from '@/components/nods/audio-recorder'
import { HuggingHeartIllustration } from '@/components/nods/illustrations'
import { NodCheckout, CheckoutSummary } from '@/components/nods/nod-checkout'
import { SuccessModal } from '@/components/nods/success-modal'
import { CardPreview } from '@/components/nods/card-preview'
import type { Background, Swatch, AppFont } from '@/components/nods/nod-editor.types'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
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
import { enhanceMessage } from '@/lib/ai-agent.functions'
import { getSession } from '@/lib/auth.functions'
import { AuthPromptDialog } from '@/components/nods/auth-prompt-dialog'
import { saveGuestNodDraft, takeGuestNodDraft, blobToDataUrl } from '@/lib/guest-nod-draft'

// Public on purpose: guests can compose a nod and are asked to sign up or sign
// in only when they send, pay, or save (see AuthPromptDialog). Resuming a
// saved draft or a cart still needs an account up front.
export const Route = createFileRoute('/nods/new')({
  validateSearch: (search: Record<string, unknown>) => ({
    draftId: typeof search.draftId === 'string' ? search.draftId : undefined,
    fromCart: search.fromCart === true || search.fromCart === 'true' ? true : undefined,
    recipientName: typeof search.recipientName === 'string' ? search.recipientName : undefined,
    recipientEmail: typeof search.recipientEmail === 'string' ? search.recipientEmail : undefined,
    // Optional key so existing links to /nods/new needn't pass it.
    ...(search.resume === 1 || search.resume === '1' || search.resume === true ? { resume: true as const } : {}),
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

type NoteTab = 'message' | 'recipient' | 'gift'

const NOTE_TABS: { label: string; value: NoteTab }[] = [
  { label: 'Your message', value: 'message' },
  { label: 'Recipient details', value: 'recipient' },
  { label: 'Add a gift', value: 'gift' },
]

function NewNotePage() {
  const { backgrounds, swatches, fonts: fontList, draft, cartData, successHeadings, defaults, signedIn: loaderSignedIn } = Route.useLoaderData()
  const { recipientName: prefillName, recipientEmail: prefillEmail, resume } = Route.useSearch()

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

  const [activeTab, setActiveTab] = useState<NoteTab>(
    cartData?.items?.length ? 'gift' : 'message',
  )
  const [message, setMessage] = useState(draft?.nod.messageBody ?? '')
  const [selectedBg, setSelectedBg] = useState<Background | null>(initBg)
  const [selectedSwatch, setSelectedSwatch] = useState<Swatch | null>(initSwatch)
  const [selectedFont, setSelectedFont] = useState<AppFont | null>(initFont)

  const [giftStoreOpen, setGiftStoreOpen] = useState(false)
  const [giftItems, setGiftItems] = useState<GiftItem[]>(cartData?.items ?? [])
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
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmSendOpen, setConfirmSendOpen] = useState(false)
  const [showCheckout, setShowCheckout] = useState(false)
  const [checkoutTotals, setCheckoutTotals] = useState({ shippingCost: 0, discountAmount: 0 })
  const [successData, setSuccessData] = useState<{ slug: string; recipientName: string; heading: string } | null>(null)
  const [linkCopied, setLinkCopied] = useState(false)
  const navigate = useNavigate()
  const skipPostPublishNav = useRef(false)

  const [chatOpen, setChatOpen] = useState(false)

  // Guests compose freely; the server-backed actions below ask for an account.
  const [signedIn, setSignedIn] = useState(loaderSignedIn)
  const [authPromptFor, setAuthPromptFor] = useState<'send' | 'draft' | null>(null)
  const [restoredAudio, setRestoredAudio] = useState<{ previewUrl: string } | null>(null)
  const [restoredNotice, setRestoredNotice] = useState(false)
  // Guests get AI only if the admin turned off "Require authentication" here.
  const { allowsGuests: aiAllowsGuests } = useAiAgentVisibility('nodCreation')

  // Back from the sign-up verification link: restore the parked guest draft.
  useEffect(() => {
    if (!resume || !signedIn) return
    void navigate({
      to: '/nods/new',
      search: { draftId: undefined, fromCart: undefined, recipientName: undefined, recipientEmail: undefined },
      replace: true,
    })
    const parked = takeGuestNodDraft()
    if (!parked) return
    setMessage(parked.message)
    setSelectedBg(backgrounds.find((b) => b.id === parked.backgroundId) ?? initBg)
    setSelectedSwatch(swatches.find((s) => s.id === parked.swatchId) ?? initSwatch)
    setSelectedFont(fontList.find((f) => f.id === parked.fontId) ?? initFont)
    setRecipient(parked.recipient)
    setGiftItems(parked.giftItems)
    setRestoredNotice(true)
    if (parked.audioDataUrl) {
      void fetch(parked.audioDataUrl)
        .then((r) => r.blob())
        .then((blob) => {
          setAudioBlob(blob)
          setAudioDuration(parked.audioDuration)
          setRestoredAudio({ previewUrl: URL.createObjectURL(blob) })
        })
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

  const handleUpdateGiftItemQuantity = (id: string, quantity: number) => {
    if (quantity <= 0) {
      setGiftItems((prev) => prev.filter((i) => i.id !== id))
      return
    }
    setGiftItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, quantity } : i)),
    )
  }

  useLoadFonts(fontList)

  const handleSave = async (publish: boolean) => {
    setError(null)
    if (publish) setPublishing(true)
    else setSaving(true)

    try {
      let uploadedAudioUrl = audioUrl
      if (audioBlob && !audioUrl) {
        const formData = new FormData()
        formData.append('file', audioBlob, 'recording.webm')
        const { publicUrl } = await uploadNodAudio({ data: formData })
        uploadedAudioUrl = publicUrl
        setAudioUrl(publicUrl)
        setAudioBlob(null)
      }

      const result = await saveNod({
        data: {
          nodId: savedNodId ?? undefined,
          messageBody: message,
          summary: message.trim().slice(0, 150),
          audioUrl: uploadedAudioUrl ?? undefined,
          audioDurationSecs: audioDuration ?? undefined,
          customization: {
            backgroundId: selectedBg?.id,
            swatchId: selectedSwatch?.id,
            fontId: selectedFont?.id,
          },
          recipient,
          publish,
        },
      })

      setSavedNodId(result.nodId)

      if (publish) {
        if (hasCart) clearCart()
        if (skipPostPublishNav.current) return
        if (giftItems.length > 0) {
          navigate({ to: '/n/$nodId', params: { nodId: result.slug ?? result.nodId } })
        } else {
          const headings = successHeadings.length > 0 ? successHeadings : ['Thank you for being kind & loving']
          setSuccessData({
            slug: result.slug ?? result.nodId,
            recipientName: recipient.recipientName.trim(),
            heading: headings[Math.floor(Math.random() * headings.length)],
          })
        }
      } else {
        setSavedAt(new Date())
      }
    } catch (err) {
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
      let uploadedAudioUrl = audioUrl
      if (audioBlob && !audioUrl) {
        const formData = new FormData()
        formData.append('file', audioBlob, 'recording.webm')
        const { publicUrl } = await uploadNodAudio({ data: formData })
        uploadedAudioUrl = publicUrl
        setAudioUrl(publicUrl)
        setAudioBlob(null)
      }

      const result = await saveNod({
        data: {
          nodId: savedNodId ?? undefined,
          messageBody: message,
          summary: message.trim().slice(0, 150),
          audioUrl: uploadedAudioUrl ?? undefined,
          audioDurationSecs: audioDuration ?? undefined,
          customization: {
            backgroundId: selectedBg?.id,
            swatchId: selectedSwatch?.id,
            fontId: selectedFont?.id,
          },
          recipient,
          publish: false,
        },
      })

      setSavedNodId(result.nodId)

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

  const recipientValid =
    recipient.recipientName.trim().length > 0 &&
    (!recipient.sendPhysicalCopy || (
      recipient.physicalType !== null &&
      recipient.deliveryAddress.address.trim().length > 0 &&
      recipient.deliveryAddress.state.trim().length > 0 &&
      recipient.deliveryAddress.country.trim().length > 0
    ))

  const canSend = message.trim().length > 0 && recipientValid

  const handleSend = () => {
    if (giftItems.length > 0) {
      handleContinueToPayment()
    } else {
      setConfirmSendOpen(true)
    }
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
    })
    return savedFully && (!audioBlob || !!audioDataUrl)
  }

  const [mobileView, setMobileView] = useState<'form' | 'preview'>('form')

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* Sub-header */}
      <div className="flex shrink-0 flex-col border-b border-border px-4 py-2 md:h-14 md:flex-row md:items-center md:justify-between md:px-6 md:py-0">
        <div className="flex items-center gap-3 md:gap-4">
          <Link to={signedIn ? '/nods' : '/'}>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-full px-3.5 text-xs font-medium"
            >
              <ArrowLeft className="size-3.5" />
              <span className="hidden md:inline">Go back</span>
            </Button>
          </Link>

          <h1 className="font-heading text-base font-normal tracking-tight text-foreground md:text-2xl">
            Send a new nod
            {recipient.recipientName.trim() && (
              <span className="hidden text-muted-foreground md:inline"> to {recipient.recipientName.trim()}</span>
            )}
          </h1>
        </div>

        <div className="mt-2 flex items-center gap-2 md:mt-0">
          {error && (
            <span className="text-xs text-destructive">{error}</span>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => requireAccount('draft')}
            disabled={saving || publishing}
            className="h-8 rounded-full px-3 text-xs font-medium md:h-9 md:px-5 md:text-sm"
          >
            {saving ? (
              <><Spinner size="sm" className="mr-1.5" />Saving...</>
            ) : savedAt ? (
              <><Check className="mr-1.5 size-3.5" />Saved</>
            ) : (
              'Save draft'
            )}
          </Button>
          {!showCheckout && (
            <Button
              variant={canSend ? 'brand' : 'outline'}
              size="sm"
              onClick={() => requireAccount('send')}
              disabled={!canSend || saving || publishing}
              className={cn(
                'h-8 rounded-full px-3 text-xs font-medium md:h-9 md:px-5 md:text-sm',
                (!canSend || publishing) && 'cursor-default opacity-60',
              )}
            >
              {publishing ? (
                <><Spinner size="sm" className="mr-1.5" />Sending...</>
              ) : giftItems.length > 0 ? (
                'Continue to payment'
              ) : (
                'Send now'
              )}
            </Button>
          )}
        </div>
      </div>

      {restoredNotice && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-brand/5 px-4 py-2 text-sm text-foreground md:px-6">
          <span>You're all set. Your nod is just as you left it, ready to send.</span>
          <button
            type="button"
            onClick={() => setRestoredNotice(false)}
            className="text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mobile form/preview toggle */}
      <div className="flex shrink-0 items-center gap-1 border-b border-border bg-muted/30 px-4 py-1.5 md:hidden">
        <button
          type="button"
          onClick={() => setMobileView('form')}
          className={cn(
            'rounded-full px-4 py-1.5 text-xs font-medium transition-colors',
            mobileView === 'form'
              ? 'bg-white text-foreground shadow-sm'
              : 'text-muted-foreground',
          )}
        >
          Form
        </button>
        <button
          type="button"
          onClick={() => setMobileView('preview')}
          className={cn(
            'rounded-full px-4 py-1.5 text-xs font-medium transition-colors',
            mobileView === 'preview'
              ? 'bg-white text-foreground shadow-sm'
              : 'text-muted-foreground',
          )}
        >
          Preview
        </button>
      </div>

      {/* Two-column layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left pane — form or checkout */}
        <div className={cn(
          'flex w-full min-h-0 flex-col overflow-hidden px-4 pt-5 pb-4 md:w-[44%] md:shrink-0 md:px-8 md:pt-7',
          mobileView === 'preview' && 'hidden md:flex',
        )}>
          {showCheckout ? (
            <NodCheckout
              nodId={savedNodId!}
              giftItems={giftItems}
              recipient={recipient}
              onBack={() => setShowCheckout(false)}
              onOrderPlaced={async (checkoutUrl) => {
                if (checkoutUrl) {
                  skipPostPublishNav.current = true
                  await handleSave(true)
                  window.location.href = checkoutUrl
                } else {
                  handleSave(true)
                }
              }}
              onCheckoutUpdate={setCheckoutTotals}
            />
          ) : (
            <>
              <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as NoteTab)} className="flex min-h-0 flex-1 flex-col">
                <TabsList variant="pill" className="shrink-0 self-start">
                  {NOTE_TABS.map((tab) => (
                    <TabsTrigger key={tab.value} value={tab.value}>
                      {tab.label}
                    </TabsTrigger>
                  ))}
                </TabsList>

                <TabsContent value="message" className="flex min-h-0 flex-1 flex-col">
                  <div className="flex-1 overflow-y-auto">
                    <MessageTab
                      message={message}
                      onMessageChange={setMessage}
                    />
                  </div>

                  <div className="shrink-0 space-y-3 pt-3">
                    {(signedIn || aiAllowsGuests) && <div className="flex items-center gap-3">
                      <EnhanceMessage
                        message={message}
                        onEnhanced={setMessage}
                      />
                      <button
                        type="button"
                        onClick={() => setChatOpen(true)}
                        className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-brand"
                      >
                        <Sparkles className="size-3.5" />
                        AI assist
                      </button>
                    </div>}
                    <AudioRecorder
                      key={restoredAudio?.previewUrl}
                      audioUrl={audioUrl ?? restoredAudio?.previewUrl ?? null}
                      audioDuration={audioDuration}
                      onRecorded={(blob, dur) => {
                        setAudioBlob(blob)
                        setAudioUrl(null)
                        setAudioDuration(dur)
                        setRestoredAudio(null)
                      }}
                      onClear={() => {
                        setAudioBlob(null)
                        setAudioUrl(null)
                        setAudioDuration(null)
                        setRestoredAudio(null)
                      }}
                    />
                  </div>
                </TabsContent>

                <TabsContent value="recipient" className="min-h-0 flex-1 overflow-y-auto">
                  <RecipientTab
                    allowLookup={signedIn}
                    recipient={recipient}
                    onChange={handleRecipientChange}
                    onAddressChange={handleAddressChange}
                  />
                </TabsContent>
                <TabsContent value="gift" className="min-h-0 flex-1 overflow-y-auto">
                  <GiftTab
                    items={giftItems}
                    onBrowse={() => setGiftStoreOpen(true)}
                    onRemoveItem={handleRemoveGiftItem}
                    onUpdateQuantity={handleUpdateGiftItemQuantity}
                  />
                </TabsContent>
              </Tabs>
              {giftStoreOpen && (
                <GiftStoreModal
                  onClose={() => setGiftStoreOpen(false)}
                  onAddItem={handleAddGiftItem}
                  giftItems={giftItems}
                />
              )}
            </>
          )}

          <Dialog open={confirmSendOpen} onOpenChange={setConfirmSendOpen}>
            <DialogContent className="bg-white p-8 text-center">
              <HuggingHeartIllustration size="sm" />
              <DialogHeader>
                <DialogTitle className="mt-4 text-center">
                  Send without a gift?
                </DialogTitle>
                <DialogDescription className="mt-2 text-center">
                  You haven't added any gifts to your nod. You can still send it as a heartfelt message.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="mt-6 flex gap-3">
                <Button
                  variant="outline"
                  className="flex-1 rounded-full"
                  onClick={() => setConfirmSendOpen(false)}
                >
                  Add a gift
                </Button>
                <Button
                  variant="brand"
                  className="flex-1 rounded-full"
                  onClick={() => {
                    setConfirmSendOpen(false)
                    handleSave(true)
                  }}
                >
                  Send anyway
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {successData && (
            <SuccessModal
              heading={successData.heading}
              recipientName={successData.recipientName}
              noteUrl={`${typeof window !== 'undefined' ? window.location.origin : ''}/n/${successData.slug}`}
              linkCopied={linkCopied}
              onCopyLink={handleCopyNoteLink}
              onSendAnother={() => { window.location.href = '/nods/new' }}
              onGoHome={() => navigate({ to: '/dashboard' })}
            />
          )}
        </div>

        {/* Right pane — live preview or checkout summary */}
        <div className={cn(
          'flex flex-1 items-center justify-center overflow-hidden bg-muted/40 p-4 md:p-5',
          mobileView === 'form' && 'hidden md:flex',
        )}>
          {showCheckout ? (
            <CheckoutSummary
              giftItems={giftItems}
              shippingCost={checkoutTotals.shippingCost}
              discountAmount={checkoutTotals.discountAmount}
            />
          ) : (
          <CardPreview
            message={message}
            backgrounds={backgrounds}
            swatches={swatches}
            fonts={fontList}
            selectedBg={selectedBg}
            selectedSwatch={selectedSwatch}
            selectedFont={selectedFont}
            onBgChange={setSelectedBg}
            onSwatchChange={setSelectedSwatch}
            onFontChange={setSelectedFont}
            audioUrl={audioUrl}
            audioDuration={audioDuration}
            hasAudioBlob={!!audioBlob}
            emptyIllustration
          />
          )}
        </div>
      </div>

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
        onApplyMessage={(text) => {
          setMessage(text)
          setActiveTab('message')
        }}
        onAddGiftItem={handleAddGiftItem}
      />
    </div>
  )
}

/* ─── Message Tab ─────────────────────────────────────────────────────────── */

const ENHANCE_TONES = [
  { value: 'warm', label: 'Warm', emoji: '🤗' },
  { value: 'professional', label: 'Professional', emoji: '💼' },
  { value: 'playful', label: 'Playful', emoji: '🎉' },
  { value: 'poetic', label: 'Poetic', emoji: '🌙' },
  { value: 'heartfelt', label: 'Heartfelt', emoji: '💖' },
  { value: 'concise', label: 'Concise', emoji: '✂️' },
] as const

function MessageTab({
  message,
  onMessageChange,
}: {
  message: string
  onMessageChange: (v: string) => void
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.max(320, el.scrollHeight) + 'px'
  }, [message])

  return (
    <div className="pt-8">
      <div className="flex items-baseline justify-between">
        <label className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          Message
        </label>
        <span
          className={cn(
            'text-[11px] tabular-nums transition-colors',
            message.length > 2700
              ? 'text-amber-600'
              : 'text-muted-foreground',
            message.length === 0 && 'invisible',
          )}
        >
          {message.length.toLocaleString()} / 3,000
        </span>
      </div>
      <textarea
        ref={textareaRef}
        value={message}
        onChange={(e) => onMessageChange(e.target.value)}
        maxLength={3000}
        placeholder={"What do you want to say?\nWhat made you think of them?\nWhat do you wish you said sooner?"}
        className="mt-1 w-full resize-none bg-transparent text-[15px] leading-relaxed text-foreground placeholder:text-muted-foreground/30 focus:outline-none"
      />
    </div>
  )
}

function EnhanceMessage({ message, onEnhanced }: { message: string; onEnhanced: (text: string) => void }) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isEmpty = !message.trim()

  const handleToneSelect = async (tone: string) => {
    setOpen(false)
    setLoading(true)
    setError(null)
    try {
      const result = await enhanceMessage({ data: { message: message.trim(), tone } })
      if (result.enhanced) {
        onEnhanced(result.enhanced)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enhancement failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              disabled={isEmpty || loading}
              className={cn(
                'flex items-center gap-1.5 text-sm transition-colors',
                isEmpty || loading
                  ? 'cursor-not-allowed text-muted-foreground/40'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              title={isEmpty ? 'Write a message first' : undefined}
            >
              {loading ? (
                <>
                  <Spinner className="size-3.5" />
                  Enhancing...
                </>
              ) : (
                <>
                  <span className={isEmpty ? 'text-muted-foreground/40' : 'text-brand'}>✦</span>
                  Enhance this message
                </>
              )}
            </button>
          }
        />
        <PopoverContent
          side="top"
          align="start"
          sideOffset={8}
          className="w-64 rounded-xl border border-border/60 bg-background p-3 shadow-lg ring-0"
        >
          <p className="mb-2.5 text-xs font-medium text-muted-foreground">Choose a tone</p>
          <div className="grid grid-cols-2 gap-1.5">
            {ENHANCE_TONES.map((tone) => (
              <button
                key={tone.value}
                type="button"
                onClick={() => handleToneSelect(tone.value)}
                className="flex items-center gap-2 rounded-lg border border-border/40 px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:border-brand/30 hover:bg-brand/5 hover:text-foreground"
              >
                <span>{tone.emoji}</span>
                {tone.label}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>

      {error && (
        <p className="mt-1 text-xs text-destructive">{error}</p>
      )}
    </div>
  )
}

