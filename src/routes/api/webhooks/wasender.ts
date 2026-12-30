import { timingSafeEqual } from 'node:crypto'
import { createFileRoute } from '@tanstack/react-router'
import { handleWhatsAppReply } from '@/lib/services/whatsapp-dispatch'

type WasenderEvent = {
  event?: string
  data?: {
    status?: string
    messages?: { key?: { fromMe?: boolean; cleanedSenderPn?: string }; messageBody?: string }
  }
}

/** The provider sends the shared secret itself, not a signature of the body. */
function isFromWasender(given: string | null, secret: string) {
  const a = Buffer.from(given ?? '')
  const b = Buffer.from(secret)
  return a.length === b.length && timingSafeEqual(a, b)
}

// WhatsApp replies and connection changes from WasenderAPI. Never log the payload: it can
// carry our session API key as `sessionId`.
export const Route = createFileRoute('/api/webhooks/wasender')({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const secret = process.env.WASENDER_WEBHOOK_SECRET
        if (!secret) return new Response('Webhook not configured', { status: 500 })
        if (!isFromWasender(request.headers.get('x-webhook-signature'), secret)) {
          return new Response('Invalid signature', { status: 401 })
        }

        const event = (await request.json().catch(() => null)) as WasenderEvent | null
        if (event?.event === 'messages.received' || event?.event === 'messages-personal.received') {
          const message = event.data?.messages
          const sender = message?.key?.cleanedSenderPn
          if (sender && !message.key?.fromMe) {
            // It comes without the +, always in international form.
            await handleWhatsAppReply(`+${sender.replace(/\D/g, '')}`, message.messageBody ?? '')
          }
        }
        if (event?.event === 'session.status' && !['connected', 'connecting'].includes(event.data?.status ?? '')) {
          console.error('[whatsapp.alert]', { session: event.data?.status ?? 'unknown' })
        }
        return Response.json({ received: true })
      },
    },
  },
})
