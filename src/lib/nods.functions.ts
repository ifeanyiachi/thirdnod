import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, isNull } from 'drizzle-orm'
import { physicalDeliveryTypeSchema, customizationSchema } from '@/lib/schemas'
import { ensureSession } from './auth.functions'
import { db } from './db'
import { nods, nodRecipients, platformSettings, contacts } from './db/schema'
import { generateSlug } from './slug'
import { contactFillUpdate, findMatchingContact, newContactValues, type RecipientForContact } from './contact-match'
import { deliverNodEmail } from './services/email-dispatch'

const deliveryAddressSchema = z.object({
  address: z.string(),
  state: z.string(),
  country: z.string(),
})

const recipientSchema = z.object({
  recipientName: z.string().max(255),
  email: z.string().max(255),
  phoneNumber: z.string().max(50),
  isWhatsApp: z.boolean(),
  instagramHandle: z.string().max(100),
  twitterHandle: z.string().max(100),
  facebookProfile: z.string().max(255),
  sendPhysicalCopy: z.boolean(),
  physicalType: physicalDeliveryTypeSchema.nullable(),
  deliveryAddress: deliveryAddressSchema,
  saveAsContact: z.boolean().optional(),
  recipientUserId: z.uuid().optional(),
})

const saveNodSchema = z.object({
  nodId: z.uuid().optional(),
  messageBody: z.string().max(30000),
  summary: z.string().max(150),
  audioUrl: z.string().max(500).optional(),
  audioDurationSecs: z.number().int().min(1).max(60).optional(),
  customization: customizationSchema,
  recipient: recipientSchema,
  publish: z.boolean(),
})

export type SaveNodInput = z.infer<typeof saveNodSchema>

/** Matches an existing contact and fills its gaps, or adds a new one. True once saved. */
async function saveRecipientAsContact(userId: string, recipient: RecipientForContact) {
  const existing = await db
    .select({
      id: contacts.id,
      name: contacts.name,
      email: contacts.email,
      phoneNumber: contacts.phoneNumber,
      streetAddress: contacts.streetAddress,
      state: contacts.state,
      country: contacts.country,
    })
    .from(contacts)
    .where(eq(contacts.userId, userId))

  const match = findMatchingContact(existing, recipient)
  if (match) {
    const update = contactFillUpdate(match, recipient)
    if (Object.keys(update).length > 0) {
      await db.update(contacts).set({ ...update, updatedAt: new Date() }).where(eq(contacts.id, match.id))
    }
    return true
  }

  const values = newContactValues(recipient)
  if (!values) return false
  await db.insert(contacts).values({ userId, ...values })
  return true
}

