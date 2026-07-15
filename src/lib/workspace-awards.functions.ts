import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc, sql, count, inArray, ne } from 'drizzle-orm'
import { db } from './db'
import {
  awardPrograms,
  awardProgramCycles,
  awardProgramJudges,
  awardNominations,
  awardNominationVotes,
  workspaceMembers,
  users,
  nods,
  nodRecipients,
} from './db/schema'
import {
  requireWorkspaceMember,
  requireWorkspaceAdmin,
} from './workspace-auth'
import { createNotification } from './notification.functions'
import { awardPoints } from './services/points'
import { generateSlug } from './slug'

type EligibilityRule = {
  departments?: string[]
  minTenureMonths?: number
  excludeManagers?: boolean
  excludeAdmins?: boolean
  specificMemberIds?: string[]
}

function serializeProgram(row: typeof awardPrograms.$inferSelect) {
  const { eligibilityRule, ...rest } = row
  return {
    ...rest,
    eligibilityRule: (eligibilityRule as EligibilityRule) ?? null,
  }
}

// ── Shared schemas ──

const eligibilityRuleSchema = z
  .object({
    departments: z.array(z.string()).optional(),
    minTenureMonths: z.number().int().min(0).optional(),
    excludeManagers: z.boolean().optional(),
    excludeAdmins: z.boolean().optional(),
    specificMemberIds: z.array(z.uuid()).optional(),
  })
  .optional()

// ── 1. Program Management (admin) ──

export const createAwardProgram = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        name: z.string().min(1).max(255),
        description: z.string().max(2000).optional(),
        emoji: z.string().max(10).optional(),
        selectionMode: z.enum(['judge_panel', 'open_vote']),
        recurrence: z.enum(['one_time', 'monthly', 'quarterly', 'annual']),
        maxNominationsPerMember: z.number().int().min(1).max(20).default(1),
        selfNominationAllowed: z.boolean().default(false),
        eligibilityRule: eligibilityRuleSchema,
        pointsForWinner: z.number().int().min(0).default(0),
        pointsForNominees: z.number().int().min(0).default(0),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { session: _s, workspace, member } =
      await requireWorkspaceAdmin(data.slug)

    const [program] = await db
      .insert(awardPrograms)
      .values({
        workspaceId: workspace.id,
        name: data.name,
        description: data.description,
        emoji: data.emoji,
        selectionMode: data.selectionMode,
        recurrence: data.recurrence,
        maxNominationsPerMember: data.maxNominationsPerMember,
        selfNominationAllowed: data.selfNominationAllowed,
        eligibilityRule: data.eligibilityRule,
        pointsForWinner: data.pointsForWinner,
        pointsForNominees: data.pointsForNominees,
        createdByMemberId: member.id,
      })
      .returning()

    return serializeProgram(program)
  })

export const updateAwardProgram = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        programId: z.uuid(),
        name: z.string().min(1).max(255).optional(),
        description: z.string().max(2000).optional(),
        emoji: z.string().max(10).optional(),
        selectionMode: z.enum(['judge_panel', 'open_vote']).optional(),
        recurrence: z
          .enum(['one_time', 'monthly', 'quarterly', 'annual'])
          .optional(),
        maxNominationsPerMember: z.number().int().min(1).max(20).optional(),
        selfNominationAllowed: z.boolean().optional(),
        eligibilityRule: eligibilityRuleSchema,
        pointsForWinner: z.number().int().min(0).optional(),
        pointsForNominees: z.number().int().min(0).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [program] = await db
      .select()
      .from(awardPrograms)
      .where(
        and(
          eq(awardPrograms.id, data.programId),
          eq(awardPrograms.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!program) throw new Error('Program not found')

    if (
      program.currentCycleId &&
      (data.selectionMode || data.recurrence)
    ) {
      const [activeCycle] = await db
        .select()
        .from(awardProgramCycles)
        .where(
          and(
            eq(awardProgramCycles.id, program.currentCycleId),
            ne(awardProgramCycles.status, 'completed'),
          ),
        )
        .limit(1)

      if (activeCycle) {
        throw new Error(
          'Cannot change selectionMode or recurrence while a cycle is active',
        )
      }
    }

    const { slug: _slug, programId: _pid, ...updates } = data
    const [updated] = await db
      .update(awardPrograms)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(awardPrograms.id, data.programId))
      .returning()

    return serializeProgram(updated)
  })

export const deleteAwardProgram = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        programId: z.uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [program] = await db
      .select()
      .from(awardPrograms)
      .where(
        and(
          eq(awardPrograms.id, data.programId),
          eq(awardPrograms.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!program) throw new Error('Program not found')

    if (program.currentCycleId) {
      const [activeCycle] = await db
        .select()
        .from(awardProgramCycles)
        .where(
          and(
            eq(awardProgramCycles.id, program.currentCycleId),
            ne(awardProgramCycles.status, 'completed'),
          ),
        )
        .limit(1)

      if (activeCycle) {
        await db
          .update(awardNominations)
          .set({ status: 'rejected', updatedAt: new Date() })
          .where(eq(awardNominations.cycleId, activeCycle.id))

        await db
          .update(awardProgramCycles)
          .set({ status: 'completed', updatedAt: new Date() })
          .where(eq(awardProgramCycles.id, activeCycle.id))
      }
    }

    await db
      .update(awardPrograms)
      .set({ status: 'archived', updatedAt: new Date() })
      .where(eq(awardPrograms.id, data.programId))

    return { success: true }
  })

export const getAwardPrograms = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        status: z
          .enum(['draft', 'active', 'paused', 'archived'])
          .optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const isAdmin = member.role === 'workspace_admin'

    const conditions = [eq(awardPrograms.workspaceId, workspace.id)]

    if (data.status) {
      conditions.push(eq(awardPrograms.status, data.status))
    } else if (!isAdmin) {
      conditions.push(
        inArray(awardPrograms.status, ['active', 'paused']),
      )
    }

    const programs = await db
      .select()
      .from(awardPrograms)
      .where(and(...conditions))
      .orderBy(desc(awardPrograms.createdAt))

    const programsWithCycles = await Promise.all(
      programs.map(async (p) => {
        let currentCycle = null
        let nominationCount = 0

        if (p.currentCycleId) {
          const [cycle] = await db
            .select()
            .from(awardProgramCycles)
            .where(eq(awardProgramCycles.id, p.currentCycleId))
            .limit(1)

          if (cycle) {
            currentCycle = cycle

            const [result] = await db
              .select({ count: count() })
              .from(awardNominations)
              .where(eq(awardNominations.cycleId, cycle.id))

            nominationCount = result?.count ?? 0
          }
        }

        return { ...serializeProgram(p), currentCycle, nominationCount }
      }),
    )

    return programsWithCycles
  })

