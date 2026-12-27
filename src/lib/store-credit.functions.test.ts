import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('./auth.functions', () => ({
  ensureSession: vi.fn().mockResolvedValue({
    user: { id: 'user-1', name: 'Test', email: 'test@test.com' },
  }),
}))

const mockTxSelect = vi.fn()
const mockTxInsert = vi.fn()
const mockTxUpdate = vi.fn()

const mockTransaction = vi.fn(async (fn: (tx: unknown) => unknown) =>
  fn({
    // Everything a transaction reads has to go through it: a second connection from inside one can
    // use up the pool. Reading the setting through `db` would leave these mocks unused.
    select: () => ({
      from: (table: object) => ('value' in table ? mockSettingSelect() : mockTxSelect()).from(table),
    }),
    insert: mockTxInsert,
    update: mockTxUpdate,
  }),
)

const mockSettingSelect = vi.fn()

vi.mock('./db', () => ({
  db: {
    transaction: (fn: (tx: unknown) => unknown) => mockTransaction(fn),
  },
}))

vi.mock('./db/schema', async () => {
  return {
    storeCreditWallets: {
      id: 'id',
      userId: 'user_id',
      balance: 'balance',
    },
    storeCreditTransactions: {
      id: 'id',
      walletId: 'wallet_id',
      type: 'type',
      amount: 'amount',
      balanceAfter: 'balance_after',
      createdAt: 'created_at',
    },
    platformSettings: { key: 'key', value: 'value' },
  }
})

function selectChain(rows: unknown[]) {
  const chain: Record<string, unknown> = {}
  chain.from = vi.fn().mockReturnValue(chain)
  chain.where = vi.fn().mockReturnValue(chain)
  chain.for = vi.fn().mockResolvedValue(rows)
  chain.limit = vi.fn().mockResolvedValue(rows)
  chain.orderBy = vi.fn().mockReturnValue(chain)
  chain.offset = vi.fn().mockResolvedValue(rows)
  return chain
}

function insertChain(rows: unknown[]) {
  const chain: Record<string, unknown> = {}
  chain.values = vi.fn().mockReturnValue(chain)
  chain.onConflictDoNothing = vi.fn().mockReturnValue(chain)
  chain.returning = vi.fn().mockResolvedValue(rows)
  return chain
}

function updateChain() {
  const chain: Record<string, unknown> = {}
  chain.set = vi.fn().mockReturnValue(chain)
  chain.where = vi.fn().mockResolvedValue(undefined)
  return chain
}

function setupMaxBalanceMock(amount: number) {
  mockSettingSelect.mockReturnValue(
    selectChain([{ value: { amount, currency: 'NGN' } }]),
  )
}

import { creditWallet, debitWallet } from './store-credit.functions'

