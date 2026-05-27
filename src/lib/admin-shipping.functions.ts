import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { eq, asc } from 'drizzle-orm'
import { auth } from './auth'
import { db } from './db'
import {
  users,
  shippingZones,
  shippingZoneCountries,
  shippingRates,
} from './db/schema'

async function requireAdmin() {
  const headers = getRequestHeaders()
  const session = await auth.api.getSession({ headers })
  if (!session) throw new Error('Unauthorized')
  const [row] = await db
    .select({ adminRole: users.adminRole })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1)
  if (!row?.adminRole) throw new Error('Forbidden')
  return session.user.id
}

// ── Zones ───────────────────────────────────────────────────────────────────

export const getAdminShippingData = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin()
    const [zones, countries, rates] = await Promise.all([
      db.select().from(shippingZones).orderBy(asc(shippingZones.name)),
      db.select().from(shippingZoneCountries),
      db.select().from(shippingRates).orderBy(asc(shippingRates.name)),
    ])
    return { zones, countries, rates }
  },
)

export const upsertAdminShippingZone = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: {
      id?: string
      name: string
      isActive: boolean
      countryCodes: string[]
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireAdmin()
    const { id, countryCodes, ...fields } = data

    let zoneId: string

    if (id) {
      await db
        .update(shippingZones)
        .set({ ...fields, updatedAt: new Date() })
        .where(eq(shippingZones.id, id))
      zoneId = id
    } else {
      const [row] = await db
        .insert(shippingZones)
        .values(fields)
        .returning({ id: shippingZones.id })
      zoneId = row.id
    }

    await db
      .delete(shippingZoneCountries)
      .where(eq(shippingZoneCountries.zoneId, zoneId))
    if (countryCodes.length > 0) {
      await db.insert(shippingZoneCountries).values(
        countryCodes.map((countryCode) => ({ zoneId, countryCode })),
      )
    }

    return { ok: true, zoneId }
  })

export const deleteAdminShippingZone = createServerFn({ method: 'POST' })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    await requireAdmin()
    await db.delete(shippingZones).where(eq(shippingZones.id, id))
    return { ok: true }
  })

// ── Rates ───────────────────────────────────────────────────────────────────

export const upsertAdminShippingRate = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: {
      id?: string
      zoneId: string
      name: string
      minWeightGrams: number
      maxWeightGrams?: number | null
      price: string
      currencyCode: string
      estimatedDaysMin?: number | null
      estimatedDaysMax?: number | null
      isActive: boolean
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireAdmin()
    const { id, ...fields } = data
    if (id) {
      await db
        .update(shippingRates)
        .set({ ...fields, updatedAt: new Date() })
        .where(eq(shippingRates.id, id))
      return { ok: true }
    }
    await db.insert(shippingRates).values(fields)
    return { ok: true }
  })

export const deleteAdminShippingRate = createServerFn({ method: 'POST' })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    await requireAdmin()
    await db.delete(shippingRates).where(eq(shippingRates.id, id))
    return { ok: true }
  })