export const getAwardProgram = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        programId: z.uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const isAdmin = member.role === 'workspace_admin'

    const [program] = await db
      .select()
      .from(awardPrograms)
      .where(
        and(
          eq(awardPrograms.id, data.programId),
          eq(awardPrograms.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!program) throw new Error('Program not found')
    if (!isAdmin && (program.status === 'draft' || program.status === 'archived')) {
      throw new Error('Program not found')
    }

    let currentCycle = null
    let nominations: Array<{
      id: string
      nomineeMemberId: string
      nomineeName: string
      nomineeAvatar: string | null
      nomineeJobTitle: string | null
      nomineeDepartment: string | null
      reason: string
      status: string | null
      nominatorName: string
      nominationCount: number
      voteCount: number
      createdAt: Date | null
    }> = []
    let judges: Array<{
      id: string
      memberId: string
      memberName: string
      memberAvatar: string | null
    }> = []

    if (program.currentCycleId) {
      const [cycle] = await db
        .select()
        .from(awardProgramCycles)
        .where(eq(awardProgramCycles.id, program.currentCycleId))
        .limit(1)

      currentCycle = cycle ?? null

      if (cycle) {
        const canSeeNominations =
          isAdmin ||
          cycle.status === 'voting_open' ||
          cycle.status === 'completed'

        if (canSeeNominations) {
          const rawNominations = await db.execute(
            sql`SELECT
              an.id,
              an.nominee_member_id AS "nomineeMemberId",
              nu.name AS "nomineeName",
              nu.image AS "nomineeAvatar",
              nwm.job_title AS "nomineeJobTitle",
              nwm.department AS "nomineeDepartment",
              an.reason,
              an.status,
              ru.name AS "nominatorName",
              an.created_at AS "createdAt"
            FROM award_nominations an
            JOIN workspace_members nwm ON an.nominee_member_id = nwm.id
            JOIN users nu ON nwm.user_id = nu.id
            JOIN workspace_members rwm ON an.nominator_member_id = rwm.id
            JOIN users ru ON rwm.user_id = ru.id
            WHERE an.cycle_id = ${cycle.id}
            ORDER BY an.created_at DESC`,
          )

          type NomRow = {
            id: string
            nomineeMemberId: string
            nomineeName: string
            nomineeAvatar: string | null
            nomineeJobTitle: string | null
            nomineeDepartment: string | null
            reason: string
            status: string | null
            nominatorName: string
            createdAt: Date | null
          }

          const rows = rawNominations.rows as NomRow[]

          const nomineeMap = new Map<
            string,
            (typeof nominations)[number]
          >()

          for (const n of rows) {
            const existing = nomineeMap.get(n.nomineeMemberId)
            if (existing) {
              existing.nominationCount++
              existing.reason += `\n---\n${n.reason}`
            } else {
              nomineeMap.set(n.nomineeMemberId, {
                ...n,
                nominationCount: 1,
                voteCount: 0,
              })
            }
          }

          if (
            isAdmin ||
            cycle.status === 'completed'
          ) {
            const votesByNominee = await db
              .select({
                nomineeMemberId: awardNominations.nomineeMemberId,
                votes: count(),
              })
              .from(awardNominationVotes)
              .innerJoin(
                awardNominations,
                eq(
                  awardNominationVotes.nominationId,
                  awardNominations.id,
                ),
              )
              .where(eq(awardNominations.cycleId, cycle.id))
              .groupBy(awardNominations.nomineeMemberId)

            for (const vc of votesByNominee) {
              const nom = nomineeMap.get(vc.nomineeMemberId)
              if (nom) nom.voteCount = vc.votes
            }
          }

          nominations = Array.from(nomineeMap.values())
        }

        if (program.selectionMode === 'judge_panel') {
          const judgeRows = await db
            .select({
              id: awardProgramJudges.id,
              memberId: awardProgramJudges.memberId,
              memberName: users.name,
              memberAvatar: users.image,
            })
            .from(awardProgramJudges)
            .innerJoin(
              workspaceMembers,
              eq(awardProgramJudges.memberId, workspaceMembers.id),
            )
            .innerJoin(users, eq(workspaceMembers.userId, users.id))
            .where(eq(awardProgramJudges.cycleId, cycle.id))

          judges = judgeRows
        }
      }
    }

    const pastCycles = await db
      .select()
      .from(awardProgramCycles)
      .where(
        and(
          eq(awardProgramCycles.programId, program.id),
          eq(awardProgramCycles.status, 'completed'),
        ),
      )
      .orderBy(desc(awardProgramCycles.cycleNumber))

    return { program: serializeProgram(program), currentCycle, nominations, judges, pastCycles }
  })

export const activateProgram = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        programId: z.uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [program] = await db
      .select()
      .from(awardPrograms)
      .where(
        and(
          eq(awardPrograms.id, data.programId),
          eq(awardPrograms.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!program) throw new Error('Program not found')
    if (program.status !== 'draft')
      throw new Error('Only draft programs can be activated')

    const [updated] = await db
      .update(awardPrograms)
      .set({ status: 'active', updatedAt: new Date() })
      .where(eq(awardPrograms.id, data.programId))
      .returning()

    return serializeProgram(updated)
  })

export const pauseProgram = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        programId: z.uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [program] = await db
      .select()
      .from(awardPrograms)
      .where(
        and(
          eq(awardPrograms.id, data.programId),
          eq(awardPrograms.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!program) throw new Error('Program not found')
    if (program.status !== 'active')
      throw new Error('Only active programs can be paused')

    const [updated] = await db
      .update(awardPrograms)
      .set({ status: 'paused', updatedAt: new Date() })
      .where(eq(awardPrograms.id, data.programId))
      .returning()

    return serializeProgram(updated)
  })

export const resumeProgram = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        programId: z.uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [program] = await db
      .select()
      .from(awardPrograms)
      .where(
        and(
          eq(awardPrograms.id, data.programId),
          eq(awardPrograms.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!program) throw new Error('Program not found')
    if (program.status !== 'paused')
      throw new Error('Only paused programs can be resumed')

    const [updated] = await db
      .update(awardPrograms)
      .set({ status: 'active', updatedAt: new Date() })
      .where(eq(awardPrograms.id, data.programId))
      .returning()

    return serializeProgram(updated)
  })

