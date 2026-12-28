import { createFileRoute } from '@tanstack/react-router'
import { refuseAdminCall } from '@/lib/admin-api-auth'
import { requestPaymentRefund } from '@/lib/payment-refund'

export const Route = createFileRoute('/api/admin/payments/refund')({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const refusal = await refuseAdminCall(request)
        if (refusal) return refusal

        let input: {
          orderId?: unknown
          paymentId?: unknown
          amount?: unknown
          reason?: unknown
        }
        try {
          input = await request.json() as typeof input
        } catch {
          return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
        }

        if (
          typeof input.orderId !== 'string'
          || typeof input.paymentId !== 'string'
          || (input.amount !== undefined && input.amount !== null && typeof input.amount !== 'string')
          || typeof input.reason !== 'string'
        ) {
          return Response.json({ error: 'Invalid refund request' }, { status: 400 })
        }

        try {
          const result = await requestPaymentRefund({
            orderId: input.orderId,
            paymentId: input.paymentId,
            amount: input.amount as string | null | undefined,
            reason: input.reason,
          })
          return Response.json(result)
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Refund request failed'
          return Response.json({ error: message }, { status: 400 })
        }
      },
    },
  },
})
