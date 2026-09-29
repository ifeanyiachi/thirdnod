import { createHmac, randomUUID } from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'

const databaseUrl = process.env.PHASE1_DATABASE_URL
const baseUrl = (process.env.PHASE1_BASELINE_URL ?? '').replace(/\/$/, '')
const webhookSecret = process.env.PHASE1_WEBHOOK_SECRET
if (!databaseUrl) throw new Error('PHASE1_DATABASE_URL is required; use a disposable staging database')
if (!baseUrl) throw new Error('PHASE1_BASELINE_URL is required; point it at the staging application')
if (!webhookSecret) throw new Error('PHASE1_WEBHOOK_SECRET is required; use the staging Paystack webhook secret')
if (!['development', 'staging'].includes(process.env.NODE_ENV ?? '') || process.env.PHASE1_CONFIRM !== 'I_UNDERSTAND') {
  throw new Error('Refusing to run the webhook replay. Set NODE_ENV=staging and PHASE1_CONFIRM=I_UNDERSTAND.')
}

process.env.DATABASE_URL = databaseUrl

const [{ db }, schema] = await Promise.all([
  import('../src/lib/db'),
  import('../src/lib/db/schema'),
])
const { users, products, orders, orderItems, payments, giftLinks, webhookEvents, scheduledEvents, auditLogs } = schema

const suffix = randomUUID().replaceAll('-', '').slice(0, 12)
const ids = {
  user: randomUUID(),
  product: randomUUID(),
  order: randomUUID(),
  item: randomUUID(),
  payment: randomUUID(),
}
const externalEventId = `phase1-paystack-${suffix}`

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

async function setup() {
  await db.insert(users).values({
    id: ids.user,
    email: `phase1.webhook.${suffix}@example.test`,
    name: 'Phase 1 Webhook Replay',
    emailVerified: true,
  })
  await db.insert(products).values({
    id: ids.product,
    name: `Phase 1 Webhook Credit ${suffix}`,
    slug: `phase1-webhook-credit-${suffix}`,
    basePrice: '100.00',
    productType: 'store_credit',
    status: 'active',
  })
  await db.insert(orders).values({
    id: ids.order,
    userId: ids.user,
    orderNumber: `P1W${suffix}`,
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

async function sendWebhook() {
  const body = JSON.stringify({
    event: 'charge.success',
    data: {
      id: externalEventId,
      reference: `phase1-reference-${suffix}`,
      amount: 10000,
      currency: 'NGN',
      status: 'success',
      paid_at: new Date().toISOString(),
      metadata: { orderId: ids.order },
    },
  })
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
  const [payment] = await db.select().from(payments).where(eq(payments.id, ids.payment))
  const receipts = await db.select().from(webhookEvents).where(and(
    eq(webhookEvents.provider, 'paystack'),
    eq(webhookEvents.externalEventId, externalEventId),
  ))
  const links = await db.select().from(giftLinks).where(eq(giftLinks.orderId, ids.order))
  assert(payment?.status === 'completed', 'webhook replay did not complete the payment')
  assert(receipts.length === 1, 'webhook replay created duplicate receipts')
  assert(links.length === 1, 'webhook replay created duplicate fulfillment gift links')
}

async function cleanup() {
  const links = await db.select({ id: giftLinks.id }).from(giftLinks).where(eq(giftLinks.orderId, ids.order))
  for (const link of links) {
    await db.delete(scheduledEvents).where(sql`payload->>'giftLinkId' = ${link.id}`)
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
  await sendWebhook()
  await verify()
  console.log('Phase 1 webhook replay passed: duplicate delivery completed payment once and created one fulfillment gift link.')
} finally {
  await cleanup()
}