// ── 2. Cycle Management (admin) ──

export const startNewCycle = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        programId: z.uuid(),
        nominationStartDate: z.iso.datetime(),
        nominationEndDate: z.iso.datetime(),
        votingStartDate: z.iso.datetime().optional(),
        votingEndDate: z.iso.datetime().optional(),
        judgeIds: z.array(z.uuid()).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceAdmin(data.slug)

    const [program] = await db
      .select()
      .from(awardPrograms)
      .where(
        and(
          eq(awardPrograms.id, data.programId),
          eq(awardPrograms.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!program) throw new Error('Program not found')
    if (program.status !== 'active')
      throw new Error('Program must be active to start a cycle')

    if (program.currentCycleId) {
      const [existing] = await db
        .select()
        .from(awardProgramCycles)
        .where(
          and(
            eq(awardProgramCycles.id, program.currentCycleId),
            ne(awardProgramCycles.status, 'completed'),
          ),
        )
        .limit(1)

      if (existing)
        throw new Error('A cycle is already in progress for this program')
    }

    const [maxCycle] = await db
      .select({ max: sql<number>`COALESCE(MAX(cycle_number), 0)` })
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.programId, data.programId))

    const cycleNumber = (maxCycle?.max ?? 0) + 1

    const [cycle] = await db
      .insert(awardProgramCycles)
      .values({
        programId: data.programId,
        cycleNumber,
        status: 'nominations_open',
        nominationStartDate: new Date(data.nominationStartDate),
        nominationEndDate: new Date(data.nominationEndDate),
        votingStartDate: data.votingStartDate
          ? new Date(data.votingStartDate)
          : null,
        votingEndDate: data.votingEndDate
          ? new Date(data.votingEndDate)
          : null,
      })
      .returning()

    await db
      .update(awardPrograms)
      .set({ currentCycleId: cycle.id, updatedAt: new Date() })
      .where(eq(awardPrograms.id, data.programId))

    if (
      program.selectionMode === 'judge_panel' &&
      data.judgeIds?.length
    ) {
      await db.insert(awardProgramJudges).values(
        data.judgeIds.map((jid) => ({
          cycleId: cycle.id,
          memberId: jid,
          addedByMemberId: member.id,
        })),
      )

      for (const jid of data.judgeIds) {
        const [judge] = await db
          .select({ userId: workspaceMembers.userId })
          .from(workspaceMembers)
          .where(eq(workspaceMembers.id, jid))
          .limit(1)

        if (judge) {
          createNotification({
            userId: judge.userId,
            type: 'judge_assigned',
            title: 'Judge Assignment',
            body: `You've been added as a judge for ${program.name}. Review nominations when judging begins.`,
            data: {
              workspaceId: workspace.id,
              workspaceSlug: data.slug,
              programId: program.id,
              cycleId: cycle.id,
              programName: program.name,
            },
          }).catch(console.error)
        }
      }
    }

    const eligibleMembers = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    for (const m of eligibleMembers) {
      createNotification({
        userId: m.userId,
        type: 'nominations_open',
        title: 'Nominations Open',
        body: `${program.name} is now accepting nominations. Nominate a colleague!`,
        data: {
          workspaceId: workspace.id,
          workspaceSlug: data.slug,
          programId: program.id,
          cycleId: cycle.id,
          programName: program.name,
        },
      }).catch(console.error)
    }

    return cycle
  })

export const extendNominationDeadline = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        cycleId: z.uuid(),
        newEndDate: z.iso.datetime(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    await requireWorkspaceAdmin(data.slug)

    const [cycle] = await db
      .select()
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.id, data.cycleId))
      .limit(1)

    if (!cycle) throw new Error('Cycle not found')
    if (cycle.status !== 'nominations_open')
      throw new Error('Can only extend during nominations phase')

    const newEnd = new Date(data.newEndDate)
    if (newEnd <= cycle.nominationEndDate)
      throw new Error('New date must be after current deadline')

    const [updated] = await db
      .update(awardProgramCycles)
      .set({ nominationEndDate: newEnd, updatedAt: new Date() })
      .where(eq(awardProgramCycles.id, data.cycleId))
      .returning()

    return updated
  })

export const transitionCycleToVoting = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        cycleId: z.uuid(),
        votingEndDate: z.iso.datetime().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [cycle] = await db
      .select()
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.id, data.cycleId))
      .limit(1)

    if (!cycle) throw new Error('Cycle not found')
    if (cycle.status !== 'nominations_open')
      throw new Error('Cycle must be in nominations_open status')

    const [program] = await db
      .select()
      .from(awardPrograms)
      .where(eq(awardPrograms.id, cycle.programId))
      .limit(1)

    if (!program || program.selectionMode !== 'open_vote')
      throw new Error('Program must use open_vote selection mode')

    const [nomCount] = await db
      .select({ count: count() })
      .from(awardNominations)
      .where(eq(awardNominations.cycleId, data.cycleId))

    if ((nomCount?.count ?? 0) < 2)
      throw new Error('At least 2 nominations required to start voting')

    const now = new Date()
    const [updated] = await db
      .update(awardProgramCycles)
      .set({
        status: 'voting_open',
        votingStartDate: now,
        votingEndDate: data.votingEndDate
          ? new Date(data.votingEndDate)
          : null,
        updatedAt: now,
      })
      .where(eq(awardProgramCycles.id, data.cycleId))
      .returning()

    const eligibleMembers = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    for (const m of eligibleMembers) {
      createNotification({
        userId: m.userId,
        type: 'voting_open',
        title: 'Voting Open',
        body: `Voting is now open for ${program.name}. Cast your vote!`,
        data: {
          workspaceId: workspace.id,
          workspaceSlug: data.slug,
          programId: program.id,
          cycleId: cycle.id,
          programName: program.name,
        },
      }).catch(console.error)
    }

    return updated
  })

