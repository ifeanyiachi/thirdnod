/**
 * Turns the gift form's draft into the fields `createGroupNod` /
 * `updateGroupNod` store. Pure so the create flow and the dashboard edit
 * send the same shape.
 *
 * "Your own idea" is stored as a `customGiftItems` array (one item for new
 * groups; older groups may hold several and keep them).
 */

export type GiftMode = 'none' | 'individual' | 'collective'

export type GiftSource = 'shop' | 'custom'

export type GiftDraftItem = {
  name: string
  description: string
  price: string
  imageUrl: string | null
}

export type GiftDraft = {
  giftMode: GiftMode
  source: GiftSource
  shopGiftId: string | null
  customItems: GiftDraftItem[]
  goal: string
  fundingAccountDetails: string
}

export type GiftPayload = {
  giftMode: GiftMode
  collectiveGiftId: string | null
  collectiveGiftTarget: number | null
  customGiftItems: { name: string; description?: string; price: number; imageUrl?: string }[] | null
  fundingAccountDetails: string | null
}

function toAmount(value: string): number | null {
  if (value.trim() === '') return null
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : null
}

function validItems(items: GiftDraftItem[]) {
  return items.flatMap((item) => {
    const price = toAmount(item.price)
    if (!item.name.trim() || price === null) return []
    return [
      {
        name: item.name.trim(),
        description: item.description.trim() || undefined,
        price,
        imageUrl: item.imageUrl || undefined,
      },
    ]
  })
}

/** The pledge goal to pre-fill: the shop price, or the own-idea total. */
export function suggestedGoal(draft: GiftDraft, shopPrice: string | null): number | null {
  if (draft.source === 'shop') {
    const price = shopPrice ? toAmount(shopPrice) : null
    return price === null ? null : Math.round(price)
  }
  const items = validItems(draft.customItems)
  return items.length > 0 ? Math.round(items.reduce((sum, i) => sum + i.price, 0)) : null
}

/** A shared gift needs something to chip in on; the other modes are always ready. */
export function isGiftDraftReady(draft: GiftDraft): boolean {
  if (draft.giftMode !== 'collective') return true
  return draft.source === 'shop' ? draft.shopGiftId !== null : validItems(draft.customItems).length > 0
}

export function buildGiftPayload(draft: GiftDraft): GiftPayload {
  if (draft.giftMode !== 'collective') {
    return {
      giftMode: draft.giftMode,
      collectiveGiftId: null,
      collectiveGiftTarget: null,
      customGiftItems: null,
      fundingAccountDetails: null,
    }
  }
  const items = validItems(draft.customItems)
  const goal = toAmount(draft.goal)
  return {
    giftMode: 'collective',
    collectiveGiftId: draft.source === 'shop' ? draft.shopGiftId : null,
    collectiveGiftTarget: goal === null ? null : Math.round(goal),
    customGiftItems: draft.source === 'custom' && items.length > 0 ? items : null,
    fundingAccountDetails: draft.fundingAccountDetails.trim() || null,
  }
}
