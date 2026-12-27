import { eq } from 'drizzle-orm'
import { hashContributorEmail } from '../contributor-email-hash'
import { db } from '../db'
import { users } from '../db/schema'
import { rateLimit } from '../rate-limit'

const DAY_MS = 24 * 60 * 60_000
const PER_DAY = { nod: 30, invite: 100 }
const PER_ADDRESS = 3

/**
 * Takes one email out of the sender's daily allowance; false when it's used up. Our domain sends
 * these to anyone a person names, so without a limit it could be used for spam, and sign-in codes
 * stop with it if the mail provider blocks us. Accounts get a third of it on their first day.
 */
export async function claimEmail(senderId: string, kind: keyof typeof PER_DAY, to: string): Promise<boolean> {
  const [sender] = await db.select({ createdAt: users.createdAt }).from(users).where(eq(users.id, senderId)).limit(1)
  const isNew = !sender?.createdAt || Date.now() - sender.createdAt.getTime() < DAY_MS
  const allowance = (limit: number) => (isNew ? Math.floor(limit / 3) : limit)

  // name+anything@ is the same inbox.
  const inbox = hashContributorEmail(to.replace(/\+[^@]*@/, '@'))
  const address = await rateLimit({
    name: 'email-to-address',
    key: `${senderId}:${inbox}`,
    limit: allowance(PER_ADDRESS),
    windowMs: DAY_MS,
  })
  if (!address.ok) return false
  return (await rateLimit({ name: `email-${kind}`, key: senderId, limit: allowance(PER_DAY[kind]), windowMs: DAY_MS })).ok
}
