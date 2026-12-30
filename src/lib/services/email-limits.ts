import { eq } from 'drizzle-orm'
import { hashContributorEmail } from '../contributor-email-hash'
import { db } from '../db'
import { users } from '../db/schema'
import { rateLimit } from '../rate-limit'

const DAY_MS = 24 * 60 * 60_000
const PER_DAY = { nod: 30, invite: 100 }
const PER_ADDRESS = 3
const PER_NUMBER = 20

/**
 * Takes one email out of the sender's daily allowance; false when it's used up. Our domain sends
 * these to anyone a person names, so without a limit it could be used for spam, and sign-in codes
 * stop with it if the mail provider blocks us. Accounts get a third of it on their first day.
 */
export async function claimEmail(senderId: string, kind: keyof typeof PER_DAY, to: string): Promise<boolean> {
  const allowance = await allowanceFor(senderId)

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

/**
 * The same for WhatsApp, by hashed number. One number also gets only so many a day from everyone
 * together. Says whether it's the number or the sender that has had enough.
 */
export async function claimWhatsApp(senderId: string, phoneHash: string): Promise<'ok' | 'limited' | 'number-limited'> {
  const allowance = await allowanceFor(senderId)
  const toNumber = await rateLimit({
    name: 'whatsapp-to-number',
    key: `${senderId}:${phoneHash}`,
    limit: allowance(PER_ADDRESS),
    windowMs: DAY_MS,
  })
  if (!toNumber.ok) return 'number-limited'
  const fromSender = await rateLimit({ name: 'whatsapp-nod', key: senderId, limit: allowance(PER_DAY.nod), windowMs: DAY_MS })
  if (!fromSender.ok) return 'limited'
  const fromEveryone = await rateLimit({ name: 'whatsapp-number', key: phoneHash, limit: PER_NUMBER, windowMs: DAY_MS })
  return fromEveryone.ok ? 'ok' : 'number-limited'
}

/** Accounts get a third of each limit on their first day. */
async function allowanceFor(senderId: string) {
  const [sender] = await db.select({ createdAt: users.createdAt }).from(users).where(eq(users.id, senderId)).limit(1)
  const isNew = !sender?.createdAt || Date.now() - sender.createdAt.getTime() < DAY_MS
  return (limit: number) => (isNew ? Math.floor(limit / 3) : limit)
}
