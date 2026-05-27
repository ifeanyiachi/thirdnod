export type DeliveryAddress = {
  streetAddress: string
  city: string
  state: string
  country: string
  postalCode: string
}

export type PhysicalDeliveryType = 'printed' | 'handwritten'

export type RecipientDetails = {
  recipientName: string
  email: string
  phoneNumber: string
  instagramHandle: string
  twitterHandle: string
  facebookProfile: string
  sendPhysicalCopy: boolean
  physicalType: PhysicalDeliveryType | null
  deliveryAddress: DeliveryAddress
}

export const EMPTY_RECIPIENT: RecipientDetails = {
  recipientName: '',
  email: '',
  phoneNumber: '',
  instagramHandle: '',
  twitterHandle: '',
  facebookProfile: '',
  sendPhysicalCopy: false,
  physicalType: null,
  deliveryAddress: {
    streetAddress: '',
    city: '',
    state: '',
    country: '',
    postalCode: '',
  },
}
