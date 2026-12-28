import { timingSafeEqual } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { db } from './db'
import { users } from './db/schema'
import { env } from './env'

function secretsMatch(expected: string, received: string | null) {
  if (!received) return false
  const expectedBuffer = Buffer.from(expected)
  const receivedBuffer = Buffer.from(received)
  return expectedBuffer.length === receivedBuffer.length
    && timingSafeEqual(expectedBuffer, receivedBuffer)
}

/** For /api/admin routes, which only the admin panel's server calls. Returns the refusal, if any. */
export async function refuseAdminCall(request: Request): Promise<Response | null> {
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
  return null
}
