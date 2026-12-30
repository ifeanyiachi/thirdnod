import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, isNull, or, sql } from 'drizzle-orm'
import { physicalDeliveryTypeSchema, customizationSchema } from '@/lib/schemas'
import { ensureSession } from './auth.functions'
import { ownMediaUrl } from './media-url'
import { db } from './db'
import { nods, nodRecipients, orderItems, orders } from './db/schema'
import { PHYSICAL_COPY_PRICES_KEY, copyTypeFromNote, parseCopyPrices } from './physical-copy'
import { getPlatformSettingValue } from './services/platform-settings'
import type { PhysicalDeliveryType } from './schemas/enums'
import { generateCode } from './slug'
import { findNodEmailAddress, saveRecipientAsContact } from './nod-publish'
import { deliverNodEmail } from './services/email-dispatch'
import { claimEmail } from './services/email-limits'
import { queueWhatsApp } from './services/whatsapp-dispatch'
import { validateThemeSelection } from './theme-validation'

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
  audioUrl: ownMediaUrl.optional(),
  audioDurationSecs: z.number().int().min(1).max(60).optional(),
  customization: customizationSchema,
  recipient: recipientSchema,
  publish: z.boolean(),
  // The nod whose page the composer was opened from (/nods/new?fromNod=).
  sourceNodId: z.uuid().optional(),
})

/**
 * Where a nod came from, kept in its metadata so we can count how often a
 * nod leads to another one. `byRecipient` is whether the new sender is the
 * one the source nod was sent to. Null when the source isn't a published
 * nod or is the sender's own.
 */
async function resolveNodSource(
  sourceNodId: string,
  user: { id: string; email: string; emailVerified: boolean },
) {
  const [source] = await db
    .select({ senderId: nods.senderId })
    .from(nods)
    .where(
      and(
        eq(nods.id, sourceNodId),
        eq(nods.status, 'published'),
        isNull(nods.deletedAt),
      ),
    )
  if (!source || source.senderId === user.id) return null

  const isRecipient = or(
    eq(nodRecipients.recipientUserId, user.id),
    eq(nodRecipients.claimedByUserId, user.id),
    user.emailVerified
      ? sql`lower(${nodRecipients.email}) = lower(${user.email})`
      : undefined,
  )
  const [match] = await db
    .select({ id: nodRecipients.id })
    .from(nodRecipients)
    .where(and(eq(nodRecipients.nodId, sourceNodId), isRecipient))
    .limit(1)

  return { nodId: sourceNodId, byRecipient: !!match }
}

/** A nod with a physical copy goes out only once an order for that copy is paid. */
async function assertPhysicalCopyPaid(userId: string, nodId: string | undefined, type: PhysicalDeliveryType) {
  const paid = nodId
    ? await db
        .select({ note: orders.notesInternal })
        .from(orders)
        .innerJoin(orderItems, and(eq(orderItems.orderId, orders.id), eq(orderItems.itemType, 'physical_nod')))
        .where(and(eq(orders.nodId, nodId), eq(orders.userId, userId), eq(orders.paymentStatus, 'completed')))
    : []
  if (!paid.some((o) => copyTypeFromNote(o.note) === type)) {
    throw new Error('Pay for the physical copy before sending')
  }
}

/** What each physical copy costs, before delivery. Public: guests compose too. */
export const getPhysicalCopyPrices = createServerFn({ method: 'GET' }).handler(async () =>
  parseCopyPrices(await getPlatformSettingValue(PHYSICAL_COPY_PRICES_KEY)),
)

export type SaveNodInput = z.infer<typeof saveNodSchema>

export const saveNod = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => saveNodSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id
    await validateThemeSelection(data.customization)

    if (data.publish) {
      const textContent = data.messageBody.replace(/<[^>]*>/g, '').trim()
      if (!textContent) throw new Error('Message is required to send a nod')
      if (!data.recipient.recipientName.trim())
        throw new Error('Recipient name is required to send a nod')
      if (data.recipient.sendPhysicalCopy) {
        if (!data.recipient.physicalType)
          throw new Error('Physical delivery type is required')
        await assertPhysicalCopyPaid(userId, data.nodId, data.recipient.physicalType)
      }
    }

    const source = data.sourceNodId
      ? await resolveNodSource(data.sourceNodId, session.user)
      : null

    const status = data.publish ? ('published' as const) : ('draft' as const)
    const now = new Date()

    const slug = data.publish ? generateCode() : undefined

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

        await tx
          .update(nods)
          .set({
            ...nodData,
            ...(source
              ? {
                  metadata: sql`coalesce(${nods.metadata}, '{}'::jsonb) || ${JSON.stringify({ source })}::jsonb`,
                }
              : {}),
          })
          .where(eq(nods.id, data.nodId))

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
          .values({ ...nodData, ...(source ? { metadata: { source } } : {}), createdAt: now })
          .returning({ id: nods.id })

        await tx.insert(nodRecipients).values({ nodId: nod!.id, ...recipientData })

        return nod!.id
      }
    })

    const whatsApp = data.publish
      ? await queueWhatsApp({ nodId }, { phone: recipientData.phoneNumber, senderId: userId, paid: recipientData.sendPhysicalCopy })
      : null

    const emailAddress = data.publish ? await findNodEmailAddress(recipientData) : null
    // A nod with a physical copy was paid for, so it doesn't count.
    const emailLimited =
      !!emailAddress && !recipientData.sendPhysicalCopy && !(await claimEmail(userId, 'nod', emailAddress))
    const emailing = emailAddress && !emailLimited
      ? deliverNodEmail(nodId, slug ?? null, emailAddress, recipientData.recipientName, userId).catch((err) => {
          console.error('[saveNod] Emailing the nod failed:', err)
          return false
        })
      : false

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

    // Awaited: Vercel can freeze the function once the response is sent.
    return { nodId, slug: slug ?? null, status, contactSaved, emailed: await emailing, emailLimited, whatsApp }
  })

import { readNodCustomization } from './nod.types'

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
        recipientUserId: nodRecipients.recipientUserId,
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
        customization: readNodCustomization(nod.customization),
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