export const transitionCycleToJudging = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        cycleId: z.uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    await requireWorkspaceAdmin(data.slug)

    const [cycle] = await db
      .select()
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.id, data.cycleId))
      .limit(1)

    if (!cycle) throw new Error('Cycle not found')
    if (cycle.status !== 'nominations_open')
      throw new Error('Cycle must be in nominations_open status')

    const [program] = await db
      .select()
      .from(awardPrograms)
      .where(eq(awardPrograms.id, cycle.programId))
      .limit(1)

    if (!program || program.selectionMode !== 'judge_panel')
      throw new Error('Program must use judge_panel selection mode')

    const [judgeCount] = await db
      .select({ count: count() })
      .from(awardProgramJudges)
      .where(eq(awardProgramJudges.cycleId, data.cycleId))

    if ((judgeCount?.count ?? 0) < 1)
      throw new Error('At least 1 judge must be assigned')

    const [updated] = await db
      .update(awardProgramCycles)
      .set({ status: 'judging', updatedAt: new Date() })
      .where(eq(awardProgramCycles.id, data.cycleId))
      .returning()

    return updated
  })

export const closeCycle = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        cycleId: z.uuid(),
        winnerId: z.uuid().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    await requireWorkspaceAdmin(data.slug)

    const [cycle] = await db
      .select()
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.id, data.cycleId))
      .limit(1)

    if (!cycle) throw new Error('Cycle not found')
    if (cycle.status !== 'voting_open' && cycle.status !== 'judging')
      throw new Error('Cycle must be in voting or judging phase')

    const [program] = await db
      .select()
      .from(awardPrograms)
      .where(eq(awardPrograms.id, cycle.programId))
      .limit(1)

    if (!program) throw new Error('Program not found')

    let winnerMemberId: string

    if (program.selectionMode === 'judge_panel') {
      if (!data.winnerId)
        throw new Error('winnerId required for judge panel mode')
      winnerMemberId = data.winnerId
    } else {
      if (data.winnerId) {
        winnerMemberId = data.winnerId
      } else {
        const votesByNominee = await db
          .select({
            nomineeMemberId: awardNominations.nomineeMemberId,
            votes: count(),
          })
          .from(awardNominationVotes)
          .innerJoin(
            awardNominations,
            eq(awardNominationVotes.nominationId, awardNominations.id),
          )
          .where(eq(awardNominations.cycleId, data.cycleId))
          .groupBy(awardNominations.nomineeMemberId)
          .orderBy(desc(count()))

        if (votesByNominee.length === 0)
          throw new Error('No votes cast')

        if (
          votesByNominee.length > 1 &&
          votesByNominee[0].votes === votesByNominee[1].votes
        ) {
          throw new Error(
            'Tie detected — provide winnerId to break the tie',
          )
        }

        winnerMemberId = votesByNominee[0].nomineeMemberId
      }
    }

    await db
      .update(awardNominations)
      .set({ status: 'winner', updatedAt: new Date() })
      .where(
        and(
          eq(awardNominations.cycleId, data.cycleId),
          eq(awardNominations.nomineeMemberId, winnerMemberId),
        ),
      )

    const [updated] = await db
      .update(awardProgramCycles)
      .set({
        winnerId: winnerMemberId,
        status: 'completed',
        updatedAt: new Date(),
      })
      .where(eq(awardProgramCycles.id, data.cycleId))
      .returning()

    return updated
  })

// ── 3. Nominations ──

export const submitNomination = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        cycleId: z.uuid(),
        nomineeMemberId: z.uuid(),
        reason: z.string().min(10).max(2000),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceMember(
      data.slug,
    )

    const [cycle] = await db
      .select()
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.id, data.cycleId))
      .limit(1)

    if (!cycle) throw new Error('Cycle not found')
    if (cycle.status !== 'nominations_open')
      throw new Error('Nominations are not open')
    if (new Date() > cycle.nominationEndDate)
      throw new Error('Nomination deadline has passed')

    const [program] = await db
      .select()
      .from(awardPrograms)
      .where(eq(awardPrograms.id, cycle.programId))
      .limit(1)

    if (!program) throw new Error('Program not found')

    if (!program.selfNominationAllowed && member.id === data.nomineeMemberId)
      throw new Error('Self-nomination is not allowed for this program')

    const [existingCount] = await db
      .select({ count: count() })
      .from(awardNominations)
      .where(
        and(
          eq(awardNominations.cycleId, data.cycleId),
          eq(awardNominations.nominatorMemberId, member.id),
        ),
      )

    if (
      (existingCount?.count ?? 0) >=
      (program.maxNominationsPerMember ?? 1)
    )
      throw new Error('Maximum nominations reached for this cycle')

    // Check nominee is not a judge in this cycle
    if (program.selectionMode === 'judge_panel') {
      const [isJudge] = await db
        .select()
        .from(awardProgramJudges)
        .where(
          and(
            eq(awardProgramJudges.cycleId, data.cycleId),
            eq(awardProgramJudges.memberId, data.nomineeMemberId),
          ),
        )
        .limit(1)

      if (isJudge)
        throw new Error('Cannot nominate a judge in this cycle')
    }

    // Eligibility check
    if (program.eligibilityRule) {
      const rule = program.eligibilityRule as {
        departments?: string[]
        minTenureMonths?: number
        excludeManagers?: boolean
        excludeAdmins?: boolean
        specificMemberIds?: string[]
      }

      const [nominee] = await db
        .select({
          department: workspaceMembers.department,
          role: workspaceMembers.role,
          employmentStartDate: workspaceMembers.employmentStartDate,
        })
        .from(workspaceMembers)
        .where(eq(workspaceMembers.id, data.nomineeMemberId))
        .limit(1)

      if (!nominee) throw new Error('Nominee not found')

      if (rule.specificMemberIds?.length) {
        if (!rule.specificMemberIds.includes(data.nomineeMemberId))
          throw new Error('Nominee is not eligible for this program')
      } else {
        if (
          rule.departments?.length &&
          (!nominee.department ||
            !rule.departments.includes(nominee.department))
        )
          throw new Error('Nominee department is not eligible')

        if (rule.minTenureMonths && nominee.employmentStartDate) {
          const startDate = new Date(nominee.employmentStartDate)
          const monthsDiff =
            (Date.now() - startDate.getTime()) / (1000 * 60 * 60 * 24 * 30)
          if (monthsDiff < rule.minTenureMonths)
            throw new Error('Nominee does not meet tenure requirement')
        }

        if (rule.excludeManagers && nominee.role === 'manager')
          throw new Error('Managers are not eligible for this program')
        if (rule.excludeAdmins && nominee.role === 'workspace_admin')
          throw new Error('Admins are not eligible for this program')
      }
    }

    const [nomination] = await db
      .insert(awardNominations)
      .values({
        cycleId: data.cycleId,
        nominatorMemberId: member.id,
        nomineeMemberId: data.nomineeMemberId,
        reason: data.reason,
      })
      .returning()

    // Notify nominee
    const [nomineeUser] = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.id, data.nomineeMemberId))
      .limit(1)

    if (nomineeUser) {
      createNotification({
        userId: nomineeUser.userId,
        type: 'nomination_received',
        title: 'You Were Nominated!',
        body: `${session.user.name} nominated you for ${program.name}!`,
        data: {
          workspaceId: workspace.id,
          workspaceSlug: data.slug,
          programId: program.id,
          cycleId: cycle.id,
          programName: program.name,
          nominatorName: session.user.name,
        },
      }).catch(console.error)
    }

    return nomination
  })

