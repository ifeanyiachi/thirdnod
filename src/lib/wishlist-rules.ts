/** Pure rules for wishlist purchases, kept free of db access so they can be unit-tested. */

/** A checkout for an item older than this is cancelled by the stale_order_check event. */
export const WISHLIST_CHECKOUT_HOLD_MS = 30 * 60 * 1000

/** Position for a newly added item: one past the current highest, or 0 for an empty list. */
export function nextDisplayOrder(currentMax: number | null | undefined): number {
  return (currentMax ?? -1) + 1
}

export type StoreItemPurchaseInput = {
  item: { itemType: 'store' | 'custom'; isFulfilled: boolean | null; productId: string | null }
  product: { status: string | null; basePrice: string | null; salePrice: string | null } | null
  ownerId: string
  buyerId: string
  isVisible: boolean
  /** A pending payment for this item made within WISHLIST_CHECKOUT_HOLD_MS, if any. */
  pendingPayment: { userId: string; orderId: string; paymentId: string } | null
}

export type StoreItemPurchaseDecision =
  | { kind: 'error'; message: string }
  | { kind: 'resume'; orderId: string; paymentId: string }
  | { kind: 'create'; amount: string }

/**
 * Decides whether a store wishlist item can be bought now and at what price.
 * The price always comes from the live product, never the copy saved on the item.
 */
export function decideStoreItemPurchase(input: StoreItemPurchaseInput): StoreItemPurchaseDecision {
  const { item, product } = input
  if (!input.isVisible) return { kind: 'error', message: 'This wishlist is not available' }
  if (item.itemType !== 'store') return { kind: 'error', message: 'Only store items can be purchased' }
  if (item.isFulfilled) return { kind: 'error', message: 'This item has already been fulfilled' }
  if (input.ownerId === input.buyerId) {
    return { kind: 'error', message: 'You cannot purchase your own wishlist item' }
  }
  if (!item.productId || !product || product.status !== 'active') {
    return { kind: 'error', message: 'This item is no longer available in the store' }
  }

  if (input.pendingPayment) {
    if (input.pendingPayment.userId === input.buyerId) {
      return {
        kind: 'resume',
        orderId: input.pendingPayment.orderId,
        paymentId: input.pendingPayment.paymentId,
      }
    }
    return {
      kind: 'error',
      message: 'Someone is already checking out this gift. Try again in a few minutes.',
    }
  }

  const price = Number(product.salePrice ?? product.basePrice)
  if (!Number.isFinite(price) || price <= 0) return { kind: 'error', message: 'Item has no valid price' }
  return { kind: 'create', amount: price.toFixed(2) }
}
