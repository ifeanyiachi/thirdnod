import { and, asc, eq, inArray } from 'drizzle-orm'
import { db } from '../db'
import { groupNodContributors, groupNods, productImages, products } from '../db/schema'
import { ANONYMOUS_SIGNER } from '../group-invite-public'

/** One gift as its recipient sees it: never a price or who paid what. */
export type RecipientGift = {
  name: string
  note: string | null
  imageUrl: string | null
  /** Who brought it, when everyone brings their own. */
  from: string | null
  /** A shop product that has to be posted, so it needs an address. */
  delivered: boolean
}

/** Everything in a sent card's gift box: the shared gifts, or what each approved signer brought. */
export async function resolveRecipientGifts(groupId: string): Promise<RecipientGift[]> {
  const [group] = await db
    .select({ giftMode: groupNods.giftMode, collectiveGiftId: groupNods.collectiveGiftId, customGiftItems: groupNods.customGiftItems })
    .from(groupNods)
    .where(eq(groupNods.id, groupId))

  type Entry = { productId: string | null; name: string | null; note: string | null; imageUrl: string | null; from: string | null }
  let entries: Entry[] = []
  if (group?.giftMode === 'collective') {
    entries = group.collectiveGiftId
      ? [{ productId: group.collectiveGiftId, name: null, note: null, imageUrl: null, from: null }]
      : (group.customGiftItems ?? []).map((i) => ({
          productId: i.productId ?? null,
          name: i.name,
          note: i.description || null,
          imageUrl: i.imageUrl ?? null,
          from: null,
        }))
  } else if (group?.giftMode === 'individual') {
    const rows = await db
      .select({ from: groupNodContributors.contributorName, isAnonymous: groupNodContributors.isAnonymous, productId: groupNodContributors.giftProductId, own: groupNodContributors.ownGiftNote })
      .from(groupNodContributors)
      .where(and(eq(groupNodContributors.groupNodId, groupId), eq(groupNodContributors.isApproved, true)))
      .orderBy(asc(groupNodContributors.displayOrder))
    entries = rows
      .filter((r) => r.productId || r.own)
      .map((r) => ({ productId: r.productId, name: r.own, note: null, imageUrl: null, from: r.isAnonymous ? ANONYMOUS_SIGNER : r.from }))
  }

  const ids = entries.flatMap((e) => (e.productId ? [e.productId] : []))
  const rows = ids.length
    ? await db
        .select({ id: products.id, name: products.name, type: products.productType, imageUrl: productImages.imageUrl })
        .from(products)
        .leftJoin(productImages, and(eq(productImages.productId, products.id), eq(productImages.isPrimary, true)))
        .where(inArray(products.id, ids))
    : []
  const byId = new Map(rows.map((r) => [r.id, r]))

  return entries.flatMap((e) => {
    const product = e.productId ? byId.get(e.productId) : undefined
    const name = product?.name ?? e.name
    if (!name) return []
    return [{ name, note: e.note, imageUrl: product?.imageUrl ?? e.imageUrl, from: e.from, delivered: product?.type === 'physical' }]
  })
}
