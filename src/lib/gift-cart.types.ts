export type GiftItem = {
  id: string
  productId: string
  productName: string
  productSlug: string
  imageUrl: string | null
  currencyCode: string
  variantId: string | null
  variantName: string | null
  unitPrice: string
  originalPrice: string | null
  quantity: number
}