export const withdrawNomination = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        nominationId: z.uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    const [nomination] = await db
      .select()
      .from(awardNominations)
      .where(eq(awardNominations.id, data.nominationId))
      .limit(1)

    if (!nomination) throw new Error('Nomination not found')
    if (nomination.nominatorMemberId !== member.id)
      throw new Error('Only the nominator can withdraw')

    const [cycle] = await db
      .select()
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.id, nomination.cycleId))
      .limit(1)

    if (!cycle || cycle.status !== 'nominations_open')
      throw new Error('Can only withdraw during nominations phase')

    await db
      .delete(awardNominations)
      .where(eq(awardNominations.id, data.nominationId))

    return { success: true }
  })

export const getNominations = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        cycleId: z.uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    const isAdmin = member.role === 'workspace_admin'

    const [cycle] = await db
      .select()
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.id, data.cycleId))
      .limit(1)

    if (!cycle) throw new Error('Cycle not found')

    if (
      !isAdmin &&
      cycle.status === 'nominations_open'
    ) {
      // Members can only see their own nominations during the nomination phase
      return db
        .select({
          id: awardNominations.id,
          nomineeMemberId: awardNominations.nomineeMemberId,
          nomineeName: users.name,
          reason: awardNominations.reason,
          status: awardNominations.status,
          createdAt: awardNominations.createdAt,
        })
        .from(awardNominations)
        .innerJoin(
          workspaceMembers,
          eq(awardNominations.nomineeMemberId, workspaceMembers.id),
        )
        .innerJoin(users, eq(workspaceMembers.userId, users.id))
        .where(
          and(
            eq(awardNominations.cycleId, data.cycleId),
            eq(awardNominations.nominatorMemberId, member.id),
          ),
        )
        .orderBy(desc(awardNominations.createdAt))
    }

    return db
      .select({
        id: awardNominations.id,
        nomineeMemberId: awardNominations.nomineeMemberId,
        nomineeName: users.name,
        reason: awardNominations.reason,
        status: awardNominations.status,
        createdAt: awardNominations.createdAt,
      })
      .from(awardNominations)
      .innerJoin(
        workspaceMembers,
        eq(awardNominations.nomineeMemberId, workspaceMembers.id),
      )
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(eq(awardNominations.cycleId, data.cycleId))
      .orderBy(desc(awardNominations.createdAt))
  })

export const getMyNominations = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z
      .object({ slug: z.string().min(1) })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const given = await db
      .select({
        id: awardNominations.id,
        programName: awardPrograms.name,
        programEmoji: awardPrograms.emoji,
        cycleNumber: awardProgramCycles.cycleNumber,
        cycleStatus: awardProgramCycles.status,
        nomineeName: users.name,
        reason: awardNominations.reason,
        status: awardNominations.status,
        createdAt: awardNominations.createdAt,
      })
      .from(awardNominations)
      .innerJoin(
        awardProgramCycles,
        eq(awardNominations.cycleId, awardProgramCycles.id),
      )
      .innerJoin(
        awardPrograms,
        eq(awardProgramCycles.programId, awardPrograms.id),
      )
      .innerJoin(
        workspaceMembers,
        eq(awardNominations.nomineeMemberId, workspaceMembers.id),
      )
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(
        and(
          eq(awardNominations.nominatorMemberId, member.id),
          eq(awardPrograms.workspaceId, workspace.id),
        ),
      )
      .orderBy(desc(awardNominations.createdAt))

    const received = await db
      .select({
        id: awardNominations.id,
        programName: awardPrograms.name,
        programEmoji: awardPrograms.emoji,
        cycleNumber: awardProgramCycles.cycleNumber,
        cycleStatus: awardProgramCycles.status,
        nominatorName: users.name,
        reason: awardNominations.reason,
        status: awardNominations.status,
        createdAt: awardNominations.createdAt,
      })
      .from(awardNominations)
      .innerJoin(
        awardProgramCycles,
        eq(awardNominations.cycleId, awardProgramCycles.id),
      )
      .innerJoin(
        awardPrograms,
        eq(awardProgramCycles.programId, awardPrograms.id),
      )
      .innerJoin(
        workspaceMembers,
        eq(awardNominations.nominatorMemberId, workspaceMembers.id),
      )
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(
        and(
          eq(awardNominations.nomineeMemberId, member.id),
          eq(awardPrograms.workspaceId, workspace.id),
        ),
      )
      .orderBy(desc(awardNominations.createdAt))

    return { given, received }
  })

// ── 4. Voting (open vote mode) ──

export const castVote = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        nominationId: z.uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    const [nomination] = await db
      .select()
      .from(awardNominations)
      .where(eq(awardNominations.id, data.nominationId))
      .limit(1)

    if (!nomination) throw new Error('Nomination not found')

    if (nomination.nomineeMemberId === member.id)
      throw new Error('Cannot vote for yourself')

    const [cycle] = await db
      .select()
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.id, nomination.cycleId))
      .limit(1)

    if (!cycle || cycle.status !== 'voting_open')
      throw new Error('Voting is not open')
    if (cycle.votingEndDate && new Date() > cycle.votingEndDate)
      throw new Error('Voting deadline has passed')

    const [existing] = await db
      .select()
      .from(awardNominationVotes)
      .where(
        and(
          eq(awardNominationVotes.nominationId, data.nominationId),
          eq(awardNominationVotes.voterMemberId, member.id),
        ),
      )
      .limit(1)

    if (existing) throw new Error('Already voted for this nomination')

    await db.insert(awardNominationVotes).values({
      nominationId: data.nominationId,
      voterMemberId: member.id,
    })

    return { success: true }
  })

