import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, asc, ilike, or, ne, isNull } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { db } from './db'
import { contacts, users } from './db/schema'
import { rateLimit } from './rate-limit'
import { escapeLike } from './utils'

const contactSchema = z.object({
  name: z.string().min(1).max(255),
  email: z.string().max(255).optional(),
  phoneNumber: z.string().max(50).optional(),
  streetAddress: z.string().max(500).optional(),
  city: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  country: z.string().max(100).optional(),
  postalCode: z.string().max(20).optional(),
  instagramHandle: z.string().max(100).optional(),
  twitterHandle: z.string().max(100).optional(),
  tiktokHandle: z.string().max(100).optional(),
})

const getContactsSchema = z.object({
  search: z.string().max(200).optional(),
})

export const getContacts = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getContactsSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const conditions = [eq(contacts.userId, session.user.id)]

    if (data.search) {
      const term = `%${escapeLike(data.search)}%`
      conditions.push(
        or(
          ilike(contacts.name, term),
          ilike(contacts.email, term),
        )!,
      )
    }

    return db
      .select()
      .from(contacts)
      .where(and(...conditions))
      .orderBy(asc(contacts.name))
      .limit(500)
  })

export const getContact = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: contactId }) => {
    const session = await ensureSession()
    const [contact] = await db
      .select()
      .from(contacts)
      .where(and(eq(contacts.id, contactId), eq(contacts.userId, session.user.id)))
    return contact ?? null
  })

export const createContact = createServerFn({ method: 'POST' })
  .inputValidator((data: z.infer<typeof contactSchema>) =>
    contactSchema.parse(data),
  )
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const [contact] = await db
      .insert(contacts)
      .values({
        userId: session.user.id,
        name: data.name,
        email: data.email || null,
        phoneNumber: data.phoneNumber || null,
        streetAddress: data.streetAddress || null,
        city: data.city || null,
        state: data.state || null,
        country: data.country || null,
        postalCode: data.postalCode || null,
        instagramHandle: data.instagramHandle || null,
        twitterHandle: data.twitterHandle || null,
        tiktokHandle: data.tiktokHandle || null,
      })
      .returning({ id: contacts.id })
    return contact!
  })

export const updateContact = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: { contactId: string } & z.infer<typeof contactSchema>) => ({
      ...contactSchema.parse(data),
      contactId: data.contactId,
    }),
  )
  .handler(async ({ data }) => {
    const session = await ensureSession()
    await db
      .update(contacts)
      .set({
        name: data.name,
        email: data.email || null,
        phoneNumber: data.phoneNumber || null,
        streetAddress: data.streetAddress || null,
        city: data.city || null,
        state: data.state || null,
        country: data.country || null,
        postalCode: data.postalCode || null,
        instagramHandle: data.instagramHandle || null,
        twitterHandle: data.twitterHandle || null,
        tiktokHandle: data.tiktokHandle || null,
        updatedAt: new Date(),
      })
      .where(
        and(eq(contacts.id, data.contactId), eq(contacts.userId, session.user.id)),
      )
  })

export const deleteContact = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: contactId }) => {
    const session = await ensureSession()
    await db
      .delete(contacts)
      .where(
        and(eq(contacts.id, contactId), eq(contacts.userId, session.user.id)),
      )
  })

/** Finds people by the start of their username. Never by, or with, their email address. */
export const searchUsersByUsername = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ query: z.string().max(50) }).parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const query = data.query.trim().toLowerCase()
    // Shorter searches would only be useful for listing everyone.
    if (query.length < 3) return []
    const { ok } = await rateLimit({ name: 'user-search', key: session.user.id, limit: 30, windowMs: 60_000 })
    if (!ok) throw new Error('Too many searches. Please wait a minute.')

    return db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        name: users.name,
        image: users.image,
      })
      .from(users)
      .where(
        and(
          ilike(users.username, `${escapeLike(query)}%`),
          eq(users.status, 'active'),
          isNull(users.deletedAt),
          ne(users.id, session.user.id),
        ),
      )
      .limit(7)
  })
