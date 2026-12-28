import { createFileRoute, Link } from '@tanstack/react-router'
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  ShoppingBag,
} from 'lucide-react'
import { getOrder } from '@/lib/order.functions'
import { SenderGiftPanel } from '@/components/gifts/gift-share'
import { AppShell } from '@/components/layout/app-shell'
import { getCartItemCount } from '@/lib/cart.functions'
import { Button } from '@/components/ui/app-button'
import { getProfileUrl } from '@/lib/constants'
import { formatPrice } from '@/lib/utils'

type OrderData = Awaited<ReturnType<typeof getOrder>>
type OrderItem = OrderData['items'][number]

export const Route = createFileRoute('/_protected/shop/order/$orderId')({
  loader: async ({ params }) => {
    const [orderData, cartCount] = await Promise.all([
      getOrder({ data: params.orderId }),
      getCartItemCount(),
    ])
    return {
      order: orderData.order,
      items: orderData.items,
      payment: orderData.payment,
      gift: orderData.gift,
      cartCount,
    }
  },
  component: OrderConfirmationPage,
})

function OrderConfirmationPage() {
  const { order, items, payment, gift, cartCount } = Route.useLoaderData()
  const { user, workspaces, walletBalance, wishlistEnabled } = Route.useRouteContext()

  const profileUrl = getProfileUrl(user)

  const address = order.shippingAddress

  const isPending = payment?.status === 'pending'

  return (
    <AppShell
      activePage="shop"
      profileUrl={profileUrl}
      userName={user.name}
      userImage={user.image}
      cartItemCount={cartCount}
      walletBalance={walletBalance}
      workspaces={workspaces}
      wishlistEnabled={wishlistEnabled}
      pageTitle="Order Confirmation"
    >
      <div className="flex-1 px-4 pb-8 pt-5 md:px-8 md:pt-7">
          {/* Success banner */}
          <div className="mx-auto max-w-2xl">
            <div className="flex flex-col items-center text-center">
              {isPending ? (
                <div className="flex size-16 items-center justify-center rounded-full bg-warning-soft">
                  <Clock className="size-8 text-warning-strong" />
                </div>
              ) : (
                <div className="flex size-16 items-center justify-center rounded-full bg-success-soft">
                  <CheckCircle2 className="size-8 text-success-strong" />
                </div>
              )}
              <h1 className="mt-4 text-title-lg text-foreground">
                {isPending ? 'Order Placed' : 'Order Confirmed'}
              </h1>
              <p className="mt-1 text-body text-muted-foreground">
                Order #{order.orderNumber}
              </p>
              {isPending && (
                <p className="mt-2 text-body text-warning-strong">
                  Payment is pending. You'll receive a confirmation once payment is complete.
                </p>
              )}
            </div>

            {/* Order details */}
            <div className="mt-8 space-y-4">
              {gift && <SenderGiftPanel gift={gift} />}

              {/* Items */}
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center gap-2 text-body font-semibold text-foreground">
                  <Package className="size-4" />
                  Items
                </div>
                <div className="mt-3 space-y-3">
                  {items.map((item: OrderItem) => (
                    <div key={item.id} className="flex gap-3">
                      <div className="size-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.productName ?? ''}
                            loading="lazy"
                            decoding="async"
                            className="size-full object-cover"
                          />
                        ) : (
                          <div className="flex size-full items-center justify-center">
                            <ShoppingBag className="size-4 text-muted-foreground/30" />
                          </div>
                        )}
                      </div>
                      <div className="flex flex-1 justify-between">
                        <div>
                          <p className="text-body font-medium text-foreground">
                            {item.productName}
                          </p>
                          {item.variantName && (
                            <p className="text-caption text-muted-foreground">
                              {item.variantName}
                            </p>
                          )}
                          <p className="text-caption text-muted-foreground">
                            Qty: {item.quantity}
                          </p>
                        </div>
                        <p className="text-body font-semibold text-foreground">
                          {formatPrice(item.totalPrice, order.currencyCode)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Shipping address */}
              {address && (
                <div className="rounded-xl border border-border bg-card p-5">
                  <div className="flex items-center gap-2 text-body font-semibold text-foreground">
                    <MapPin className="size-4" />
                    Shipping Address
                  </div>
                  <p className="mt-2 text-body text-muted-foreground">
                    {address.address}
                    <br />
                    {address.area && <>{address.area}<br /></>}
                    {address.state}, {address.country}
                  </p>
                </div>
              )}

              {order.awaitingAddress && gift && (gift === 'preparing' || gift.status === 'pending') && (
                <div className="rounded-xl border border-border bg-card p-5">
                  <div className="flex items-center gap-2 text-body font-semibold text-foreground">
                    <MapPin className="size-4" />
                    Shipping Address
                  </div>
                  <p className="mt-2 text-body text-muted-foreground">Waiting for the recipient to add it when they claim the gift.</p>
                </div>
              )}

              {order.shipsToSomeoneElse && (
                <div className="rounded-xl border border-border bg-card p-5">
                  <div className="flex items-center gap-2 text-body font-semibold text-foreground">
                    <MapPin className="size-4" />
                    Shipping Address
                  </div>
                  <p className="mt-2 text-body text-muted-foreground">Sent to the recipient’s own address.</p>
                </div>
              )}

              {/* Totals */}
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="space-y-2 text-body">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <span>
                      {formatPrice(order.subtotal, order.currencyCode)}
                    </span>
                  </div>
                  {Number(order.shippingCost) > 0 && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Shipping</span>
                      <span>
                        {formatPrice(order.shippingCost!, order.currencyCode)}
                      </span>
                    </div>
                  )}
                  {Number(order.discountAmount) > 0 && (
                    <div className="flex justify-between text-success-strong">
                      <span>Discount</span>
                      <span>
                        -{formatPrice(order.discountAmount!, order.currencyCode)}
                      </span>
                    </div>
                  )}
                  {Number(order.storeCreditApplied) > 0 && (
                    <div className="flex justify-between text-success-strong">
                      <span>Store Credit</span>
                      <span>
                        -{formatPrice(order.storeCreditApplied!, order.currencyCode)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-border pt-2 text-body-lg font-semibold text-foreground">
                    <span>Total</span>
                    <span>
                      {formatPrice(order.total, order.currencyCode)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
              <Link to="/nods/new" search={{ fromCart: undefined, draftId: undefined, recipientName: undefined, recipientEmail: undefined }}>
                <Button variant="brand">
                  Create a Nod
                  <ArrowRight className="size-4" />
                </Button>
              </Link>
              <Link to="/shop">
                <Button variant="outline">
                  <ShoppingBag className="size-4" />
                  Continue Shopping
                </Button>
              </Link>
            </div>
          </div>
        </div>
    </AppShell>
  )
}
