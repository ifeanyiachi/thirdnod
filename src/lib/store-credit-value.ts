/** An order line that adds to a wallet instead of being posted. */
export function isStoreCreditLine(line: { itemType: string | null; productType: string | null }): boolean {
  return line.itemType === 'store_credit' || line.productType === 'store_credit'
}

/** What an order line of store credit is worth: its amount for each one bought. */
export function storeCreditValue(line: { storeCreditAmount: string | null; unitPrice: string; quantity: number }): number {
  return Number(line.storeCreditAmount ?? line.unitPrice) * line.quantity
}