export const removeVote = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        nominationId: z.uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    const [nomination] = await db
      .select()
      .from(awardNominations)
      .where(eq(awardNominations.id, data.nominationId))
      .limit(1)

    if (!nomination) throw new Error('Nomination not found')

    const [cycle] = await db
      .select()
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.id, nomination.cycleId))
      .limit(1)

    if (!cycle || cycle.status !== 'voting_open')
      throw new Error('Voting is not open')

    await db
      .delete(awardNominationVotes)
      .where(
        and(
          eq(awardNominationVotes.nominationId, data.nominationId),
          eq(awardNominationVotes.voterMemberId, member.id),
        ),
      )

    return { success: true }
  })

export const getVoteCounts = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        cycleId: z.uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    const isAdmin = member.role === 'workspace_admin'

    const [cycle] = await db
      .select()
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.id, data.cycleId))
      .limit(1)

    if (!cycle) throw new Error('Cycle not found')
    if (!isAdmin && cycle.status !== 'completed')
      throw new Error('Vote counts are only visible after completion')

    return db
      .select({
        nomineeMemberId: awardNominations.nomineeMemberId,
        nomineeName: users.name,
        votes: count(),
      })
      .from(awardNominationVotes)
      .innerJoin(
        awardNominations,
        eq(awardNominationVotes.nominationId, awardNominations.id),
      )
      .innerJoin(
        workspaceMembers,
        eq(awardNominations.nomineeMemberId, workspaceMembers.id),
      )
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(eq(awardNominations.cycleId, data.cycleId))
      .groupBy(awardNominations.nomineeMemberId, users.name)
      .orderBy(desc(count()))
  })

// ── 5. Judging (judge panel mode) ──

export const addJudge = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        cycleId: z.uuid(),
        memberId: z.uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceAdmin(data.slug)

    const [cycle] = await db
      .select()
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.id, data.cycleId))
      .limit(1)

    if (!cycle) throw new Error('Cycle not found')
    if (cycle.status === 'completed')
      throw new Error('Cannot add judges to a completed cycle')

    const [isNominee] = await db
      .select()
      .from(awardNominations)
      .where(
        and(
          eq(awardNominations.cycleId, data.cycleId),
          eq(awardNominations.nomineeMemberId, data.memberId),
        ),
      )
      .limit(1)

    if (isNominee)
      throw new Error('Cannot add a nominee as a judge')

    await db.insert(awardProgramJudges).values({
      cycleId: data.cycleId,
      memberId: data.memberId,
      addedByMemberId: member.id,
    })

    const [judgeUser] = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.id, data.memberId))
      .limit(1)

    if (judgeUser) {
      const [program] = await db
        .select()
        .from(awardPrograms)
        .where(eq(awardPrograms.id, cycle.programId))
        .limit(1)

      createNotification({
        userId: judgeUser.userId,
        type: 'judge_assigned',
        title: 'Judge Assignment',
        body: `You've been added as a judge for ${program?.name ?? 'an award program'}. Review nominations when judging begins.`,
        data: {
          workspaceId: workspace.id,
          workspaceSlug: data.slug,
          programId: cycle.programId,
          cycleId: data.cycleId,
          programName: program?.name,
        },
      }).catch(console.error)
    }

    return { success: true }
  })

export const removeJudge = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        cycleId: z.uuid(),
        memberId: z.uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    await requireWorkspaceAdmin(data.slug)

    const [cycle] = await db
      .select()
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.id, data.cycleId))
      .limit(1)

    if (!cycle) throw new Error('Cycle not found')
    if (cycle.status === 'completed')
      throw new Error('Cannot remove judges from a completed cycle')

    await db
      .delete(awardProgramJudges)
      .where(
        and(
          eq(awardProgramJudges.cycleId, data.cycleId),
          eq(awardProgramJudges.memberId, data.memberId),
        ),
      )

    return { success: true }
  })

export const shortlistNomination = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        nominationId: z.uuid(),
        shortlisted: z.boolean(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    const [nomination] = await db
      .select()
      .from(awardNominations)
      .where(eq(awardNominations.id, data.nominationId))
      .limit(1)

    if (!nomination) throw new Error('Nomination not found')

    const [cycle] = await db
      .select()
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.id, nomination.cycleId))
      .limit(1)

    if (!cycle || cycle.status !== 'judging')
      throw new Error('Cycle must be in judging phase')

    const isAdmin = member.role === 'workspace_admin'
    if (!isAdmin) {
      const [isJudge] = await db
        .select()
        .from(awardProgramJudges)
        .where(
          and(
            eq(awardProgramJudges.cycleId, nomination.cycleId),
            eq(awardProgramJudges.memberId, member.id),
          ),
        )
        .limit(1)

      if (!isJudge) throw new Error('Not authorized to shortlist')
    }

    await db
      .update(awardNominations)
      .set({
        status: data.shortlisted ? 'shortlisted' : 'pending',
        updatedAt: new Date(),
      })
      .where(eq(awardNominations.id, data.nominationId))

    return { success: true }
  })

export const selectWinner = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        cycleId: z.uuid(),
        nominationId: z.uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    await requireWorkspaceAdmin(data.slug)

    const [cycle] = await db
      .select()
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.id, data.cycleId))
      .limit(1)

    if (!cycle) throw new Error('Cycle not found')
    if (cycle.status !== 'judging')
      throw new Error('Cycle must be in judging phase')

    const [nomination] = await db
      .select()
      .from(awardNominations)
      .where(
        and(
          eq(awardNominations.id, data.nominationId),
          eq(awardNominations.cycleId, data.cycleId),
        ),
      )
      .limit(1)

    if (!nomination) throw new Error('Nomination not found in this cycle')

    await db
      .update(awardNominations)
      .set({ status: 'winner', updatedAt: new Date() })
      .where(eq(awardNominations.id, data.nominationId))

    await db
      .update(awardNominations)
      .set({ status: 'rejected', updatedAt: new Date() })
      .where(
        and(
          eq(awardNominations.cycleId, data.cycleId),
          ne(awardNominations.id, data.nominationId),
          ne(awardNominations.status, 'shortlisted'),
        ),
      )

    await db
      .update(awardProgramCycles)
      .set({
        winnerId: nomination.nomineeMemberId,
        status: 'completed',
        updatedAt: new Date(),
      })
      .where(eq(awardProgramCycles.id, data.cycleId))

    return { success: true }
  })

