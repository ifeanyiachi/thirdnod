import { createServerFn } from '@tanstack/react-start'
import { eq, ne, and, or, desc, count, sql, isNull } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { db } from './db'
import {
  notes,
  noteRecipients,
  giftCardTransactions,
  users,
} from './db/schema'

export const getDashboardData = createServerFn({ method: 'GET' }).handler(
  async () => {
    const session = await ensureSession()
    const userId = session.user.id
    const userEmail = session.user.email

    const [stats, sentNotes, drafts, receivedNotes] = await Promise.all([
      getStats(userId),
      getSentNotes(userId),
      getDrafts(userId),
      getReceivedNotes(userId, userEmail),
    ])

    return { stats, sentNotes, drafts, receivedNotes }
  },
)

async function getStats(userId: string) {
  const [[sentResult], [receivedResult], [giftCardsResult]] =
    await Promise.all([
      db
        .select({ value: count() })
        .from(notes)
        .where(
          and(
            eq(notes.senderId, userId),
            ne(notes.status, 'draft'),
            isNull(notes.deletedAt),
          ),
        ),
      db
        .select({ value: count() })
        .from(noteRecipients)
        .innerJoin(notes, eq(notes.id, noteRecipients.noteId))
        .where(
          and(
            eq(noteRecipients.claimedByUserId, userId),
            eq(notes.status, 'published'),
          ),
        ),
      db
        .select({ value: count() })
        .from(giftCardTransactions)
        .where(eq(giftCardTransactions.buyerId, userId)),
    ])

  return {
    notesSent: sentResult?.value ?? 0,
    notesReceived: receivedResult?.value ?? 0,
    giftCardsSent: giftCardsResult?.value ?? 0,
  }
}

async function getSentNotes(userId: string) {
  const rows = await db
    .select({
      id: notes.id,
      status: notes.status,
      summary: notes.summary,
      messageBody: notes.messageBody,
      publishedAt: notes.publishedAt,
      createdAt: notes.createdAt,
      recipientName: noteRecipients.recipientName,
      hasGiftCard: sql<boolean>`EXISTS (
        SELECT 1 FROM gift_card_transactions
        WHERE gift_card_transactions.note_id = ${notes.id}
      )`,
    })
    .from(notes)
    .leftJoin(noteRecipients, eq(noteRecipients.noteId, notes.id))
    .where(
      and(
        eq(notes.senderId, userId),
        ne(notes.status, 'draft'),
        isNull(notes.deletedAt),
      ),
    )
    .orderBy(desc(notes.createdAt))
    .limit(20)

  return rows.map((r) => ({
    id: r.id,
    recipientName: r.recipientName ?? 'Someone special',
    summary: r.summary ?? r.messageBody?.slice(0, 80) ?? '',
    status: r.status,
    hasGiftCard: r.hasGiftCard,
    date: r.publishedAt ?? r.createdAt,
  }))
}

async function getDrafts(userId: string) {
  const rows = await db
    .select({
      id: notes.id,
      summary: notes.summary,
      messageBody: notes.messageBody,
      updatedAt: notes.updatedAt,
      recipientName: noteRecipients.recipientName,
    })
    .from(notes)
    .leftJoin(noteRecipients, eq(noteRecipients.noteId, notes.id))
    .where(
      and(
        eq(notes.senderId, userId),
        eq(notes.status, 'draft'),
        isNull(notes.deletedAt),
      ),
    )
    .orderBy(desc(notes.updatedAt))
    .limit(10)

  return rows.map((r) => ({
    id: r.id,
    recipientName: r.recipientName ?? 'Untitled draft',
    summary: r.summary ?? r.messageBody?.slice(0, 80) ?? '',
    updatedAt: r.updatedAt,
  }))
}

async function getReceivedNotes(userId: string, userEmail: string) {
  const rows = await db
    .select({
      id: noteRecipients.id,
      noteId: noteRecipients.noteId,
      senderName: users.name,
      summary: notes.summary,
      messageBody: notes.messageBody,
      publishedAt: notes.publishedAt,
    })
    .from(noteRecipients)
    .innerJoin(notes, eq(notes.id, noteRecipients.noteId))
    .innerJoin(users, eq(users.id, notes.senderId))
    .where(
      and(
        or(
          eq(noteRecipients.claimedByUserId, userId),
          eq(noteRecipients.email, userEmail),
        ),
        eq(notes.status, 'published'),
        isNull(notes.deletedAt),
      ),
    )
    .orderBy(desc(notes.publishedAt))
    .limit(20)

  return rows.map((r) => ({
    id: r.id,
    noteId: r.noteId,
    senderName: r.senderName,
    summary: r.summary ?? r.messageBody?.slice(0, 80) ?? '',
    publishedAt: r.publishedAt,
  }))
}