describe('creditWallet', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setupMaxBalanceMock(500_000)
  })

  it('should reject non-positive amounts', async () => {
    await expect(
      creditWallet({
        userId: 'user-1',
        amount: 0,
        txType: 'purchase_self',
      }),
    ).rejects.toThrow('Credit amount must be positive')

    await expect(
      creditWallet({
        userId: 'user-1',
        amount: -100,
        txType: 'purchase_self',
      }),
    ).rejects.toThrow('Credit amount must be positive')
  })

  it('should reject if would exceed max balance', async () => {
    setupMaxBalanceMock(100_000)
    mockTxSelect.mockReturnValue(
      selectChain([{ id: 'wallet-1', balance: '90000', userId: 'user-1' }]),
    )

    await expect(
      creditWallet({
        userId: 'user-1',
        amount: 20_000,
        txType: 'purchase_self',
      }),
    ).rejects.toThrow('Would exceed maximum wallet balance')
  })

  it('gives refunded money back even above the max balance', async () => {
    setupMaxBalanceMock(100_000)
    mockTxSelect.mockReturnValue(selectChain([{ id: 'wallet-1', balance: '90000', userId: 'user-1' }]))
    mockTxUpdate.mockReturnValue(updateChain())
    mockTxInsert.mockReturnValue(insertChain([{ id: 'tx-1', walletId: 'wallet-1', type: 'refund', amount: '20000', balanceAfter: '110000' }]))

    const result = await creditWallet({ userId: 'user-1', amount: 20_000, txType: 'refund' })
    expect(result.wallet.balance).toBe(110_000)
  })

  it('should create wallet if none exists and credit it', async () => {
    mockTxSelect.mockReturnValue(selectChain([]))
    mockTxInsert
      .mockReturnValueOnce(
        insertChain([{ id: 'new-wallet', balance: '0', userId: 'user-1' }]),
      )
      .mockReturnValueOnce(
        insertChain([
          {
            id: 'tx-1',
            walletId: 'new-wallet',
            type: 'purchase_self',
            amount: '5000',
            balanceAfter: '5000',
          },
        ]),
      )
    mockTxUpdate.mockReturnValue(updateChain())

    const result = await creditWallet({
      userId: 'user-1',
      amount: 5_000,
      txType: 'purchase_self',
      description: 'Self deposit',
    })

    expect(result.wallet.balance).toBe(5_000)
    expect(result.transaction).toBeDefined()
    expect(result.transaction.amount).toBe('5000')
  })

  it('should credit existing wallet', async () => {
    const wallet = { id: 'wallet-1', balance: '10000', userId: 'user-1' }
    mockTxSelect
      .mockReturnValueOnce(selectChain([]))
      .mockReturnValueOnce(selectChain([wallet]))
      .mockReturnValueOnce(selectChain([]))
    mockTxUpdate.mockReturnValue(updateChain())
    mockTxInsert.mockReturnValue(
      insertChain([
        {
          id: 'tx-1',
          walletId: 'wallet-1',
          type: 'gift_claimed',
          amount: '5000',
          balanceAfter: '15000',
        },
      ]),
    )

    const result = await creditWallet({
      userId: 'user-1',
      amount: 5_000,
      txType: 'gift_claimed',
      referenceType: 'gift_link',
      referenceId: 'link-1',
      description: 'Gift from friend',
    })

    expect(result.wallet.balance).toBe(15_000)
  })

  it('returns the existing transaction when a credit is replayed', async () => {
    const wallet = { id: 'wallet-1', balance: '15000', userId: 'user-1' }
    const existingTransaction = {
      id: 'tx-1',
      walletId: 'wallet-1',
      type: 'gift_claimed',
      amount: '5000',
      balanceAfter: '15000',
    }
    mockTxSelect
      .mockReturnValueOnce(selectChain([]))
      .mockReturnValueOnce(selectChain([wallet]))
      .mockReturnValueOnce(selectChain([existingTransaction]))

    const result = await creditWallet({
      userId: 'user-1',
      amount: 5_000,
      txType: 'gift_claimed',
      referenceType: 'gift_link_item',
      referenceId: 'item-1',
    })

    expect(result.wallet.balance).toBe(15_000)
    expect(result.transaction.id).toBe('tx-1')
    expect(mockTxUpdate).not.toHaveBeenCalled()
    expect(mockTxInsert).not.toHaveBeenCalled()
  })
})

describe('debitWallet', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should reject non-positive amounts', async () => {
    await expect(
      debitWallet({
        userId: 'user-1',
        amount: 0,
        txType: 'checkout_spend',
      }),
    ).rejects.toThrow('Debit amount must be positive')

    await expect(
      debitWallet({
        userId: 'user-1',
        amount: -50,
        txType: 'checkout_spend',
      }),
    ).rejects.toThrow('Debit amount must be positive')
  })

  it('should reject if wallet not found', async () => {
    mockTxSelect.mockReturnValue(selectChain([]))

    await expect(
      debitWallet({
        userId: 'user-1',
        amount: 1_000,
        txType: 'checkout_spend',
      }),
    ).rejects.toThrow('Wallet not found')
  })

  it('should reject if insufficient balance', async () => {
    mockTxSelect.mockReturnValue(
      selectChain([{ id: 'wallet-1', balance: '500', userId: 'user-1' }]),
    )

    await expect(
      debitWallet({
        userId: 'user-1',
        amount: 1_000,
        txType: 'checkout_spend',
      }),
    ).rejects.toThrow('Insufficient balance')
  })

  it('should debit successfully with correct balance', async () => {
    mockTxSelect.mockReturnValue(
      selectChain([{ id: 'wallet-1', balance: '10000', userId: 'user-1' }]),
    )
    mockTxUpdate.mockReturnValue(updateChain())
    mockTxInsert.mockReturnValue(
      insertChain([
        {
          id: 'tx-1',
          walletId: 'wallet-1',
          type: 'checkout_spend',
          amount: '-3000',
          balanceAfter: '7000',
        },
      ]),
    )

    const result = await debitWallet({
      userId: 'user-1',
      amount: 3_000,
      txType: 'checkout_spend',
      description: 'Order payment',
    })

    expect(result.wallet.balance).toBe(7_000)
    expect(result.transaction.amount).toBe('-3000')
  })

  it('should allow exact balance debit', async () => {
    mockTxSelect.mockReturnValue(
      selectChain([{ id: 'wallet-1', balance: '5000', userId: 'user-1' }]),
    )
    mockTxUpdate.mockReturnValue(updateChain())
    mockTxInsert.mockReturnValue(
      insertChain([
        {
          id: 'tx-1',
          walletId: 'wallet-1',
          type: 'checkout_spend',
          amount: '-5000',
          balanceAfter: '0',
        },
      ]),
    )

    const result = await debitWallet({
      userId: 'user-1',
      amount: 5_000,
      txType: 'checkout_spend',
    })

    expect(result.wallet.balance).toBe(0)
  })
})
