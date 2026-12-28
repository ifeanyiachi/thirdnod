import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod/v4'
import { refuseAdminCall } from '@/lib/admin-api-auth'
import { CancelRefusedError, cancelOrderByAdmin } from '@/lib/services/admin-cancel-order'

const inputSchema = z.object({
  orderId: z.uuid(),
  refund: z.enum(['full', 'none']).optional(),
  reason: z.string().trim().min(1).max(500),
})

export const Route = createFileRoute('/api/admin/orders/cancel')({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const refusal = await refuseAdminCall(request)
        if (refusal) return refusal

        const input = inputSchema.safeParse(await request.json().catch(() => null))
        if (!input.success) return Response.json({ error: 'Invalid cancellation request' }, { status: 400 })

        try {
          return Response.json(await cancelOrderByAdmin(input.data))
        } catch (error) {
          if (error instanceof CancelRefusedError) return Response.json({ error: error.message }, { status: 400 })
          console.error('[admin.cancel-order]', error)
          return Response.json({ error: 'Could not cancel the order' }, { status: 500 })
        }
      },
    },
  },
})