export const saveNod = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => saveNodSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    if (data.publish) {
      const textContent = data.messageBody.replace(/<[^>]*>/g, '').trim()
      if (!textContent) throw new Error('Message is required to send a nod')
      if (!data.recipient.recipientName.trim())
        throw new Error('Recipient name is required to send a nod')
      if (data.recipient.sendPhysicalCopy) {
        if (!data.recipient.physicalType)
          throw new Error('Physical delivery type is required')
      }
    }

    const status = data.publish ? ('published' as const) : ('draft' as const)
    const now = new Date()

    const slug = data.publish
      ? generateSlug(data.summary || data.messageBody.replace(/<[^>]*>/g, '').trim())
      : undefined

    const nodData = {
      senderId: userId,
      messageBody: data.messageBody,
      summary: data.summary || null,
      audioUrl: data.audioUrl ?? null,
      audioDurationSecs: data.audioDurationSecs ?? null,
      customization: data.customization,
      status,
      publishedAt: data.publish ? now : null,
      updatedAt: now,
      ...(slug ? { slug } : {}),
    }

    const recipientData = {
      recipientName: data.recipient.recipientName || '',
      email: data.recipient.email || null,
      phoneNumber: data.recipient.phoneNumber || null,
      instagramHandle: data.recipient.instagramHandle || null,
      twitterHandle: data.recipient.twitterHandle || null,
      facebookProfile: data.recipient.facebookProfile || null,
      sendPhysicalCopy: data.recipient.sendPhysicalCopy,
      physicalType: data.recipient.sendPhysicalCopy
        ? data.recipient.physicalType
        : null,
      deliveryAddress: data.recipient.sendPhysicalCopy
        ? data.recipient.deliveryAddress
        : null,
      recipientUserId: data.recipient.recipientUserId || null,
    }

    const nodId = await db.transaction(async (tx) => {
      if (data.nodId) {
        const [existing] = await tx
          .select({ id: nods.id })
          .from(nods)
          .where(
            and(
              eq(nods.id, data.nodId),
              eq(nods.senderId, userId),
              eq(nods.status, 'draft'),
              isNull(nods.deletedAt),
            ),
          )

        if (!existing) throw new Error('Draft not found')

        await tx.update(nods).set(nodData).where(eq(nods.id, data.nodId))

        await tx
          .delete(nodRecipients)
          .where(eq(nodRecipients.nodId, data.nodId))
        await tx
          .insert(nodRecipients)
          .values({ nodId: data.nodId, ...recipientData })

        return data.nodId
      } else {
        const [nod] = await tx
          .insert(nods)
          .values({ ...nodData, createdAt: now })
          .returning({ id: nods.id })

        await tx.insert(nodRecipients).values({ nodId: nod!.id, ...recipientData })

        return nod!.id
      }
    })

    if (data.publish && recipientData.email) {
      deliverNodEmail(nodId, slug ?? null, recipientData.email, recipientData.recipientName, userId).catch(console.error)
    }

    // Every sent nod saves its recipient as a contact (no checkbox): a failure
    // here is logged and never blocks the send.
    let contactSaved = false
    if (data.publish) {
      try {
        contactSaved = await saveRecipientAsContact(userId, {
          name: recipientData.recipientName,
          email: recipientData.email,
          phoneNumber: recipientData.phoneNumber,
          address: recipientData.deliveryAddress,
        })
      } catch (err) {
        console.error('[saveNod] Saving the contact failed:', err)
      }
    }

    return { nodId, slug: slug ?? null, status, contactSaved }
  })

import type { NodCustomization } from './nod.types'

export const getNod = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: nodId }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const [nod] = await db
      .select({
        id: nods.id,
        messageBody: nods.messageBody,
        summary: nods.summary,
        slug: nods.slug,
        status: nods.status,
        audioUrl: nods.audioUrl,
        audioDurationSecs: nods.audioDurationSecs,
        customization: nods.customization,
      })
      .from(nods)
      .where(
        and(
          eq(nods.id, nodId),
          eq(nods.senderId, userId),
          isNull(nods.deletedAt),
        ),
      )

    if (!nod) return null

    const [recipient] = await db
      .select({
        recipientName: nodRecipients.recipientName,
        email: nodRecipients.email,
        phoneNumber: nodRecipients.phoneNumber,
        instagramHandle: nodRecipients.instagramHandle,
        twitterHandle: nodRecipients.twitterHandle,
        facebookProfile: nodRecipients.facebookProfile,
        sendPhysicalCopy: nodRecipients.sendPhysicalCopy,
        physicalType: nodRecipients.physicalType,
        deliveryAddress: nodRecipients.deliveryAddress,
      })
      .from(nodRecipients)
      .where(eq(nodRecipients.nodId, nodId))

    return {
      nod: {
        ...nod,
        customization: nod.customization as NodCustomization,
      },
      recipient: recipient
        ? {
            ...recipient,
            deliveryAddress: recipient.deliveryAddress as {
              address: string
              state: string
              country: string
            } | null,
          }
        : null,
    }
  })

export const getSuccessHeadings = createServerFn({ method: 'GET' }).handler(
  async () => {
    const [row] = await db
      .select({ value: platformSettings.value })
      .from(platformSettings)
      .where(eq(platformSettings.key, 'success_headings'))
      .limit(1)
    return (row?.value as string[]) ?? ['Thank you for being kind & loving']
  },
)
