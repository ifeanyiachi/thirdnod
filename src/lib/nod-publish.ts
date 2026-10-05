import { and, eq, isNull } from 'drizzle-orm'
import { db } from './db'
import { contacts, nodRecipients, nods, orders } from './db/schema'
import { generateSlug } from './slug'
import { contactFillUpdate, findMatchingContact, newContactValues, type RecipientForContact } from './contact-match'
import { deliverNodEmail } from './services/email-dispatch'

/** Matches an existing contact and fills its gaps, or adds a new one. True once saved. */
export async function saveRecipientAsContact(userId: string, recipient: RecipientForContact) {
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

/**
 * Publishes the draft nod an order was paid for: a nod with a gift stays a
 * draft through checkout and goes out only once the payment succeeds. Called
 * from the payment webhooks and again by the payment.completed.v1 consumer;
 * only the call that moves the nod out of draft emails the recipient and saves
 * the contact, so replays do nothing. Returns whether this call published it.
 */
export async function publishNodForPaidOrder(orderId: string): Promise<boolean> {
  const [order] = await db
    .select({ nodId: orders.nodId })
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1)
  if (!order?.nodId) return false

  const [nod] = await db
    .select({ senderId: nods.senderId, summary: nods.summary, messageBody: nods.messageBody })
    .from(nods)
    .where(and(eq(nods.id, order.nodId), eq(nods.status, 'draft'), isNull(nods.deletedAt)))
    .limit(1)
  if (!nod) return false

  const now = new Date()
  const slug = generateSlug(nod.summary || nod.messageBody.replace(/<[^>]*>/g, '').trim())
  const [published] = await db
    .update(nods)
    .set({ status: 'published', slug, publishedAt: now, updatedAt: now })
    .where(and(eq(nods.id, order.nodId), eq(nods.status, 'draft')))
    .returning({ id: nods.id })
  if (!published) return false
  // Checkout needs a signed-in sender, so this is only a type guard.
  const senderId = nod.senderId
  if (!senderId) return true

  const [recipient] = await db
    .select({
      recipientName: nodRecipients.recipientName,
      email: nodRecipients.email,
      phoneNumber: nodRecipients.phoneNumber,
      deliveryAddress: nodRecipients.deliveryAddress,
    })
    .from(nodRecipients)
    .where(eq(nodRecipients.nodId, published.id))
    .limit(1)

  if (recipient?.email) {
    deliverNodEmail(published.id, slug, recipient.email, recipient.recipientName, senderId).catch(console.error)
  }
  if (recipient) {
    try {
      await saveRecipientAsContact(senderId, {
        name: recipient.recipientName,
        email: recipient.email,
        phoneNumber: recipient.phoneNumber,
        address: recipient.deliveryAddress as RecipientForContact['address'],
      })
    } catch (err) {
      console.error('[publishNodForPaidOrder] Saving the contact failed:', err)
    }
  }
  return true
}
