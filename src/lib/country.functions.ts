import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { eq } from 'drizzle-orm'
import { db } from './db'
import { users } from './db/schema'
import { ensureSession } from './auth.functions'
import { detectCountryFromHeaders } from './country'

export const getUserCountry = createServerFn({ method: 'GET' }).handler(
  async () => {
    const session = await ensureSession()
    const [row] = await db
      .select({ countryCode: users.countryCode })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1)

    if (row?.countryCode) {
      return { countryCode: row.countryCode, detected: false as const }
    }

    const headers = getRequestHeaders() as unknown as Record<string, string>
    const detected = detectCountryFromHeaders(new Headers(headers))
    return { countryCode: detected, detected: true as const }
  },
)

const saveUserCountrySchema = z.object({
  countryCode: z.string().min(2).max(3),
})

export const saveUserCountry = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => saveUserCountrySchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const code = data.countryCode.toUpperCase().slice(0, 2)

    await db
      .update(users)
      .set({ countryCode: code, updatedAt: new Date() })
      .where(eq(users.id, session.user.id))

    return { ok: true, countryCode: code }
  })
