/**
 * The gift box shared by the create flow and the settings panel, and how it maps
 * onto the fields `createGroupNod` / `updateGroupNod` store. Pure, so both send
 * the same shape.
 */

export type GiftMode = 'none' | 'individual' | 'collective'

type StoredGift = { name: string; description?: string; price: number; imageUrl?: string; productId?: string }

export type GiftPayload = {
  giftMode: GiftMode
  collectiveGiftId: string | null
  collectiveGiftTarget: number | null
  customGiftItems: StoredGift[] | null
  fundingAccountDetails: string | null
}

/** One thing in the gift box: a shop product (has `productId`) or a custom gift. */
export type GiftBoxItem = {
  key: string
  productId?: string
  name: string
  note: string
  price: number
  imageUrl: string | null
}

export type GiftBox = {
  items: GiftBoxItem[]
  /** Null until the organizer types their own; the goal is the items' total until then. */
  goal: string | null
  fundingAccountDetails: string
}

/** `createGroupNod` accepts at most this many items. */
export const GIFT_BOX_MAX = 10

export function giftBoxTotal(items: GiftBoxItem[]): number {
  return Math.round(items.reduce((sum, i) => sum + i.price, 0))
}

/** "Rose bouquet", or "Rose bouquet + 2 more". Null for an empty list. */
export function giftLabel(items: { name: string }[] | null | undefined): string | null {
  if (!items?.length) return null
  return items[0]!.name + (items.length > 1 ? ` + ${items.length - 1} more` : '')
}

/**
 * A single shop product is stored as `collectiveGiftId`. Any other mix is
 * stored as `customGiftItems`, where shop items keep their `productId`.
 */
export function buildGiftBoxPayload(giftMode: GiftMode, box: GiftBox): GiftPayload {
  if (giftMode !== 'collective') {
    return { giftMode, collectiveGiftId: null, collectiveGiftTarget: null, customGiftItems: null, fundingAccountDetails: null }
  }
  const product = box.items.length === 1 ? box.items[0]!.productId : undefined
  const typed = box.goal?.trim()
  const goal = typed === undefined ? giftBoxTotal(box.items) : typed === '' ? NaN : Math.round(Number(typed))
  return {
    giftMode,
    collectiveGiftId: product ?? null,
    collectiveGiftTarget: goal >= 0 ? goal : null,
    customGiftItems:
      product || box.items.length === 0
        ? null
        : box.items.map((i) => ({
            name: i.name,
            description: i.note || undefined,
            price: i.price,
            imageUrl: i.imageUrl ?? undefined,
            productId: i.productId,
          })),
    fundingAccountDetails: box.fundingAccountDetails.trim() || null,
  }
}

/** The gift box as last saved. */
export function giftBoxFromGroup(
  group: {
    collectiveGiftId: string | null
    collectiveGiftTarget: number | null
    customGiftItems: StoredGift[] | null
    fundingAccountDetails: string | null
  },
  product: { name: string; imageUrl: string | null; price: string } | null,
): GiftBox {
  const items: GiftBoxItem[] =
    group.collectiveGiftId && product
      ? [{ key: group.collectiveGiftId, productId: group.collectiveGiftId, name: product.name, note: '', price: Number(product.price), imageUrl: product.imageUrl }]
      : (group.customGiftItems ?? []).map((i, index) => ({
          key: i.productId ?? `saved-${index}`,
          productId: i.productId,
          name: i.name,
          note: i.description ?? '',
          price: i.price,
          imageUrl: i.imageUrl ?? null,
        }))
  const target = group.collectiveGiftTarget
  // A goal that matches the total keeps following it.
  const goal = items.length === 0 || target === giftBoxTotal(items) ? null : target === null ? '' : String(target)
  return { items, goal, fundingAccountDetails: group.fundingAccountDetails ?? '' }
}
