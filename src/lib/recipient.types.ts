import type { PhysicalDeliveryType } from '@/lib/schemas/enums'

export type { PhysicalDeliveryType } from '@/lib/schemas/enums'

export type DeliveryAddress = {
  address: string
  state: string
  country: string
  /** Set on orders to a state priced by area. */
  area?: string
}

export type RecipientDetails = {
  recipientName: string
  email: string
  sendToEmail: boolean
  phoneNumber: string
  isWhatsApp: boolean
  instagramHandle: string
  twitterHandle: string
  facebookProfile: string
  sendPhysicalCopy: boolean
  physicalType: PhysicalDeliveryType | null
  deliveryAddress: DeliveryAddress
  saveAsContact: boolean
  recipientUserId?: string
}

export const EMPTY_RECIPIENT: RecipientDetails = {
  recipientName: '',
  email: '',
  sendToEmail: false,
  phoneNumber: '',
  isWhatsApp: false,
  instagramHandle: '',
  twitterHandle: '',
  facebookProfile: '',
  sendPhysicalCopy: false,
  physicalType: null,
  saveAsContact: false,
  deliveryAddress: {
    address: '',
    state: '',
    country: '',
  },
}
