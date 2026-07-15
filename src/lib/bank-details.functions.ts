import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { db } from './db'
import { userBankDetails } from './db/schema'

export const getMyBankDetails = createServerFn({ method: 'GET' }).handler(
  async () => {
    const session = await ensureSession()

    const [details] = await db
      .select({
        bankName: userBankDetails.bankName,
        accountNumber: userBankDetails.accountNumber,
        accountName: userBankDetails.accountName,
      })
      .from(userBankDetails)
      .where(eq(userBankDetails.userId, session.user.id))
      .limit(1)

    return details ?? null
  },
)

const upsertBankDetailsSchema = z.object({
  bankName: z.string().min(1).max(255),
  accountNumber: z.string().min(5).max(20),
  accountName: z.string().min(1).max(255),
})

export const upsertBankDetails = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => upsertBankDetailsSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()

    await db
      .insert(userBankDetails)
      .values({
        userId: session.user.id,
        bankName: data.bankName.trim(),
        accountNumber: data.accountNumber.trim(),
        accountName: data.accountName.trim(),
      })
      .onConflictDoUpdate({
        target: userBankDetails.userId,
        set: {
          bankName: data.bankName.trim(),
          accountNumber: data.accountNumber.trim(),
          accountName: data.accountName.trim(),
          updatedAt: new Date(),
        },
      })

    return { ok: true }
  })
