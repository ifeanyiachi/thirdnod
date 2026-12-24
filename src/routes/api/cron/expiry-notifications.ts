import { createFileRoute } from '@tanstack/react-router'
import { eq, and, between, gt, isNotNull, notInArray, lt } from 'drizzle-orm'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import {
  storeCreditTransactions,
  storeCreditWallets,
  giftLinks,
  users,
} from '@/lib/db/schema'
import { sendEmail } from '@/lib/email'
import { buildNotificationEmailHtml, escapeHtml } from '@/lib/email-templates'
import { formatPrice } from '@/lib/utils'

const APP_URL = process.env.APP_URL ?? 'https://thirdnod.com'

export const Route = createFileRoute('/api/cron/expiry-notifications')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        const result = await sendExpiryNotifications()
        return Response.json(result)
      },
    },
  },
})

async function sendExpiryNotifications() {
  const now = new Date()
  const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
  const twentyNineDaysFromNow = new Date(now.getTime() + 29 * 24 * 60 * 60 * 1000)

  let creditWarnings = 0
  let giftLinkWarnings = 0
  let creditExpiredNotices = 0
  let giftLinkExpiredNotices = 0

  // 1. Credit expiry warnings (30 days before)
  // Find credits expiring in the 29-30 day window so we notify once per day
  const expiringCredits = await db
    .select({
      txId: storeCreditTransactions.id,
      amount: storeCreditTransactions.amount,
      expiresAt: storeCreditTransactions.expiresAt,
      walletId: storeCreditTransactions.walletId,
    })
    .from(storeCreditTransactions)
    .where(
      and(
        gt(storeCreditTransactions.amount, '0'),
        isNotNull(storeCreditTransactions.expiresAt),
        between(storeCreditTransactions.expiresAt, twentyNineDaysFromNow, thirtyDaysFromNow),
        notInArray(storeCreditTransactions.type, ['expired']),
      ),
    )

  const walletUserMap = new Map<string, { userId: string; email: string; name: string }>()

  for (const credit of expiringCredits) {
    let user = walletUserMap.get(credit.walletId)
    if (!user) {
      const [row] = await db
        .select({
          userId: storeCreditWallets.userId,
          email: users.email,
          name: users.name,
        })
        .from(storeCreditWallets)
        .innerJoin(users, eq(users.id, storeCreditWallets.userId))
        .where(eq(storeCreditWallets.id, credit.walletId))
        .limit(1)
      if (!row) continue
      user = row
      walletUserMap.set(credit.walletId, user)
    }

    const amount = formatPrice(credit.amount, 'NGN')
    const expiryDate = credit.expiresAt!.toLocaleDateString('en-NG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })

    const html = buildNotificationEmailHtml({
      headerTitle: 'Store Credit Expiring Soon',
      bodyHtml: `
        <p style="margin:0 0 16px;font-size:15px;color:#44403c;">
          Hi ${escapeHtml(user.name ?? 'there')},
        </p>
        <p style="margin:0 0 16px;font-size:15px;color:#44403c;">
          Your store credit of <strong>${amount}</strong> will expire on <strong>${expiryDate}</strong>.
        </p>
        <p style="margin:0 0 24px;font-size:15px;color:#44403c;">
          Use it before it expires to avoid losing your credit balance.
        </p>
      `,
      ctaUrl: `${APP_URL}/shop`,
      ctaLabel: 'Shop Now',
    })

    await sendEmail({
      to: user.email,
      subject: `Your ${amount} store credit expires on ${expiryDate}`,
      html,
    })
    creditWarnings++
  }

  // 2. Gift link expiry warnings (30 days before)
  const expiringGiftLinks = await db
    .select({
      id: giftLinks.id,
      token: giftLinks.token,
      createdByUserId: giftLinks.createdByUserId,
      expiresAt: giftLinks.expiresAt,
    })
    .from(giftLinks)
    .where(
      and(
        eq(giftLinks.status, 'pending'),
        between(giftLinks.expiresAt, twentyNineDaysFromNow, thirtyDaysFromNow),
      ),
    )

  for (const link of expiringGiftLinks) {
    const [user] = await db
      .select({ email: users.email, name: users.name })
      .from(users)
      .where(eq(users.id, link.createdByUserId))
      .limit(1)

    if (!user) continue

    const expiryDate = link.expiresAt.toLocaleDateString('en-NG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })

    const html = buildNotificationEmailHtml({
      headerTitle: 'Gift Link Expiring Soon',
      bodyHtml: `
        <p style="margin:0 0 16px;font-size:15px;color:#44403c;">
          Hi ${escapeHtml(user.name ?? 'there')},
        </p>
        <p style="margin:0 0 16px;font-size:15px;color:#44403c;">
          Your gift link hasn't been claimed yet and will expire on <strong>${expiryDate}</strong>.
        </p>
        <p style="margin:0 0 24px;font-size:15px;color:#44403c;">
          Share the link with your recipient before it expires. If it expires, the credit will be refunded to your wallet.
        </p>
      `,
      ctaUrl: `${APP_URL}/wallet`,
      ctaLabel: 'View Gift Links',
    })

    await sendEmail({
      to: user.email,
      subject: `Your gift link expires on ${expiryDate}`,
      html,
    })
    giftLinkWarnings++
  }

  // 3. Credit expired notifications (credits that expired today)
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)

  const recentlyExpiredCredits = await db
    .select({
      amount: storeCreditTransactions.amount,
      walletId: storeCreditTransactions.walletId,
    })
    .from(storeCreditTransactions)
    .where(
      and(
        eq(storeCreditTransactions.type, 'expired'),
        between(storeCreditTransactions.createdAt, oneDayAgo, now),
      ),
    )

  const expiredByWallet = new Map<string, number>()
  for (const tx of recentlyExpiredCredits) {
    const prev = expiredByWallet.get(tx.walletId) ?? 0
    expiredByWallet.set(tx.walletId, prev + Math.abs(Number(tx.amount)))
  }

  for (const [walletId, totalExpired] of expiredByWallet) {
    let user = walletUserMap.get(walletId)
    if (!user) {
      const [row] = await db
        .select({
          userId: storeCreditWallets.userId,
          email: users.email,
          name: users.name,
        })
        .from(storeCreditWallets)
        .innerJoin(users, eq(users.id, storeCreditWallets.userId))
        .where(eq(storeCreditWallets.id, walletId))
        .limit(1)
      if (!row) continue
      user = row
      walletUserMap.set(walletId, user)
    }

    const amount = formatPrice(String(totalExpired.toFixed(2)), 'NGN')

    const html = buildNotificationEmailHtml({
      headerTitle: 'Store Credit Expired',
      bodyHtml: `
        <p style="margin:0 0 16px;font-size:15px;color:#44403c;">
          Hi ${escapeHtml(user.name ?? 'there')},
        </p>
        <p style="margin:0 0 16px;font-size:15px;color:#44403c;">
          <strong>${amount}</strong> of your store credit has expired and been removed from your wallet.
        </p>
        <p style="margin:0 0 24px;font-size:15px;color:#44403c;">
          Store credits are valid for 12 months from the date of deposit. You can always add more credit to your wallet.
        </p>
      `,
      ctaUrl: `${APP_URL}/wallet`,
      ctaLabel: 'View Wallet',
    })

    await sendEmail({
      to: user.email,
      subject: `${amount} store credit has expired`,
      html,
    })
    creditExpiredNotices++
  }

  // 4. Gift link expired + refunded notifications
  const recentlyExpiredLinks = await db
    .select({
      id: giftLinks.id,
      createdByUserId: giftLinks.createdByUserId,
    })
    .from(giftLinks)
    .where(
      and(
        eq(giftLinks.status, 'expired'),
        lt(giftLinks.expiresAt, now),
        // Only links that expired in the last 24 hours
        gt(giftLinks.expiresAt, oneDayAgo),
      ),
    )

  for (const link of recentlyExpiredLinks) {
    const [user] = await db
      .select({ email: users.email, name: users.name })
      .from(users)
      .where(eq(users.id, link.createdByUserId))
      .limit(1)

    if (!user) continue

    const html = buildNotificationEmailHtml({
      headerTitle: 'Gift Link Expired — Credit Refunded',
      bodyHtml: `
        <p style="margin:0 0 16px;font-size:15px;color:#44403c;">
          Hi ${escapeHtml(user.name ?? 'there')},
        </p>
        <p style="margin:0 0 16px;font-size:15px;color:#44403c;">
          Your gift link expired because it wasn't claimed in time. The store credit has been refunded to your wallet.
        </p>
        <p style="margin:0 0 24px;font-size:15px;color:#44403c;">
          You can send a new gift link or use the credit for your own purchases.
        </p>
      `,
      ctaUrl: `${APP_URL}/wallet`,
      ctaLabel: 'View Wallet',
    })

    await sendEmail({
      to: user.email,
      subject: 'Your gift link expired — credit refunded to wallet',
      html,
    })
    giftLinkExpiredNotices++
  }

  return {
    creditWarnings,
    giftLinkWarnings,
    creditExpiredNotices,
    giftLinkExpiredNotices,
    timestamp: new Date().toISOString(),
  }
}
