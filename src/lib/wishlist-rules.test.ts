import { describe, expect, it } from 'vitest'
import { decideStoreItemPurchase, nextDisplayOrder, type StoreItemPurchaseInput } from './wishlist-rules'

describe('nextDisplayOrder', () => {
  it('starts an empty list at 0', () => {
    expect(nextDisplayOrder(null)).toBe(0)
    expect(nextDisplayOrder(undefined)).toBe(0)
  })

  it('goes one past the highest position, not the lowest', () => {
    // Items at 0, 1, 2: max() is 2. The old query read the minimum and returned 1, a collision.
    expect(nextDisplayOrder(2)).toBe(3)
  })
})

const base: StoreItemPurchaseInput = {
  item: { itemType: 'store', isFulfilled: false, productId: 'prod-1' },
  product: { status: 'active', basePrice: '150000.00', salePrice: null },
  ownerId: 'owner',
  buyerId: 'buyer',
  isVisible: true,
  pendingPayment: null,
}

describe('decideStoreItemPurchase', () => {
  it('charges the live product price', () => {
    expect(decideStoreItemPurchase(base)).toEqual({ kind: 'create', amount: '150000.00' })
  })

  it('uses the sale price when the product is on sale', () => {
    const input = { ...base, product: { ...base.product!, salePrice: '120000' } }
    expect(decideStoreItemPurchase(input)).toEqual({ kind: 'create', amount: '120000.00' })
  })

  it('refuses a hidden wishlist', () => {
    expect(decideStoreItemPurchase({ ...base, isVisible: false })).toMatchObject({ kind: 'error' })
  })

  it('refuses a product that is no longer active or was deleted', () => {
    const inactive = { ...base, product: { ...base.product!, status: 'archived' } }
    expect(decideStoreItemPurchase(inactive)).toEqual({
      kind: 'error',
      message: 'This item is no longer available in the store',
    })
    expect(decideStoreItemPurchase({ ...base, product: null })).toMatchObject({ kind: 'error' })
    const unlinked = { ...base, item: { ...base.item, productId: null } }
    expect(decideStoreItemPurchase(unlinked)).toMatchObject({ kind: 'error' })
  })

  it('refuses fulfilled items, custom items and buying your own item', () => {
    expect(decideStoreItemPurchase({ ...base, item: { ...base.item, isFulfilled: true } })).toMatchObject({ kind: 'error' })
    expect(decideStoreItemPurchase({ ...base, item: { ...base.item, itemType: 'custom' } })).toMatchObject({ kind: 'error' })
    expect(decideStoreItemPurchase({ ...base, buyerId: 'owner' })).toMatchObject({ kind: 'error' })
  })

  it('blocks a second buyer while someone else is checking out', () => {
    const input = { ...base, pendingPayment: { userId: 'other', orderId: 'o1', paymentId: 'p1' } }
    expect(decideStoreItemPurchase(input)).toEqual({
      kind: 'error',
      message: 'Someone is already checking out this gift. Try again in a few minutes.',
    })
  })

  it('lets the same buyer resume their own pending checkout instead of opening a new one', () => {
    const input = { ...base, pendingPayment: { userId: 'buyer', orderId: 'o1', paymentId: 'p1' } }
    expect(decideStoreItemPurchase(input)).toEqual({ kind: 'resume', orderId: 'o1', paymentId: 'p1' })
  })

  it('refuses a product with no usable price', () => {
    const input = { ...base, product: { ...base.product!, basePrice: '0' } }
    expect(decideStoreItemPurchase(input)).toEqual({ kind: 'error', message: 'Item has no valid price' })
  })
})
