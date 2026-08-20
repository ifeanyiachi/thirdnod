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

export const nodStatusEnum = pgEnum('nod_status', [
  'draft',
  'scheduled',
  'pending_checkout',
  'published',
  'hidden',
  'deleted',
])

export const nodTypeEnum = pgEnum('nod_type', ['individual', 'group'])

export const postTypeEnum = pgEnum('post_type', [
  'peer_recognition',
  'highlight',
  'milestone',
  'nomination_winner',
  'badge_earned',
  'level_up',
  'group_recognition',
  'bonus',
  'card_signing',
])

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
  'store_credit',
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
  'nod_received',
  'reaction',
  'response',
  'group_invite',
  'group_published',
  'schedule_sent',
  'delivery_update',
  'gift_delivered',
  'win_reaction',
  'recognition_received',
  'recognition_value_tagged',
  'budget_low',
  'milestone_upcoming',
  'reward_redeemed',
  'points_received',
  'points_voted',
  'allowance_granted',
  'redemption_status',
  'milestone_pile_on_reminder',
  'milestone_manager_nudge',
  'milestone_team_nudge',
  'highlight_received',
  'highlight_pending',
  'highlight_approved',
  'highlight_rejected',
  'highlight_published',
  'badge_earned',
  'level_up',
  'streak_reminder',
  'leaderboard_position',
  'nominations_open',
  'nomination_received',
  'voting_open',
  'vote_reminder',
  'award_winner',
  'award_winner_announced',
  'judge_assigned',
  'nomination_feedback_shared',
  'engagement_decline_alert',
  'team_risk_alert',
  'team_engagement_weekly',
  'recognition_gap_nudge',
  'team_milestone',
  'manager_effectiveness_monthly',
  'project_task_overdue',
  'project_task_assigned',
  'bonus_awarded',
  'bonus_budget_low',
  'bonus_budget_delegated',
  'card_signing_invite',
  'card_signing_reminder',
  'card_delivered',
  'card_new_signature',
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
  'physical_nod',
  'store_credit',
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

export const milestoneTypeEnum = pgEnum('milestone_type', [
  'birthday',
  'work_anniversary',
])

export const celebrationFormatEnum = pgEnum('celebration_format', [
  'pile_on',
  'card_signing',
])

export const milestoneEventStatusEnum = pgEnum('milestone_event_status', [
  'pending',
  'auto_posted',
  'notified',
  'completed',
  'skipped',
])

export const rewardTypeEnum = pgEnum('reward_type', [
  'gift_card',
  'donation',
  'shop_product',
  'store_item',
])

export const donationStatusEnum = pgEnum('donation_status', [
  'pending',
  'completed',
  'failed',
  'refunded',
])

export const integrationTypeEnum = pgEnum('integration_type', [
  'slack',
  'microsoft_teams',
  'whatsapp',
])

export const recognitionModeEnum = pgEnum('recognition_mode', [
  'cash',
  'points',
  'hybrid',
])

export const voteCostModeEnum = pgEnum('vote_cost_mode', [
  'allowance',
  'free_capped',
  'free',
])

export const pointsTxTypeEnum = pgEnum('points_tx_type', [
  'allowance_grant',
  'given',
  'received',
  'vote_given',
  'vote_received',
  'redeemed',
  'refund',
  'adjustment',
  'expired',
  'highlight_given',
  'highlight_received',
  'milestone_awarded',
  'badge_bonus',
  'award_winner',
  'award_nominee',
  'bonus_given',
  'bonus_received',
])

export const pointsBalanceTypeEnum = pgEnum('points_balance_type', [
  'allowance',
  'redeemable',
])

export const pointsRequirementEnum = pgEnum('points_requirement', [
  'required',
  'optional',
  'disabled',
])

export const storeFulfillmentModeEnum = pgEnum('store_fulfillment_mode', [
  'auto',
  'approval',
])

export const storeRedemptionStatusEnum = pgEnum('store_redemption_status', [
  'pending_approval',
  'approved',
  'fulfilled',
  'rejected',
  'cancelled',
])

export const teamMemberRoleEnum = pgEnum('team_member_role', ['lead', 'member'])

