import { and, eq, sql } from 'drizzle-orm'
import { db } from '../db'
import { workspaceMembers, pointsTransactions } from '../db/schema'

export async function awardPoints(opts: {
  workspaceId: string
  memberId: string
  balanceType: 'allowance' | 'redeemable'
  type: 'allowance_grant' | 'given' | 'received' | 'vote_given' | 'vote_received' | 'redeemed' | 'refund' | 'adjustment' | 'expired' | 'highlight_given' | 'highlight_received' | 'milestone_awarded' | 'badge_bonus' | 'award_winner' | 'award_nominee' | 'bonus_given' | 'bonus_received'
  points: number
  nodId?: string
  refType?: string
  refId?: string
  tx?: Pick<typeof db, 'execute' | 'insert' | 'select'>
}) {
  const d = opts.tx ?? db
  // Unqualified column identifier — Postgres rejects a table-qualified column
  // on the left of SET (e.g. `SET "workspace_members"."col" = …`).
  const bal = sql.identifier(
    opts.balanceType === 'allowance'
      ? 'points_allowance_remaining'
      : 'points_redeemable_balance',
  )

  const [lockedMember] = await d
    .select({
      id: workspaceMembers.id,
      allowance: workspaceMembers.pointsAllowanceRemaining,
      redeemable: workspaceMembers.pointsRedeemableBalance,
    })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.id, opts.memberId),
        eq(workspaceMembers.workspaceId, opts.workspaceId),
      ),
    )
    .for('update')
    .limit(1)

  if (!lockedMember) throw new Error('Member not found')

  if (opts.refType && opts.refId) {
    const [existing] = await d
      .select({
        id: pointsTransactions.id,
        points: pointsTransactions.points,
      })
      .from(pointsTransactions)
      .where(
        and(
          eq(pointsTransactions.workspaceId, opts.workspaceId),
          eq(pointsTransactions.memberId, opts.memberId),
          eq(pointsTransactions.balanceType, opts.balanceType),
          eq(pointsTransactions.type, opts.type),
          eq(pointsTransactions.refType, opts.refType),
          eq(pointsTransactions.refId, opts.refId),
        ),
      )
      .limit(1)

    if (existing) {
      return {
        newBalance: Number(
          opts.balanceType === 'allowance'
            ? lockedMember.allowance
            : lockedMember.redeemable,
        ),
      }
    }
  }

  const result = await d.execute(
    sql`UPDATE workspace_members
        SET ${bal} = ${bal} + ${opts.points},
            updated_at = now()
        WHERE id = ${opts.memberId}
          AND workspace_id = ${opts.workspaceId}
          AND ${bal} + ${opts.points} >= 0
          RETURNING id, ${bal} as new_balance`
  )

  const updated = result.rows[0] as { id: string; new_balance: number } | undefined
  if (!updated) {
    throw new Error(
      opts.balanceType === 'allowance'
        ? 'Insufficient allowance'
        : 'Insufficient redeemable balance',
    )
  }

  if (opts.balanceType === 'redeemable' && opts.points > 0) {
    await d.execute(
      sql`UPDATE workspace_members SET points_earned_lifetime = points_earned_lifetime + ${opts.points}, updated_at = now() WHERE id = ${opts.memberId}`
    )
  }

  await d.insert(pointsTransactions).values({
    workspaceId: opts.workspaceId,
    memberId: opts.memberId,
    balanceType: opts.balanceType,
    type: opts.type,
    points: opts.points,
    nodId: opts.nodId ?? null,
    refType: opts.refType ?? null,
    refId: opts.refId ?? null,
  })

  return { newBalance: Number(updated.new_balance) }
}
