import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    select: vi.fn(),
    execute: vi.fn(),
    insert: vi.fn(),
  },
}))

vi.mock('../db', () => ({ db: mockDb }))
vi.mock('../db/schema', () => ({
  workspaceMembers: {
    id: 'workspace_members.id',
    workspaceId: 'workspace_members.workspace_id',
    pointsAllowanceRemaining: 'workspace_members.points_allowance_remaining',
    pointsRedeemableBalance: 'workspace_members.points_redeemable_balance',
  },
  pointsTransactions: {
    id: 'points_transactions.id',
    workspaceId: 'points_transactions.workspace_id',
    memberId: 'points_transactions.member_id',
    balanceType: 'points_transactions.balance_type',
    type: 'points_transactions.type',
    points: 'points_transactions.points',
    refType: 'points_transactions.ref_type',
    refId: 'points_transactions.ref_id',
  },
}))

function selectChain(rows: unknown[]) {
  const chain: Record<string, ReturnType<typeof vi.fn>> = {
    from: vi.fn(),
    where: vi.fn(),
    for: vi.fn(),
    limit: vi.fn(),
  }
  chain.from.mockReturnValue(chain)
  chain.where.mockReturnValue(chain)
  chain.for.mockReturnValue(chain)
  chain.limit.mockResolvedValue(rows)
  return chain
}

function insertChain() {
  return { values: vi.fn().mockResolvedValue(undefined) }
}

import { awardPoints } from './points'

describe('awardPoints Phase 1 protections', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects a member ID from another workspace before mutating balances', async () => {
    mockDb.select.mockReturnValue(selectChain([]))

    await expect(
      awardPoints({
        workspaceId: 'workspace-alpha',
        memberId: 'member-from-beta',
        balanceType: 'redeemable',
        type: 'given',
        points: 10,
      }),
    ).rejects.toThrow('Member not found')

    expect(mockDb.execute).not.toHaveBeenCalled()
    expect(mockDb.insert).not.toHaveBeenCalled()
  })

  it('returns the existing ledger result on an idempotent replay', async () => {
    mockDb.select
      .mockReturnValueOnce(selectChain([
        { id: 'member-alpha', allowance: 80, redeemable: 125 },
      ]))
      .mockReturnValueOnce(selectChain([
        { id: 'points-tx-1', points: 25 },
      ]))

    const result = await awardPoints({
      workspaceId: 'workspace-alpha',
      memberId: 'member-alpha',
      balanceType: 'redeemable',
      type: 'given',
      points: 25,
      refType: 'phase1-test',
      refId: '00000000-0000-4000-8000-000000000201',
    })

    expect(result).toEqual({ newBalance: 125 })
    expect(mockDb.execute).not.toHaveBeenCalled()
    expect(mockDb.insert).not.toHaveBeenCalled()
  })

  it('updates the scoped balance and writes one ledger row for a new transfer', async () => {
    mockDb.select
      .mockReturnValueOnce(selectChain([
        { id: 'member-alpha', allowance: 80, redeemable: 125 },
      ]))
      .mockReturnValueOnce(selectChain([]))
    mockDb.execute
      .mockResolvedValueOnce({ rows: [{ id: 'member-alpha', new_balance: 150 }] })
      .mockResolvedValueOnce({ rows: [] })
    mockDb.insert.mockReturnValue(insertChain())

    const result = await awardPoints({
      workspaceId: 'workspace-alpha',
      memberId: 'member-alpha',
      balanceType: 'redeemable',
      type: 'received',
      points: 25,
      refType: 'recognition',
      refId: '00000000-0000-4000-8000-000000000202',
    })

    expect(result).toEqual({ newBalance: 150 })
    expect(mockDb.execute).toHaveBeenCalledTimes(2)
    expect(mockDb.insert).toHaveBeenCalledTimes(1)
  })
})
