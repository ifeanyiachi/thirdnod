import { beforeEach, expect, it, vi } from 'vitest'

// Each awaited db query chain resolves to the next queued result, in call order.
const { results } = vi.hoisted(() => ({ results: [] as unknown[] }))
vi.mock('../db', () => {
  const chain = (): unknown =>
    new Proxy({}, {
      get: (_target, prop) => {
        if (prop !== 'then') return () => chain()
        const next = results.shift() ?? []
        return (resolve: (v: unknown) => void) => resolve(next)
      },
    })
  return { db: { select: chain } }
})
vi.mock('../env', () => ({ env: { APP_URL: 'https://thirdnod.test' } }))

import { findGiftForRecipient } from './nod-gift'

const soon = new Date(Date.now() + 60_000)
const goods = { itemType: 'shop_product', productType: 'physical' }
const credit = { itemType: 'store_credit', productType: 'store_credit' }
const order = (values = {}) => ({ id: 'o1', status: 'confirmed', awaitingAddress: false, token: null, linkStatus: null, expiresAt: null, ...values })
const link = (linkStatus: string, values = {}) => order({ token: 'tok', linkStatus, expiresAt: soon, ...values })

beforeEach(() => void (results.length = 0))

it.each([
  ['nothing was bought', undefined, [], null],
  ['only a printed copy was bought', order(), [], null],
  ['the sender gave the address', order(), [goods], { kind: 'delivery' }],
  ['the address is missing', link('pending', { awaitingAddress: true }), [goods], { kind: 'claim', url: 'https://thirdnod.test/gift/tok', needsAddress: true, passwordComing: false }],
  ['it is store credit', link('pending'), [credit], { kind: 'claim', url: 'https://thirdnod.test/gift/tok', needsAddress: false, passwordComing: false }],
  ['its link is still being made', order({ awaitingAddress: true }), [goods], { kind: 'claim', url: null, needsAddress: true, passwordComing: false }],
  ['they already claimed the goods', link('claimed'), [goods], { kind: 'delivery' }],
  ['they already claimed the store credit', link('claimed'), [credit], null],
  ['nobody claimed it in time', link('pending', { awaitingAddress: true, expiresAt: new Date(0) }), [goods], null],
  ['its link was cancelled', link('cancelled', { awaitingAddress: true }), [goods], null],
])('when %s', async (_case, row, items, expected) => {
  results.push(row ? [row] : [], items)
  await expect(findGiftForRecipient('n1')).resolves.toEqual(expected)
})

it('knows when the sender had us send the password', async () => {
  results.push([link('pending')], [credit], [{ id: 'd1' }])
  await expect(findGiftForRecipient('n1')).resolves.toMatchObject({ kind: 'claim', passwordComing: true })
})
