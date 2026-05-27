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

    const headers = getRequestHeaders()
    const detected = detectCountryFromHeaders(new Headers(headers as any))
    return { countryCode: detected, detected: true as const }
  },
)

export const saveUserCountry = createServerFn({ method: 'POST' })
  .inputValidator((data: { countryCode: string }) => data)
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const code = data.countryCode.toUpperCase().slice(0, 2)

    await db
      .update(users)
      .set({ countryCode: code, updatedAt: new Date() })
      .where(eq(users.id, session.user.id))

    return { ok: true, countryCode: code }
  })
