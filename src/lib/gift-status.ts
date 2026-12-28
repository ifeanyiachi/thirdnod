export type GiftStatus = 'pending' | 'claimed' | 'expired' | 'cancelled'

/**
 * Where a gift stands. One still waiting for its address goes with its order: once that is cancelled
 * or refunded there is nothing left to claim, even though the link itself wasn't touched.
 */
export function giftStatus(link: GiftStatus, order: { status: string | null; awaitingAddress: boolean } | undefined): GiftStatus {
  const over = order?.status === 'cancelled' || order?.status === 'refunded'
  return link === 'pending' && order?.awaitingAddress && over ? 'cancelled' : link
}
