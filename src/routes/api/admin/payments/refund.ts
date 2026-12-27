import { timingSafeEqual } from 'node:crypto'
import { createFileRoute } from '@tanstack/react-router'
import { eq } from 'drizzle-orm'
import { env } from '@/lib/env'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { requestPaymentRefund } from '@/lib/payment-refund'

function secretsMatch(expected: string, received: string | null) {
  if (!received) return false
  const expectedBuffer = Buffer.from(expected)
  const receivedBuffer = Buffer.from(received)
  return expectedBuffer.length === receivedBuffer.length
    && timingSafeEqual(expectedBuffer, receivedBuffer)
}

export const Route = createFileRoute('/api/admin/payments/refund')({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const configuredSecret = env.ADMIN_PAYMENT_API_SECRET
        const adminUserId = request.headers.get('x-thirdnod-admin-user-id')
        if (!configuredSecret || !secretsMatch(configuredSecret, request.headers.get('x-thirdnod-admin-secret')) || !adminUserId) {
          return Response.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const [admin] = await db
          .select({ adminRole: users.adminRole, status: users.status })
          .from(users)
          .where(eq(users.id, adminUserId))
          .limit(1)
        if (admin?.status !== 'active' || (admin.adminRole !== 'admin' && admin.adminRole !== 'super_admin')) {
          return Response.json({ error: 'Insufficient permissions' }, { status: 403 })
        }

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