// ── 6. Winner Announcement ──

export const announceWinner = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        cycleId: z.uuid(),
        customMessage: z.string().max(2000).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceAdmin(data.slug)

    const [cycle] = await db
      .select()
      .from(awardProgramCycles)
      .where(eq(awardProgramCycles.id, data.cycleId))
      .limit(1)

    if (!cycle) throw new Error('Cycle not found')
    if (cycle.status !== 'completed')
      throw new Error('Cycle must be completed before announcing')
    if (!cycle.winnerId) throw new Error('No winner selected')
    if (cycle.winnerAnnouncedAt)
      throw new Error('Winner has already been announced')

    const [program] = await db
      .select()
      .from(awardPrograms)
      .where(eq(awardPrograms.id, cycle.programId))
      .limit(1)

    if (!program) throw new Error('Program not found')

    const [winner] = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
        name: users.name,
        avatarUrl: users.image,
        email: users.email,
        jobTitle: workspaceMembers.jobTitle,
        status: workspaceMembers.status,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(eq(workspaceMembers.id, cycle.winnerId))
      .limit(1)

    if (!winner) throw new Error('Winner member not found')

    const [winningNomination] = await db
      .select()
      .from(awardNominations)
      .where(
        and(
          eq(awardNominations.cycleId, data.cycleId),
          eq(awardNominations.nomineeMemberId, cycle.winnerId),
          eq(awardNominations.status, 'winner'),
        ),
      )
      .limit(1)

    const reason = winningNomination?.reason ?? ''

    const emoji = program.emoji ?? '🏆'
    let messageBody = `<p>${emoji} <strong>${winner.name}</strong> has won <strong>${program.name}</strong>!</p>`
    if (reason) messageBody += `<p>${reason}</p>`
    if (data.customMessage) messageBody += `<p>${data.customMessage}</p>`
    if ((program.pointsForWinner ?? 0) > 0)
      messageBody += `<p>🎉 +${program.pointsForWinner} points awarded!</p>`

    const now = new Date()
    const nodSlug = generateSlug(
      `${program.name} winner ${winner.name}`,
    )

    const awardMeta = {
      programId: program.id,
      cycleId: cycle.id,
      winnerId: cycle.winnerId,
      programName: program.name,
      programEmoji: program.emoji,
      reason,
      pointsAwarded: program.pointsForWinner ?? 0,
    }

    const [feedPost] = await db
      .insert(nods)
      .values({
        senderId: session.user.id,
        workspaceId: workspace.id,
        status: 'published',
        nodType: 'individual',
        postType: 'nomination_winner',
        messageBody,
        summary: `${winner.name} won ${program.name}`,
        customization: awardMeta,
        metadata: awardMeta,
        slug: nodSlug,
        hiddenFromWall: false,
        publishedAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: nods.id })

    await db.insert(nodRecipients).values({
      nodId: feedPost.id,
      recipientName: winner.name ?? '',
      email: winner.email,
      claimedByUserId: winner.userId,
      sendPhysicalCopy: false,
    })

    // Award points to winner
    if ((program.pointsForWinner ?? 0) > 0 && winner.status === 'active') {
      await awardPoints({
        workspaceId: workspace.id,
        memberId: winner.memberId,
        balanceType: 'redeemable',
        type: 'award_winner',
        points: program.pointsForWinner!,
        nodId: feedPost.id,
        refType: 'award_cycle',
        refId: cycle.id,
      })
    }

    // Award points to nominees (excluding winner)
    if ((program.pointsForNominees ?? 0) > 0) {
      const nominees = await db
        .select({
          nomineeMemberId: awardNominations.nomineeMemberId,
        })
        .from(awardNominations)
        .innerJoin(
          workspaceMembers,
          eq(awardNominations.nomineeMemberId, workspaceMembers.id),
        )
        .where(
          and(
            eq(awardNominations.cycleId, data.cycleId),
            ne(awardNominations.nomineeMemberId, cycle.winnerId!),
            eq(workspaceMembers.status, 'active'),
          ),
        )
        .groupBy(awardNominations.nomineeMemberId)

      for (const n of nominees) {
        await awardPoints({
          workspaceId: workspace.id,
          memberId: n.nomineeMemberId,
          balanceType: 'redeemable',
          type: 'award_nominee',
          points: program.pointsForNominees!,
          nodId: feedPost.id,
          refType: 'award_cycle',
          refId: cycle.id,
        })
      }
    }

    await db
      .update(awardProgramCycles)
      .set({
        winnerAnnouncedAt: now,
        feedPostId: feedPost.id,
        updatedAt: now,
      })
      .where(eq(awardProgramCycles.id, data.cycleId))

    // Notify winner
    createNotification({
      userId: winner.userId,
      type: 'award_winner',
      title: `You Won ${program.name}!`,
      body: `Congratulations! You won ${program.name}!${(program.pointsForWinner ?? 0) > 0 ? ` +${program.pointsForWinner} points` : ''}`,
      data: {
        workspaceId: workspace.id,
        workspaceSlug: data.slug,
        programId: program.id,
        cycleId: cycle.id,
        programName: program.name,
        pointsAwarded: program.pointsForWinner,
      },
    }).catch(console.error)

    // Notify all workspace members
    const allMembers = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.status, 'active'),
          ne(workspaceMembers.userId, winner.userId),
        ),
      )

    for (const m of allMembers) {
      createNotification({
        userId: m.userId,
        type: 'award_winner_announced',
        title: `${program.name} Winner`,
        body: `${winner.name} won ${program.name}! Check out the announcement.`,
        data: {
          workspaceId: workspace.id,
          workspaceSlug: data.slug,
          programId: program.id,
          cycleId: cycle.id,
          programName: program.name,
          winnerName: winner.name,
        },
      }).catch(console.error)
    }

    return { feedPostId: feedPost.id }
  })

// ── 7. Hall of Fame ──

