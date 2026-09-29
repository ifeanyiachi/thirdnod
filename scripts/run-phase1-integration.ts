import { randomUUID } from 'node:crypto'
import { and, eq, inArray } from 'drizzle-orm'

const databaseUrl = process.env.PHASE1_DATABASE_URL
if (!databaseUrl) throw new Error('PHASE1_DATABASE_URL is required; use a disposable staging database')
if (!['development', 'staging'].includes(process.env.NODE_ENV ?? '') || process.env.PHASE1_CONFIRM !== 'I_UNDERSTAND') {
  throw new Error('Refusing to run Phase 1 integration checks. Set NODE_ENV=staging and PHASE1_CONFIRM=I_UNDERSTAND.')
}

// The application database module reads DATABASE_URL during import. Keep the
// explicit Phase 1 connection separate from the normal .env value.
process.env.DATABASE_URL = databaseUrl

const [{ db }, schema, { awardPoints }, { claimGiftLinkInternal }, { creditWalletInTransaction }, { getApiWorkspaceMembers }] = await Promise.all([
  import('../src/lib/db'),
  import('../src/lib/db/schema'),
  import('../src/lib/services/points'),
  import('../src/lib/gift-link.functions'),
  import('../src/lib/store-credit.functions'),
  import('../src/lib/api-v1-auth'),
])

const {
  users,
  workspaces,
  workspaceMembers,
  storeCreditWallets,
  storeCreditTransactions,
  pointsTransactions,
  products,
  orders,
  orderItems,
  giftLinks,
  webhookEvents,
} = schema

