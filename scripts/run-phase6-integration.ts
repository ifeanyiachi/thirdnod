import { createHmac, randomUUID } from 'node:crypto'
import { and, eq, inArray, sql } from 'drizzle-orm'

const databaseUrl = process.env.PHASE6_DATABASE_URL
const baseUrl = (process.env.PHASE6_BASELINE_URL ?? '').replace(/\/$/, '')
const webhookSecret = process.env.PHASE6_WEBHOOK_SECRET
if (!databaseUrl) throw new Error('PHASE6_DATABASE_URL is required; use a disposable staging database')
if (!baseUrl) throw new Error('PHASE6_BASELINE_URL is required; point it at the staging application')
if (!webhookSecret) throw new Error('PHASE6_WEBHOOK_SECRET is required; use the staging Paystack webhook secret')
if (!['development', 'staging'].includes(process.env.NODE_ENV ?? '') || process.env.PHASE6_CONFIRM !== 'I_UNDERSTAND') {
  throw new Error('Refusing to run the Commerce integration. Set NODE_ENV=staging and PHASE6_CONFIRM=I_UNDERSTAND.')
}

process.env.DATABASE_URL = databaseUrl

const [{ db }, schema] = await Promise.all([
  import('../src/lib/db'),
  import('../src/lib/db/schema'),
])
const { users, products, orders, orderItems, payments, giftLinks, webhookEvents, scheduledEvents, auditLogs, outboxEvents, outboxConsumers } = schema
const { processOutboxQueue } = await import('../src/lib/outbox')
await import('../src/lib/outbox-handlers')

const suffix = randomUUID().replaceAll('-', '').slice(0, 12)
const ids = {
  user: randomUUID(),
  product: randomUUID(),
  order: randomUUID(),
  item: randomUUID(),
  payment: randomUUID(),
}
const externalEventId = `phase6-paystack-${suffix}`

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

async function setup() {
  await db.insert(users).values({
    id: ids.user,
    email: `phase6.commerce.${suffix}@example.test`,
    name: 'Phase 6 Commerce Replay',
    emailVerified: true,
  })
  await db.insert(products).values({
    id: ids.product,
    name: `Phase 6 Commerce Credit ${suffix}`,
    slug: `phase6-commerce-credit-${suffix}`,
    basePrice: '100.00',
    productType: 'store_credit',
    status: 'active',
  })
  await db.insert(orders).values({
    id: ids.order,
    userId: ids.user,
    orderNumber: `P6C${suffix}`,
    subtotal: '100.00',
    shippingCost: '0.00',
    discountAmount: '0.00',
    total: '100.00',
    currencyCode: 'NGN',
    status: 'pending',
    paymentStatus: 'pending',
  })
  await db.insert(orderItems).values({
    id: ids.item,
    orderId: ids.order,
    itemType: 'store_credit',
    productId: ids.product,
    storeCreditAmount: '100.00',
    quantity: 1,
    unitPrice: '100.00',
    totalPrice: '100.00',
    fulfillmentStatus: 'pending',
  })
  await db.insert(payments).values({
    id: ids.payment,
    orderId: ids.order,
    userId: ids.user,
    provider: 'paystack',
    amount: '100.00',
    currencyCode: 'NGN',
    status: 'pending',
  })
}

function webhookBody() {
  return JSON.stringify({
    event: 'charge.success',
    data: {
      id: externalEventId,
      reference: `phase6-reference-${suffix}`,
      amount: 10000,
      currency: 'NGN',
      status: 'success',
      paid_at: new Date().toISOString(),
      metadata: { orderId: ids.order },
    },
  })
}

async function sendDuplicateWebhook() {
  const body = webhookBody()
  const signature = createHmac('sha512', webhookSecret).update(body).digest('hex')
  const responses = await Promise.all([
    fetch(`${baseUrl}/api/webhooks/paystack`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-paystack-signature': signature },
      body,
    }),
    fetch(`${baseUrl}/api/webhooks/paystack`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-paystack-signature': signature },
      body,
    }),
  ])
  assert(responses.every((response) => response.status === 200), `webhook replay returned ${responses.map((response) => response.status).join(', ')}`)
}

async function verify() {
  await processOutboxQueue()
  const [payment] = await db.select().from(payments).where(eq(payments.id, ids.payment))
  const [order] = await db.select().from(orders).where(eq(orders.id, ids.order))
  const receipts = await db.select().from(webhookEvents).where(and(
    eq(webhookEvents.provider, 'paystack'),
    eq(webhookEvents.externalEventId, externalEventId),
  ))
  const links = await db.select().from(giftLinks).where(eq(giftLinks.orderId, ids.order))
  const completionEvents = await db.select().from(outboxEvents).where(and(
    eq(outboxEvents.eventType, 'payment.completed.v1'),
    sql`${outboxEvents.payload}->>'orderId' = ${ids.order}`,
  ))
  assert(payment?.status === 'completed', 'Commerce replay did not complete the payment')
  assert(order?.paymentStatus === 'completed', 'Commerce replay did not complete the order')
  assert(receipts.length === 1, 'Commerce replay created duplicate webhook receipts')
  assert(completionEvents.length === 1, 'Commerce replay created duplicate completion events')
  assert(links.length === 1, 'Commerce replay created duplicate fulfillment gift links')
}

async function cleanup() {
  const links = await db.select({ id: giftLinks.id }).from(giftLinks).where(eq(giftLinks.orderId, ids.order))
  for (const link of links) {
    await db.delete(scheduledEvents).where(sql`payload->>'giftLinkId' = ${link.id}`)
  }
  const completionEvents = await db.select({ id: outboxEvents.id }).from(outboxEvents).where(and(
    eq(outboxEvents.eventType, 'payment.completed.v1'),
    sql`${outboxEvents.payload}->>'orderId' = ${ids.order}`,
  ))
  if (completionEvents.length) {
    await db.delete(outboxConsumers).where(inArray(outboxConsumers.outboxEventId, completionEvents.map((event) => event.id)))
    await db.delete(outboxEvents).where(inArray(outboxEvents.id, completionEvents.map((event) => event.id)))
  }
  await db.delete(auditLogs).where(eq(auditLogs.resourceId, externalEventId))
  await db.delete(giftLinks).where(eq(giftLinks.orderId, ids.order))
  await db.delete(webhookEvents).where(eq(webhookEvents.externalEventId, externalEventId))
  await db.delete(payments).where(eq(payments.id, ids.payment))
  await db.delete(orderItems).where(eq(orderItems.id, ids.item))
  await db.delete(orders).where(eq(orders.id, ids.order))
  await db.delete(products).where(eq(products.id, ids.product))
  await db.delete(users).where(eq(users.id, ids.user))
}

try {
  await setup()
  await sendDuplicateWebhook()
  await verify()
  console.log('Phase 6 Commerce replay passed: duplicate webhook delivery completed one payment/order transition, one outbox event, and one fulfillment.')
} finally {
  await cleanup()
}