export const getHallOfFame = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        programId: z.uuid().optional(),
        limit: z.number().int().min(1).max(100).default(20),
        offset: z.number().int().min(0).default(0),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const conditions = [
      eq(awardPrograms.workspaceId, workspace.id),
      eq(awardProgramCycles.status, 'completed'),
      sql`${awardProgramCycles.winnerId} IS NOT NULL`,
      sql`${awardProgramCycles.winnerAnnouncedAt} IS NOT NULL`,
    ]

    if (data.programId) {
      conditions.push(eq(awardPrograms.id, data.programId))
    }

    const winners = await db
      .select({
        programName: awardPrograms.name,
        programEmoji: awardPrograms.emoji,
        cycleNumber: awardProgramCycles.cycleNumber,
        nominationStartDate: awardProgramCycles.nominationStartDate,
        nominationEndDate: awardProgramCycles.nominationEndDate,
        winnerName: users.name,
        winnerAvatarUrl: users.image,
        winnerJobTitle: workspaceMembers.jobTitle,
        announcedAt: awardProgramCycles.winnerAnnouncedAt,
        pointsAwarded: awardPrograms.pointsForWinner,
      })
      .from(awardProgramCycles)
      .innerJoin(
        awardPrograms,
        eq(awardProgramCycles.programId, awardPrograms.id),
      )
      .innerJoin(
        workspaceMembers,
        eq(awardProgramCycles.winnerId, workspaceMembers.id),
      )
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(and(...conditions))
      .orderBy(desc(awardProgramCycles.winnerAnnouncedAt))
      .limit(data.limit)
      .offset(data.offset)

    // Get winning reasons
    const enriched = await Promise.all(
      winners.map(async (w) => {
        const [nomination] = await db
          .select({ reason: awardNominations.reason })
          .from(awardNominations)
          .innerJoin(
            awardProgramCycles,
            eq(awardNominations.cycleId, awardProgramCycles.id),
          )
          .innerJoin(
            workspaceMembers,
            eq(awardProgramCycles.winnerId, workspaceMembers.id),
          )
          .innerJoin(users, eq(workspaceMembers.userId, users.id))
          .where(
            and(
              eq(awardNominations.status, 'winner'),
              eq(users.name, w.winnerName),
            ),
          )
          .limit(1)

        return { ...w, reason: nomination?.reason ?? '' }
      }),
    )

    return enriched
  })

// ── 8. Analytics (admin) ──

export const getAwardProgramAnalytics = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        programId: z.uuid(),
        cycleId: z.uuid().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [program] = await db
      .select()
      .from(awardPrograms)
      .where(
        and(
          eq(awardPrograms.id, data.programId),
          eq(awardPrograms.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!program) throw new Error('Program not found')

    const nominationCycleIds = data.cycleId
      ? [data.cycleId]
      : (
          await db
            .select({ id: awardProgramCycles.id })
            .from(awardProgramCycles)
            .where(eq(awardProgramCycles.programId, data.programId))
        ).map((c) => c.id)

    if (nominationCycleIds.length === 0) {
      return {
        totalNominations: 0,
        uniqueNominators: 0,
        participationRate: 0,
        departmentBreakdown: [],
        topNominators: [],
        topNominees: [],
        voteParticipationRate: 0,
      }
    }

    const [totalNoms] = await db
      .select({ count: count() })
      .from(awardNominations)
      .where(inArray(awardNominations.cycleId, nominationCycleIds))

    const [uniqueNominators] = await db
      .select({
        count: sql<number>`COUNT(DISTINCT ${awardNominations.nominatorMemberId})`,
      })
      .from(awardNominations)
      .where(inArray(awardNominations.cycleId, nominationCycleIds))

    const [eligibleCount] = await db
      .select({ count: count() })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    const participationRate =
      (eligibleCount?.count ?? 0) > 0
        ? ((uniqueNominators?.count ?? 0) / eligibleCount!.count) * 100
        : 0

    const departmentBreakdown = await db
      .select({
        department: workspaceMembers.department,
        count: count(),
      })
      .from(awardNominations)
      .innerJoin(
        workspaceMembers,
        eq(awardNominations.nomineeMemberId, workspaceMembers.id),
      )
      .where(inArray(awardNominations.cycleId, nominationCycleIds))
      .groupBy(workspaceMembers.department)
      .orderBy(desc(count()))

    const topNominators = await db
      .select({
        memberId: awardNominations.nominatorMemberId,
        name: users.name,
        count: count(),
      })
      .from(awardNominations)
      .innerJoin(
        workspaceMembers,
        eq(awardNominations.nominatorMemberId, workspaceMembers.id),
      )
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(inArray(awardNominations.cycleId, nominationCycleIds))
      .groupBy(awardNominations.nominatorMemberId, users.name)
      .orderBy(desc(count()))
      .limit(10)

    const topNominees = await db
      .select({
        memberId: awardNominations.nomineeMemberId,
        name: users.name,
        count: count(),
      })
      .from(awardNominations)
      .innerJoin(
        workspaceMembers,
        eq(awardNominations.nomineeMemberId, workspaceMembers.id),
      )
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(inArray(awardNominations.cycleId, nominationCycleIds))
      .groupBy(awardNominations.nomineeMemberId, users.name)
      .orderBy(desc(count()))
      .limit(10)

    let voteParticipationRate = 0
    if (program.selectionMode === 'open_vote') {
      const [uniqueVoters] = await db
        .select({
          count: sql<number>`COUNT(DISTINCT ${awardNominationVotes.voterMemberId})`,
        })
        .from(awardNominationVotes)
        .innerJoin(
          awardNominations,
          eq(awardNominationVotes.nominationId, awardNominations.id),
        )
        .where(inArray(awardNominations.cycleId, nominationCycleIds))

      voteParticipationRate =
        (eligibleCount?.count ?? 0) > 0
          ? ((uniqueVoters?.count ?? 0) / eligibleCount!.count) * 100
          : 0
    }

    return {
      totalNominations: totalNoms?.count ?? 0,
      uniqueNominators: uniqueNominators?.count ?? 0,
      participationRate: Math.round(participationRate * 10) / 10,
      departmentBreakdown,
      topNominators,
      topNominees,
      voteParticipationRate:
        Math.round(voteParticipationRate * 10) / 10,
    }
  })

// ── 9. Member vote status (for UI) ──

export const getMyVotes = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        cycleId: z.uuid(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    const votes = await db
      .select({ nominationId: awardNominationVotes.nominationId })
      .from(awardNominationVotes)
      .innerJoin(
        awardNominations,
        eq(awardNominationVotes.nominationId, awardNominations.id),
      )
      .where(
        and(
          eq(awardNominations.cycleId, data.cycleId),
          eq(awardNominationVotes.voterMemberId, member.id),
        ),
      )

    return votes.map((v) => v.nominationId)
  })
