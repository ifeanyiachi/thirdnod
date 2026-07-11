import { createFileRoute } from '@tanstack/react-router'
import { eq, and, lt, gt, isNotNull, notInArray } from 'drizzle-orm'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import { storeCreditTransactions, storeCreditWallets } from '@/lib/db/schema'
import { debitWallet } from '@/lib/store-credit.functions'

export const Route = createFileRoute('/api/cron/credit-expiry')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        const result = await expireCredits()
        return Response.json(result)
      },
    },
  },
})

async function expireCredits() {
  const now = new Date()

  const expiredTxs = await db
    .select({
      id: storeCreditTransactions.id,
      walletId: storeCreditTransactions.walletId,
      amount: storeCreditTransactions.amount,
    })
    .from(storeCreditTransactions)
    .where(
      and(
        gt(storeCreditTransactions.amount, '0'),
        isNotNull(storeCreditTransactions.expiresAt),
        lt(storeCreditTransactions.expiresAt, now),
        notInArray(storeCreditTransactions.type, ['expired']),
      ),
    )

  let expired = 0

  for (const tx of expiredTxs) {
    const alreadyExpired = await db
      .select({ id: storeCreditTransactions.id })
      .from(storeCreditTransactions)
      .where(
        and(
          eq(storeCreditTransactions.type, 'expired'),
          eq(storeCreditTransactions.referenceType, 'credit_expiry'),
          eq(storeCreditTransactions.referenceId, tx.id),
        ),
      )
      .limit(1)

    if (alreadyExpired.length > 0) continue

    const [wallet] = await db
      .select({ userId: storeCreditWallets.userId, balance: storeCreditWallets.balance })
      .from(storeCreditWallets)
      .where(eq(storeCreditWallets.id, tx.walletId))
      .limit(1)

    if (!wallet) continue

    const amount = Number(tx.amount)
    if (amount <= 0) continue

    const debitAmount = Math.min(amount, Number(wallet.balance))
    if (debitAmount <= 0) continue

    try {
      await debitWallet({
        userId: wallet.userId,
        amount: debitAmount,
        txType: 'expired',
        referenceType: 'credit_expiry',
        referenceId: tx.id,
        description: `Store credit expired`,
      })
      expired++
    } catch {
      // Insufficient balance — skip
    }
  }

  return { expired, timestamp: new Date().toISOString() }
}
