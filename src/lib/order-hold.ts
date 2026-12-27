/** How long the provider's checkout takes payment. Its default is an hour, longer than we hold an order. */
export const CHECKOUT_MINUTES = 30

/**
 * An unpaid order keeps its stock, wallet credit and discount this long. The extra time over
 * CHECKOUT_MINUTES is for a payment made in the last minute to reach us; later ones are refunded.
 */
export const ORDER_HOLD_MS = (CHECKOUT_MINUTES + 10) * 60_000

/** An unpaid order younger than this is paid again instead of making a second one: its checkout has time left. */
export const ORDER_REUSE_MS = (CHECKOUT_MINUTES - 10) * 60_000