export const workspaceRoleEnum = pgEnum('workspace_role', [
  'owner',
  'workspace_admin',
  'manager',
  'team_lead',
  'member',
])

export const workspaceInviteStatusEnum = pgEnum('workspace_invite_status', [
  'pending',
  'accepted',
  'declined',
  'expired',
])

export const subscriptionPlanEnum = pgEnum('subscription_plan', [
  'free',
  'basic',
  'premium',
])

export const subscriptionStatusEnum = pgEnum('subscription_status', [
  'active',
  'inactive',
  'past_due',
  'cancelled',
])

export const giftBudgetPeriodEnum = pgEnum('gift_budget_period', [
  'monthly',
  'quarterly',
  'annual',
])

export const giftModeEnum = pgEnum('gift_mode', [
  'none',
  'individual',
  'collective',
])

export const productTypeEnum = pgEnum('product_type', [
  'physical',
  'digital',
  'store_credit',
])

export const storeCreditTxTypeEnum = pgEnum('store_credit_tx_type', [
  'purchase_self',
  'gift_claimed',
  'checkout_spend',
  'refund',
  'admin_adjustment',
  'expired',
])

export const giftLinkStatusEnum = pgEnum('gift_link_status', [
  'pending',
  'claimed',
  'expired',
  'cancelled',
])

export const wishlistItemTypeEnum = pgEnum('wishlist_item_type', [
  'custom',
  'store',
])

export const awardProgramStatusEnum = pgEnum('award_program_status', [
  'draft',
  'active',
  'paused',
  'archived',
])

export const awardCycleStatusEnum = pgEnum('award_cycle_status', [
  'nominations_open',
  'voting_open',
  'judging',
  'completed',
])

export const awardSelectionModeEnum = pgEnum('award_selection_mode', [
  'judge_panel',
  'open_vote',
])

export const awardRecurrenceEnum = pgEnum('award_recurrence', [
  'one_time',
  'monthly',
  'quarterly',
  'annual',
])

export const nominationStatusEnum = pgEnum('nomination_status', [
  'pending',
  'shortlisted',
  'winner',
  'rejected',
])

export const badgeCategoryEnum = pgEnum('badge_category', [
  'automatic',
  'manual',
])

export const streakTypeEnum = pgEnum('streak_type', [
  'weekly_recognition',
  'daily_recognition',
])

export const leaderboardMetricEnum = pgEnum('leaderboard_metric', [
  'recognition_given',
  'recognition_received',
  'points_given',
  'points_received',
  'badges_earned',
  'longest_streak',
])

export const leaderboardVisibilityEnum = pgEnum('leaderboard_visibility', [
  'all',
  'managers',
  'admins',
  'off',
])

export const leaderboardResetPeriodEnum = pgEnum('leaderboard_reset_period', [
  'weekly',
  'monthly',
  'quarterly',
  'annual',
  'never',
])


export const scheduledEventStatusEnum = pgEnum('scheduled_event_status', [
  'pending',
  'processing',
  'completed',
  'failed',
])

export const departureTypeEnum = pgEnum('departure_type', [
  'resigned',
  'removed',
  'terminated',
  'contract_ended',
  'transferred',
])

export const engagementTierEnum = pgEnum('engagement_tier', [
  'thriving',
  'healthy',
  'cooling',
  'at_risk',
  'disengaged',
])

export const projectStatusEnum = pgEnum('project_status', [
  'active',
  'completed',
  'archived',
  'on_hold',
])

export const projectPriorityEnum = pgEnum('project_priority', [
  'low',
  'medium',
  'high',
  'urgent',
])

export const taskStatusEnum = pgEnum('task_status', [
  'todo',
  'in_progress',
  'in_review',
  'done',
  'blocked',
])

export const projectMemberRoleEnum = pgEnum('project_member_role', [
  'owner',
  'editor',
  'viewer',
])

export const cardOccasionTypeEnum = pgEnum('card_occasion_type', [
  'welcome',
  'farewell',
  'get_well',
  'congratulations',
  'thank_you',
  'custom',
])

export const cardStatusEnum = pgEnum('card_status', [
  'draft',
  'open',
  'closed',
  'delivered',
])