const suffix = randomUUID().replaceAll('-', '').slice(0, 12)
const ids = {
  sender: randomUUID(),
  claimantA: randomUUID(),
  claimantB: randomUUID(),
  workspace: randomUUID(),
  workspaceBeta: randomUUID(),
  member: randomUUID(),
  memberBeta: randomUUID(),
  product: randomUUID(),
  order: randomUUID(),
  item: randomUUID(),
  giftLink: randomUUID(),
}
const emails = {
  sender: `phase1.sender.${suffix}@example.test`,
  claimantA: `phase1.claimant.a.${suffix}@example.test`,
  claimantB: `phase1.claimant.b.${suffix}@example.test`,
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

async function setup() {
  await db.insert(users).values([
    { id: ids.sender, email: emails.sender, name: 'Phase 1 Sender', emailVerified: true },
    { id: ids.claimantA, email: emails.claimantA, name: 'Phase 1 Claimant A', emailVerified: true },
    { id: ids.claimantB, email: emails.claimantB, name: 'Phase 1 Claimant B', emailVerified: true },
  ])
  await db.insert(workspaces).values({
    id: ids.workspace,
    name: `Phase 1 Integration ${suffix}`,
    slug: `phase1-integration-${suffix}`,
    ownerId: ids.sender,
    subscriptionStatus: 'active',
  })
  await db.insert(workspaces).values({
    id: ids.workspaceBeta,
    name: `Phase 1 Integration Beta ${suffix}`,
    slug: `phase1-integration-beta-${suffix}`,
    ownerId: ids.claimantA,
    subscriptionStatus: 'active',
  })
  await db.insert(workspaceMembers).values({
    id: ids.member,
    workspaceId: ids.workspace,
    userId: ids.sender,
    role: 'owner',
    status: 'active',
  })
  await db.insert(workspaceMembers).values({
    id: ids.memberBeta,
    workspaceId: ids.workspaceBeta,
    userId: ids.sender,
    role: 'member',
    status: 'active',
  })
  await db.insert(products).values({
    id: ids.product,
    name: `Phase 1 Credit ${suffix}`,
    slug: `phase1-credit-${suffix}`,
    basePrice: '100.00',
    productType: 'store_credit',
    status: 'active',
  })
  await db.insert(orders).values({
    id: ids.order,
    userId: ids.sender,
    orderNumber: `P1${suffix}`,
    subtotal: '100.00',
    shippingCost: '0.00',
    discountAmount: '0.00',
    total: '100.00',
    currencyCode: 'NGN',
    status: 'confirmed',
    paymentStatus: 'completed',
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
  await db.insert(giftLinks).values({
    id: ids.giftLink,
    token: `phase1-gift-${suffix}`,
    orderId: ids.order,
    createdByUserId: ids.sender,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  })
}

async function testWalletReplay() {
  const referenceId = randomUUID()
  await Promise.all([
    db.transaction((tx) => creditWalletInTransaction(tx, {
      userId: ids.claimantA,
      amount: 100,
      txType: 'admin_adjustment',
      referenceType: 'phase1_wallet_replay',
      referenceId,
    })),
    db.transaction((tx) => creditWalletInTransaction(tx, {
      userId: ids.claimantA,
      amount: 100,
      txType: 'admin_adjustment',
      referenceType: 'phase1_wallet_replay',
      referenceId,
    })),
  ])

  const [wallet] = await db.select().from(storeCreditWallets).where(eq(storeCreditWallets.userId, ids.claimantA))
  const transactions = await db.select().from(storeCreditTransactions).where(
    and(
      eq(storeCreditTransactions.referenceType, 'phase1_wallet_replay'),
      eq(storeCreditTransactions.referenceId, referenceId),
    ),
  )
  assert(Number(wallet?.balance) === 100, 'wallet replay changed the balance more than once')
  assert(transactions.length === 1, 'wallet replay created more than one ledger row')
}

async function testPointsReplay() {
  const referenceId = randomUUID()
  await Promise.all([
    db.transaction((tx) => awardPoints({
      tx,
      workspaceId: ids.workspace,
      memberId: ids.member,
      balanceType: 'redeemable',
      type: 'received',
      points: 25,
      refType: 'phase1_points_replay',
      refId: referenceId,
    })),
    db.transaction((tx) => awardPoints({
      tx,
      workspaceId: ids.workspace,
      memberId: ids.member,
      balanceType: 'redeemable',
      type: 'received',
      points: 25,
      refType: 'phase1_points_replay',
      refId: referenceId,
    })),
  ])

  const [member] = await db.select().from(workspaceMembers).where(eq(workspaceMembers.id, ids.member))
  const transactions = await db.select().from(pointsTransactions).where(
    and(
      eq(pointsTransactions.workspaceId, ids.workspace),
      eq(pointsTransactions.refType, 'phase1_points_replay'),
      eq(pointsTransactions.refId, referenceId),
    ),
  )
  assert(member?.pointsRedeemableBalance === 25, 'points replay changed the balance more than once')
  assert(transactions.length === 1, 'points replay created more than one ledger row')
}

async function testGiftClaimRace() {
  const results = await Promise.allSettled([
    claimGiftLinkInternal({ token: `phase1-gift-${suffix}`, claimedByUserId: ids.claimantA }),
    claimGiftLinkInternal({ token: `phase1-gift-${suffix}`, claimedByUserId: ids.claimantB }),
  ])
  assert(results.filter((result) => result.status === 'fulfilled').length === 1, 'gift claim race did not produce one winner')
  assert(results.filter((result) => result.status === 'rejected').length === 1, 'gift claim race did not reject the loser')

  const [link] = await db.select().from(giftLinks).where(eq(giftLinks.id, ids.giftLink))
  const transactions = await db.select().from(storeCreditTransactions).where(
    and(
      eq(storeCreditTransactions.referenceType, 'gift_link_item'),
      eq(storeCreditTransactions.referenceId, ids.item),
    ),
  )
  assert(link?.status === 'claimed', 'gift link was not claimed')
  assert(transactions.length === 1, 'gift claim credited more than once')
}

async function testWebhookReceiptReplay() {
  const externalEventId = `phase1-webhook-${suffix}`
  const results = await Promise.all([
    db.insert(webhookEvents).values({ provider: 'phase1', externalEventId, eventType: 'charge.success', payload: { suffix } }).onConflictDoNothing().returning({ id: webhookEvents.id }),
    db.insert(webhookEvents).values({ provider: 'phase1', externalEventId, eventType: 'charge.success', payload: { suffix } }).onConflictDoNothing().returning({ id: webhookEvents.id }),
  ])
  assert(results.filter((result) => result.length === 1).length === 1, 'webhook receipt replay was not deduplicated')
}

async function testTenantScopedMemberRead() {
  const alphaRows = await getApiWorkspaceMembers(ids.workspace)
  const betaRows = await getApiWorkspaceMembers(ids.workspaceBeta)
  assert(alphaRows.length === 1 && alphaRows[0]?.id === ids.member, 'Alpha member read returned the wrong tenant rows')
  assert(betaRows.length === 1 && betaRows[0]?.id === ids.memberBeta, 'Beta member read returned the wrong tenant rows')
  await expectTenantMismatch()
}

async function expectTenantMismatch() {
  await Promise.all([
    db.transaction((tx) => awardPoints({
      tx,
      workspaceId: ids.workspace,
      memberId: ids.memberBeta,
      balanceType: 'redeemable',
      type: 'received',
      points: 1,
      refType: 'phase1_cross_workspace',
      refId: randomUUID(),
    })).then(() => { throw new Error('cross-workspace points mutation unexpectedly succeeded') }, (error) => {
      assert(error instanceof Error && error.message === 'Member not found', 'cross-workspace points mutation returned the wrong error')
    }),
  ])
}

async function cleanup() {
  const walletRows = await db.select({ id: storeCreditWallets.id }).from(storeCreditWallets).where(inArray(storeCreditWallets.userId, [ids.claimantA, ids.claimantB]))
  await db.delete(storeCreditTransactions).where(inArray(storeCreditTransactions.walletId,
    walletRows.map((row) => row.id),
  ))
  await db.delete(storeCreditWallets).where(inArray(storeCreditWallets.userId, [ids.claimantA, ids.claimantB]))
  await db.delete(pointsTransactions).where(eq(pointsTransactions.workspaceId, ids.workspace))
  await db.delete(webhookEvents).where(eq(webhookEvents.externalEventId, `phase1-webhook-${suffix}`))
  await db.delete(giftLinks).where(eq(giftLinks.id, ids.giftLink))
  await db.delete(orderItems).where(eq(orderItems.id, ids.item))
  await db.delete(orders).where(eq(orders.id, ids.order))
  await db.delete(products).where(eq(products.id, ids.product))
  await db.delete(workspaceMembers).where(eq(workspaceMembers.id, ids.member))
  await db.delete(workspaceMembers).where(eq(workspaceMembers.id, ids.memberBeta))
  await db.delete(workspaces).where(eq(workspaces.id, ids.workspace))
  await db.delete(workspaces).where(eq(workspaces.id, ids.workspaceBeta))
  await db.delete(users).where(inArray(users.id, [ids.sender, ids.claimantA, ids.claimantB]))
}

try {
  await setup()
  await testWalletReplay()
  await testPointsReplay()
  await testGiftClaimRace()
  await testWebhookReceiptReplay()
  await testTenantScopedMemberRead()
  console.log('Phase 1 integration checks passed: wallet, points, gift claim, webhook receipt, and tenant read isolation.')
} finally {
  await cleanup()
}
