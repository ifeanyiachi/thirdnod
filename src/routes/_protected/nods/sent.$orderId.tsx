import { useEffect, useState } from 'react'
import { createFileRoute, notFound, redirect, useRouter } from '@tanstack/react-router'
import { Button } from '@/components/ui/app-button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cardBackgroundStyle, cardPaperStyle } from '@/components/nods/card-styles'
import { SendingBird } from '@/components/nods/illustrations'
import { SuccessModal } from '@/components/nods/success-modal'
import { paperInk } from '@/components/pinboard/design'
import { getNodOrder } from '@/lib/nod-order.functions'
import { cn } from '@/lib/utils'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const POLL_MS = 2500
/** After this long, say it's slow and let the sender leave. */
const SLOW_AFTER_MS = 45_000

// Where the payment provider sends the sender back to. The payment is confirmed by its
// webhook, which can land after they do, so this waits for it.
export const Route = createFileRoute('/_protected/nods/sent/$orderId')({
  loader: async ({ params }) => {
    if (!UUID_RE.test(params.orderId)) throw notFound()
    const order = await getNodOrder({ data: params.orderId })
    if (!order) throw notFound()
    if (order.state === 'failed') {
      throw redirect({
        to: '/nods/new',
        search: { draftId: order.nodId, fromCart: undefined, recipientName: undefined, recipientEmail: undefined, payment: 'cancelled' },
        replace: true,
      })
    }
    return order
  },
  component: NodSentPage,
})

function NodSentPage() {
  const order = Route.useLoaderData()
  const { orderId } = Route.useParams()
  const router = useRouter()
  const [slow, setSlow] = useState(false)
  const confirming = order.state === 'confirming'
  // The nod is out a moment before its email's result is recorded.
  const emailing = !confirming && order.email !== '' && order.emailState === 'sending'

  useEffect(() => {
    if (!confirming && !emailing) return
    const poll = setInterval(() => void router.invalidate(), POLL_MS)
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS)
    return () => {
      clearInterval(poll)
      clearTimeout(timer)
    }
  }, [confirming, emailing, router])

  const goHome = () => { window.location.href = '/dashboard' }

  return (
    <main className="h-dvh overflow-hidden bg-muted/40">
      {/* The nod as the sender left it, behind the dialog. */}
      <div aria-hidden="true">
        <p className="flex h-14 items-center border-b border-border bg-background px-4 text-body-lg text-foreground md:px-6 md:text-title-lg">
          Send a nod
        </p>
        <div className="mx-auto max-w-[440px] px-4 pt-5 md:pt-10">
          <p className="border-b border-border py-2 text-title text-foreground">{order.recipientName}</p>
          <div className="mt-3 rounded-2xl p-4" style={cardBackgroundStyle(order.theme.background)}>
            <p
              className={cn('h-80 overflow-hidden whitespace-pre-wrap break-words rounded-lg p-8 text-body-lg', !order.theme.swatch && 'bg-paper')}
              style={{ ...cardPaperStyle(order.theme.swatch, order.theme.font), color: paperInk(order.theme.swatch).ink }}
            >
              {order.message}
            </p>
          </div>
        </div>
      </div>
      {confirming ? (
        <Dialog open={true} onOpenChange={() => {}}>
          <DialogContent className="flex flex-col items-center gap-5 px-6 py-10 text-center md:px-10">
            <SendingBird loop className="h-32" />
            <div role="status">
              <DialogTitle className="text-title">
                {slow ? 'Still confirming your payment' : 'Confirming your payment'}
              </DialogTitle>
              <DialogDescription className="mt-1.5">
                {slow
                  ? 'This is taking longer than usual. Your nod goes out as soon as the payment is confirmed, even if you leave this page.'
                  : 'This usually takes a few seconds. Your nod goes out as soon as it’s confirmed.'}
              </DialogDescription>
            </div>
            {slow && (
              <Button variant="outline" className="w-full" onClick={goHome}>
                Continue to home
              </Button>
            )}
          </DialogContent>
        </Dialog>
      ) : (
        <SuccessModal
          recipientName={order.recipientName}
          message={order.message}
          theme={order.theme}
          email={order.email}
          emailState={order.emailState}
          phoneNumber={order.phoneNumber}
          whatsAppState={order.whatsAppState}
          copyNote={order.hasCopy ? `A copy is on its way${order.deliveryPlace ? ` to ${order.deliveryPlace}` : ''}` : null}
          noteUrl={order.nodUrl}
          order={{
            orderId,
            gifts: order.gifts,
            gift: order.gift,
            total: order.total,
            currencyCode: order.currencyCode,
            deliveryPlace: order.gifts.length > 0 ? order.deliveryPlace : null,
          }}
          onSendAnother={() => { window.location.href = '/nods/new' }}
          onGoHome={goHome}
        />
      )}
    </main>
  )
}
