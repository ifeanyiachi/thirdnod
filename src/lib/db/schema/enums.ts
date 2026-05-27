import { pgEnum } from 'drizzle-orm/pg-core'

export const userStatusEnum = pgEnum('user_status', [
  'active',
  'suspended',
  'banned',
])

export const adminRoleEnum = pgEnum('admin_role', [
  'super_admin',
  'admin',
  'support_agent',
])

export const noteStatusEnum = pgEnum('note_status', [
  'draft',
  'scheduled',
  'pending_checkout',
  'published',
  'hidden',
  'deleted',
])

export const noteTypeEnum = pgEnum('note_type', ['individual', 'group'])

export const deliveryChannelEnum = pgEnum('delivery_channel', [
  'email',
  'whatsapp',
  'sms',
  'social_media',
])

export const deliveryStatusEnum = pgEnum('delivery_status', [
  'pending',
  'sent',
  'delivered',
  'failed',
])

export const physicalDeliveryTypeEnum = pgEnum('physical_delivery_type', [
  'printed',
  'handwritten',
])

export const physicalDeliveryStatusEnum = pgEnum('physical_delivery_status', [
  'ordered',
  'in_production',
  'shipped',
  'delivered',
  'failed',
])

export const orderStatusEnum = pgEnum('order_status', [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
])

export const paymentStatusEnum = pgEnum('payment_status', [
  'pending',
  'completed',
  'failed',
  'refunded',
  'partially_refunded',
])

export const paymentProviderEnum = pgEnum('payment_provider', [
  'paystack',
  'stripe',
])

export const giftCardTxStatusEnum = pgEnum('gift_card_tx_status', [
  'pending',
  'completed',
  'failed',
  'refunded',
])

export const productStatusEnum = pgEnum('product_status', [
  'draft',
  'active',
  'out_of_stock',
  'archived',
])

export const assetTypeEnum = pgEnum('asset_type', [
  'solid_color',
  'texture',
  'abstract',
  'softwash',
])

export const flagReasonEnum = pgEnum('flag_reason', [
  'inappropriate',
  'harassment',
  'spam',
  'other',
])

export const flagStatusEnum = pgEnum('flag_status', [
  'pending',
  'dismissed',
  'action_taken',
])

export const moderationActionEnum = pgEnum('moderation_action', [
  'dismiss',
  'hide',
  'delete',
  'warn_sender',
  'suspend_sender',
])

export const notificationTypeEnum = pgEnum('notification_type', [
  'note_received',
  'reaction',
  'response',
  'group_invite',
  'group_published',
  'schedule_sent',
  'delivery_update',
  'gift_delivered',
  'win_reaction',
])

export const claimMethodEnum = pgEnum('claim_method', [
  'email_match',
  'signup_claim',
  'claim_code',
])

export const visibilityEnum = pgEnum('visibility', ['public', 'private'])

export const winVisibilityEnum = pgEnum('win_visibility', [
  'public',
  'private',
])

export const cartItemTypeEnum = pgEnum('cart_item_type', [
  'gift_card',
  'shop_product',
  'physical_note',
])

export const discountTypeEnum = pgEnum('discount_type', [
  'percentage',
  'fixed_amount',
])

export const stockChangeReasonEnum = pgEnum('stock_change_reason', [
  'new_shipment',
  'sale',
  'damaged',
  'correction',
  'return',
])

export const workspaceRoleEnum = pgEnum('workspace_role', [
  'workspace_admin',
  'manager',
  'member',
])

export const workspaceInviteStatusEnum = pgEnum('workspace_invite_status', [
  'pending',
  'accepted',
  'declined',
  'expired',
])
