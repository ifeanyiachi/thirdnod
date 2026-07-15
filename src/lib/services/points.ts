import { eq, sql } from 'drizzle-orm'
import { db } from '../db'
import { workspaceMembers, pointsTransactions } from '../db/schema'

export async function awardPoints(opts: {
  workspaceId: string
  memberId: string
  balanceType: 'allowance' | 'redeemable'
  type: 'allowance_grant' | 'given' | 'received' | 'vote_given' | 'vote_received' | 'redeemed' | 'refund' | 'adjustment' | 'expired' | 'spotlight_given' | 'spotlight_received' | 'milestone_awarded' | 'badge_bonus' | 'award_winner' | 'award_nominee' | 'challenge_participation' | 'challenge_completion' | 'challenge_team_win'
  points: number
  nodId?: string
  refType?: string
  refId?: string
  tx?: Pick<typeof db, 'execute' | 'insert' | 'select'>
}) {
  const d = opts.tx ?? db
  const col = opts.balanceType === 'allowance'
    ? workspaceMembers.pointsAllowanceRemaining
    : workspaceMembers.pointsRedeemableBalance

  const result = await d.execute(
    sql`UPDATE workspace_members
        SET ${col} = ${col} + ${opts.points},
            updated_at = now()
        WHERE id = ${opts.memberId}
          AND ${col} + ${opts.points} >= 0
        RETURNING id, ${col} as new_balance`
  )

  const updated = result.rows[0] as { id: string; new_balance: number } | undefined
  if (!updated) {
    const [member] = await d
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.id, opts.memberId))
      .limit(1)

    if (!member) throw new Error('Member not found')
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
