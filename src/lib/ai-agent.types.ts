import type { GiftItem } from './gift-cart.types'

export type NodContext = {
  message: string
  recipientName: string
  giftItems: GiftItem[]
}

export type VisibilityConfig = Record<
  string,
  { enabled: boolean; requireAuth: boolean }
>

export type AiPlacement = 'nodCreation' | 'shop' | 'workspaceNods'
