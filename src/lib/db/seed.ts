import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { useLocalNeonProxy } from './local-proxy'
import {
  platformSettings,
  featureFlags,
  emailTemplates,
  designAssets,
  nodSwatches,
  fonts,
  vendors,
  productCategories,
  products,
  productCategoryAssignments,
  shippingZones,
  shippingZoneCountries,
  shippingRates,
  aiAgentSettings,
  badgeDefinitions,
  levelDefinitions,
} from './schema'

const DEFAULT_BADGES = [
  {
    name: 'First Recognition',
    description: 'Send your first recognition',
    emoji: '⭐',
    category: 'automatic' as const,
    triggerRule: { type: 'recognition_given_count', threshold: 1 },
    isDefault: true,
    displayOrder: 1,
  },
  {
    name: 'On Fire',
    description: 'Maintain a 3-week recognition streak',
    emoji: '🔥',
    category: 'automatic' as const,
    triggerRule: { type: 'streak_length', threshold: 3 },
    isDefault: true,
    displayOrder: 2,
  },
  {
    name: 'Consistent',
    description: 'Maintain an 8-week recognition streak',
    emoji: '💪',
    category: 'automatic' as const,
    triggerRule: { type: 'streak_length', threshold: 8 },
    isDefault: true,
    displayOrder: 3,
  },
  {
    name: 'Top Recognizer',
    description: 'Give 50 recognitions',
    emoji: '🏆',
    category: 'automatic' as const,
    triggerRule: { type: 'recognition_given_count', threshold: 50 },
    isDefault: true,
    displayOrder: 4,
  },
  {
    name: 'Most Loved',
    description: 'Receive 25 recognitions',
    emoji: '❤️',
    category: 'automatic' as const,
    triggerRule: { type: 'recognition_received_count', threshold: 25 },
    isDefault: true,
    displayOrder: 5,
  },
  {
    name: 'Value Champion',
    description: 'Tag the same value 20 times',
    emoji: '🌟',
    category: 'automatic' as const,
    triggerRule: { type: 'value_tag_count', threshold: 20 },
    isDefault: true,
    displayOrder: 6,
  },
  {
    name: 'Connector',
    description: 'Recognize 15 different people',
    emoji: '🤝',
    category: 'automatic' as const,
    triggerRule: { type: 'unique_recipients', threshold: 15 },
    isDefault: true,
    displayOrder: 7,
  },
  {
    name: 'Crowd Favorite',
    description: 'Receive 100 reactions total',
    emoji: '🎉',
    category: 'automatic' as const,
    triggerRule: { type: 'reactions_received', threshold: 100 },
    isDefault: true,
    displayOrder: 8,
  },
]

const DEFAULT_LEVELS = [
  { level: 1, name: 'Newcomer', minPoints: 0, emoji: '🌱' },
  { level: 2, name: 'Contributor', minPoints: 100, emoji: '🌿' },
  { level: 3, name: 'Advocate', minPoints: 500, emoji: '🌟' },
  { level: 4, name: 'Champion', minPoints: 1500, emoji: '👑' },
  { level: 5, name: 'Legend', minPoints: 5000, emoji: '🌞' },
]

export function getDefaultBadges() {
  return DEFAULT_BADGES
}

export function getDefaultLevels() {
  return DEFAULT_LEVELS
}

export async function seedDefaultBadges(
  workspaceId: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  dbInstance: any,
) {
  await dbInstance
    .insert(badgeDefinitions)
    .values(DEFAULT_BADGES.map((b: (typeof DEFAULT_BADGES)[number]) => ({ ...b, workspaceId })))
    .onConflictDoNothing()

  await dbInstance
    .insert(levelDefinitions)
    .values(DEFAULT_LEVELS.map((l: (typeof DEFAULT_LEVELS)[number]) => ({ ...l, workspaceId })))
    .onConflictDoNothing()
}

async function seed() {
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error('DATABASE_URL is required')
    process.exit(1)
  }

  useLocalNeonProxy(url)
  const sql = neon(url)
  const db = drizzle({ client: sql })

  console.log('Seeding platform_settings...')
  await db
    .insert(platformSettings)
    .values([
      {
        key: 'max_upload_size_mb',
        value: 10,
        description: 'Maximum file upload size in megabytes',
      },
      {
        key: 'allowed_image_types',
        value: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
        description: 'Allowed MIME types for image uploads',
      },
      {
        key: 'max_image_dimension',
        value: 2000,
        description: 'Maximum image width/height in pixels after re-encode',
      },
      {
        key: 'default_currency',
        value: 'NGN',
        description: 'Default currency code for the platform',
      },
      {
        key: 'supported_countries',
        value: ['NG'],
        description: 'Country codes where the platform operates',
      },
      {
        key: 'profanity_filter_enabled',
        value: true,
        description: 'Enable automatic profanity filtering on nod publish',
      },
      {
        key: 'max_nod_message_length',
        value: 5000,
        description: 'Maximum character length for nod message body',
      },
      {
        key: 'max_tags_per_nod',
        value: 5,
        description: 'Maximum tags allowed per nod',
      },
      {
        key: 'wall_page_size',
        value: 20,
        description: 'Number of nods per page on the public wall',
      },
      {
        key: 'stale_cart_hours',
        value: 72,
        description: 'Hours before abandoned carts are cleaned up',
      },
      {
        key: 'expired_token_hours',
        value: 24,
        description:
          'Hours after which unverified email/reset tokens are purged',
      },
      {
        key: 'rate_limit_auth',
        value: { limit: 5, windowMinutes: 15 },
        description: 'Rate limit for auth endpoints per IP',
      },
      {
        key: 'rate_limit_api',
        value: { limit: 60, windowMinutes: 1 },
        description: 'Rate limit for API endpoints per user',
      },
      {
        key: 'rate_limit_upload',
        value: { limit: 10, windowHours: 1 },
        description: 'Rate limit for file uploads per user',
      },
      {
        key: 'rate_limit_public',
        value: { limit: 30, windowMinutes: 1 },
        description: 'Rate limit for public wall/search per IP',
      },
      {
        key: 'store_credit_max_balance',
        value: { amount: 500000, currency: 'NGN' },
        description: 'Maximum wallet balance per user',
      },
      {
        key: 'gift_link_expiry_days',
        value: { days: 90 },
        description: 'Default claim deadline for gift links',
      },
    ])
    .onConflictDoNothing()

  console.log('Seeding feature_flags...')
  await db
    .insert(featureFlags)
    .values([
      {
        key: 'shop_enabled',
        enabled: true,
        description: 'Enable the Thirdnod Shop for product browsing and purchase',
      },
      {
        key: 'physical_delivery_enabled',
        enabled: true,
        description: 'Enable physical nod delivery option',
      },
      {
        key: 'gift_cards_enabled',
        enabled: false,
        description: 'Enable gift card marketplace (Phase 1.5)',
      },
      {
        key: 'group_nods_enabled',
        enabled: false,
        description: 'Enable group nods feature (Phase 1.5)',
      },
      {
        key: 'wins_enabled',
        enabled: false,
        description: 'Enable wins/celebrations on profiles (Phase 1.5)',
      },
      {
        key: 'audio_nods_enabled',
        enabled: false,
        description: 'Enable audio recording on nods (Phase 1.5)',
      },
      {
        key: 'scheduled_sending_enabled',
        enabled: false,
        description: 'Enable scheduled nod sending (Phase 1.5)',
      },
      {
        key: 'nod_responses_enabled',
        enabled: false,
        description: 'Enable responses/replies on nods (Phase 1.5)',
      },
      {
        key: 'discount_codes_enabled',
        enabled: false,
        description: 'Enable discount code system at checkout (Phase 1.5)',
      },
      {
        key: 'product_variants_enabled',
        enabled: false,
        description: 'Enable product variant selection (Phase 1.5)',
      },
      {
        key: 'social_sharing_enabled',
        enabled: false,
        description: 'Enable auto-posting to social media (Phase 1.5)',
      },
      {
        key: 'stripe_enabled',
        enabled: false,
        description: 'Enable Stripe as a payment provider (Phase 1.5)',
      },
      {
        key: 'wall_search_enabled',
        enabled: true,
        description: 'Enable full-text search on the public wall',
      },
      {
        key: 'reactions_enabled',
        enabled: true,
        description: 'Enable emoji reactions on nods',
      },
      {
        key: 'claiming_enabled',
        enabled: true,
        description: 'Enable nod claiming flow',
      },
      {
        key: 'moderation_enabled',
        enabled: true,
        description: 'Enable content moderation and flagging',
      },
      {
        key: 'notifications_enabled',
        enabled: true,
        description: 'Enable in-app and email notifications',
      },
      {
        key: 'wishlist_enabled',
        enabled: false,
        description: 'Enable user wishlists on profiles',
      },
    ])
    .onConflictDoNothing()

  console.log('Seeding email_templates...')

  const emailWrapper = (content: string) =>
    `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;padding:40px 20px;">
<tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;">
<tr><td style="background:#c84a3a;padding:24px 32px;text-align:center;">
<h1 style="color:#ffffff;font-size:22px;margin:0;font-weight:700;">thirdnod</h1>
</td></tr>
<tr><td style="padding:32px;">
${content}
</td></tr>
<tr><td style="padding:24px 32px;background:#f9fafb;text-align:center;">
<p style="color:#9ca3af;font-size:12px;margin:0;">Thirdnod — Spread joy, one nod at a time.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`

  await db
    .insert(emailTemplates)
    .values([
      {
        slug: 'welcome',
        name: 'Welcome',
        subject: 'Welcome to Thirdnod, {{recipientName}}!',
        htmlBody: emailWrapper(`
<h2 style="color:#111827;font-size:20px;margin:0 0 12px;">Welcome to Thirdnod!</h2>
<p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 20px;">Hi {{recipientName}}, we're thrilled to have you. Thirdnod makes it easy to create beautiful appreciation nods and share joy with the people who matter most.</p>
<a href="{{dashboardUrl}}" style="display:inline-block;background:#c84a3a;color:#ffffff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;">Create Your First Nod</a>`),
        textBody: 'Welcome to Thirdnod, {{recipientName}}! Create your first nod at {{dashboardUrl}}',
        variables: [
          { name: 'recipientName', description: 'User display name', sample: 'Jane' },
          { name: 'dashboardUrl', description: 'Link to dashboard', sample: 'https://thirdnod.com/dashboard' },
        ],
        isActive: true,
      },
      {
        slug: 'email-verification',
        name: 'Email Verification',
        subject: 'Verify your Thirdnod email',
        htmlBody: emailWrapper(`
<h2 style="color:#111827;font-size:20px;margin:0 0 12px;">Verify Your Email</h2>
<p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 20px;">Hi {{recipientName}}, please verify your email address to get started with Thirdnod.</p>
<a href="{{verificationUrl}}" style="display:inline-block;background:#c84a3a;color:#ffffff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;">Verify Email</a>
<p style="color:#9ca3af;font-size:13px;margin:20px 0 0;">This link expires in 24 hours.</p>`),
        textBody: 'Verify your Thirdnod email: {{verificationUrl}}',
        variables: [
          { name: 'recipientName', description: 'User display name', sample: 'Jane' },
          { name: 'verificationUrl', description: 'Verification link', sample: 'https://thirdnod.com/verify?token=abc' },
        ],
        isActive: true,
      },
      {
        slug: 'password-reset',
        name: 'Password Reset',
        subject: 'Reset your Thirdnod password',
        htmlBody: emailWrapper(`
<h2 style="color:#111827;font-size:20px;margin:0 0 12px;">Reset Your Password</h2>
<p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 20px;">Hi {{recipientName}}, we received a request to reset your password. Click below to choose a new one.</p>
<a href="{{resetUrl}}" style="display:inline-block;background:#c84a3a;color:#ffffff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;">Reset Password</a>
<p style="color:#9ca3af;font-size:13px;margin:20px 0 0;">If you didn't request this, you can safely ignore this email.</p>`),
        textBody: 'Reset your Thirdnod password: {{resetUrl}}',
        variables: [
          { name: 'recipientName', description: 'User display name', sample: 'Jane' },
          { name: 'resetUrl', description: 'Password reset link', sample: 'https://thirdnod.com/reset?token=abc' },
        ],
        isActive: true,
      },
      {
        slug: 'nod-received',
        name: 'Nod Received',
        subject: '{{senderName}} sent you a nod on Thirdnod',
        htmlBody: emailWrapper(`
<h2 style="color:#111827;font-size:20px;margin:0 0 12px;">You've Received a Nod!</h2>
<p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 20px;">Hi {{recipientName}}, <strong>{{senderName}}</strong> has sent you a heartfelt nod on Thirdnod.</p>
<a href="{{nodUrl}}" style="display:inline-block;background:#c84a3a;color:#ffffff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;">View Your Nod</a>`),
        textBody: '{{senderName}} sent you a nod on Thirdnod! View it at {{nodUrl}}',
        variables: [
          { name: 'recipientName', description: 'Recipient display name', sample: 'Jane' },
          { name: 'senderName', description: 'Sender display name', sample: 'Alex' },
          { name: 'nodUrl', description: 'Link to view the nod', sample: 'https://thirdnod.com/nods/abc123' },
        ],
        isActive: true,
      },
      {
        slug: 'reaction',
        name: 'Reaction',
        subject: '{{reactorName}} reacted to your nod',
        htmlBody: emailWrapper(`
<h2 style="color:#111827;font-size:20px;margin:0 0 12px;">Someone Loved Your Nod!</h2>
<p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 20px;"><strong>{{reactorName}}</strong> reacted {{emoji}} to your nod.</p>
<a href="{{nodUrl}}" style="display:inline-block;background:#c84a3a;color:#ffffff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;">View Nod</a>`),
        textBody: '{{reactorName}} reacted {{emoji}} to your nod. View it at {{nodUrl}}',
        variables: [
          { name: 'reactorName', description: 'Person who reacted', sample: 'Sam' },
          { name: 'emoji', description: 'Reaction emoji', sample: '❤️' },
          { name: 'nodUrl', description: 'Link to the nod', sample: 'https://thirdnod.com/nods/abc123' },
        ],
        isActive: true,
      },
      {
        slug: 'response',
        name: 'Response',
        subject: '{{responderName}} responded to your nod',
        htmlBody: emailWrapper(`
<h2 style="color:#111827;font-size:20px;margin:0 0 12px;">New Response on Your Nod</h2>
<p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 20px;"><strong>{{responderName}}</strong> left a response on your nod.</p>
<a href="{{nodUrl}}" style="display:inline-block;background:#c84a3a;color:#ffffff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;">View Response</a>`),
        textBody: '{{responderName}} responded to your nod. View it at {{nodUrl}}',
        variables: [
          { name: 'responderName', description: 'Person who responded', sample: 'Taylor' },
          { name: 'nodUrl', description: 'Link to the nod', sample: 'https://thirdnod.com/nods/abc123' },
        ],
        isActive: true,
      },
      {
        slug: 'group-invite',
        name: 'Group Nod Invite',
        subject: '{{inviterName}} invited you to a group nod',
        htmlBody: emailWrapper(`
<h2 style="color:#111827;font-size:20px;margin:0 0 12px;">You're Invited!</h2>
<p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 20px;"><strong>{{inviterName}}</strong> invited you to contribute to a group nod for <strong>{{recipientName}}</strong>.</p>
<a href="{{inviteUrl}}" style="display:inline-block;background:#c84a3a;color:#ffffff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;">Add Your Message</a>`),
        textBody: '{{inviterName}} invited you to a group nod for {{recipientName}}. Join at {{inviteUrl}}',
        variables: [
          { name: 'inviterName', description: 'Person who sent invite', sample: 'Alex' },
          { name: 'recipientName', description: 'Who the nod is for', sample: 'Jordan' },
          { name: 'inviteUrl', description: 'Link to contribute', sample: 'https://thirdnod.com/group/abc123' },
        ],
        isActive: true,
      },
      {
        slug: 'group-published',
        name: 'Group Nod Published',
        subject: 'The group nod for {{recipientName}} is live!',
        htmlBody: emailWrapper(`
<h2 style="color:#111827;font-size:20px;margin:0 0 12px;">Group Nod Published!</h2>
<p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 20px;">The group nod for <strong>{{recipientName}}</strong> that you contributed to has been published on the Wall of Gratitude.</p>
<a href="{{nodUrl}}" style="display:inline-block;background:#c84a3a;color:#ffffff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;">View the Nod</a>`),
        textBody: 'The group nod for {{recipientName}} is live! View it at {{nodUrl}}',
        variables: [
          { name: 'recipientName', description: 'Who the nod is for', sample: 'Jordan' },
          { name: 'nodUrl', description: 'Link to the nod', sample: 'https://thirdnod.com/nods/abc123' },
        ],
        isActive: true,
      },
      {
        slug: 'schedule-sent',
        name: 'Scheduled Nod Sent',
        subject: 'Your scheduled nod to {{recipientName}} has been sent',
        htmlBody: emailWrapper(`
<h2 style="color:#111827;font-size:20px;margin:0 0 12px;">Nod Delivered!</h2>
<p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 20px;">Your scheduled nod to <strong>{{recipientName}}</strong> has been sent successfully.</p>
<a href="{{nodUrl}}" style="display:inline-block;background:#c84a3a;color:#ffffff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;">View Nod</a>`),
        textBody: 'Your scheduled nod to {{recipientName}} has been sent. View it at {{nodUrl}}',
        variables: [
          { name: 'recipientName', description: 'Nod recipient', sample: 'Jordan' },
          { name: 'nodUrl', description: 'Link to the nod', sample: 'https://thirdnod.com/nods/abc123' },
        ],
        isActive: true,
      },
      {
        slug: 'delivery-update',
        name: 'Delivery Update',
        subject: 'Delivery update for your nod to {{recipientName}}',
        htmlBody: emailWrapper(`
<h2 style="color:#111827;font-size:20px;margin:0 0 12px;">Delivery Update</h2>
<p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 20px;">Your physical nod delivery to <strong>{{recipientName}}</strong> has a status update:</p>
<div style="background:#f3f4f6;border-radius:8px;padding:16px;margin:0 0 20px;">
<p style="color:#111827;font-size:15px;font-weight:600;margin:0;">{{status}}</p>
</div>
<a href="{{trackingUrl}}" style="display:inline-block;background:#c84a3a;color:#ffffff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;">Track Delivery</a>`),
        textBody: 'Delivery update for {{recipientName}}: {{status}}. Track at {{trackingUrl}}',
        variables: [
          { name: 'recipientName', description: 'Nod recipient', sample: 'Jordan' },
          { name: 'status', description: 'Current delivery status', sample: 'Out for delivery' },
          { name: 'trackingUrl', description: 'Tracking link', sample: 'https://thirdnod.com/delivery/abc123' },
        ],
        isActive: true,
      },
      {
        slug: 'gift-delivered',
        name: 'Gift Card Delivered',
        subject: 'Your gift card for {{recipientName}} has been delivered',
        htmlBody: emailWrapper(`
<h2 style="color:#111827;font-size:20px;margin:0 0 12px;">Gift Card Delivered!</h2>
<p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 20px;">The gift card you sent to <strong>{{recipientName}}</strong> has been delivered successfully.</p>
<a href="{{nodUrl}}" style="display:inline-block;background:#c84a3a;color:#ffffff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;">View Nod</a>`),
        textBody: 'Your gift card for {{recipientName}} has been delivered. View at {{nodUrl}}',
        variables: [
          { name: 'recipientName', description: 'Gift recipient', sample: 'Jordan' },
          { name: 'nodUrl', description: 'Link to the nod', sample: 'https://thirdnod.com/nods/abc123' },
        ],
        isActive: true,
      },
      {
        slug: 'win-reaction',
        name: 'Win Reaction',
        subject: '{{reactorName}} celebrated your win!',
        htmlBody: emailWrapper(`
<h2 style="color:#111827;font-size:20px;margin:0 0 12px;">Someone Celebrated Your Win!</h2>
<p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 20px;"><strong>{{reactorName}}</strong> reacted to your win: <em>{{winTitle}}</em></p>
<a href="{{profileUrl}}" style="display:inline-block;background:#c84a3a;color:#ffffff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;">View Profile</a>`),
        textBody: '{{reactorName}} celebrated your win "{{winTitle}}"! View at {{profileUrl}}',
        variables: [
          { name: 'reactorName', description: 'Person who reacted', sample: 'Sam' },
          { name: 'winTitle', description: 'Title of the win', sample: 'Shipped my first feature' },
          { name: 'profileUrl', description: 'Link to profile', sample: 'https://thirdnod.com/u/jane' },
        ],
        isActive: true,
      },
    ])
    .onConflictDoNothing()

  // ── Design Assets (Backgrounds) ──────────────────────────────────────────

  console.log('Seeding design_assets...')
  await db
    .insert(designAssets)
    .values([
      // Solid colors
      { name: 'Coral', type: 'solid_color' as const, colorHex: '#c84a3a', isActive: true, displayOrder: 1 },
      { name: 'Warm Blush', type: 'solid_color' as const, colorHex: '#f5c6c6', isActive: true, displayOrder: 2 },
      { name: 'Soft Peach', type: 'solid_color' as const, colorHex: '#fde8d0', isActive: true, displayOrder: 3 },
      { name: 'Cream', type: 'solid_color' as const, colorHex: '#fdf6ec', isActive: true, displayOrder: 4 },
      { name: 'Sage Green', type: 'solid_color' as const, colorHex: '#b7c9a8', isActive: true, displayOrder: 5 },
      { name: 'Sky Blue', type: 'solid_color' as const, colorHex: '#a8d4e6', isActive: true, displayOrder: 6 },
      { name: 'Lavender', type: 'solid_color' as const, colorHex: '#c9b8d9', isActive: true, displayOrder: 7 },
      { name: 'Midnight', type: 'solid_color' as const, colorHex: '#1e293b', isActive: true, displayOrder: 8 },
      { name: 'Soft Gold', type: 'solid_color' as const, colorHex: '#e8d5a3', isActive: true, displayOrder: 9 },
      { name: 'Rose', type: 'solid_color' as const, colorHex: '#e8a0b4', isActive: true, displayOrder: 10 },
      // Abstract backgrounds (CSS gradient-based)
      {
        name: 'Sunset Glow',
        type: 'abstract' as const,
        metadata: { gradient: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)' },
        isActive: true,
        displayOrder: 11,
      },
      {
        name: 'Ocean Breeze',
        type: 'abstract' as const,
        metadata: { gradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' },
        isActive: true,
        displayOrder: 12,
      },
      {
        name: 'Morning Dew',
        type: 'abstract' as const,
        metadata: { gradient: 'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)' },
        isActive: true,
        displayOrder: 13,
      },
      {
        name: 'Golden Hour',
        type: 'abstract' as const,
        metadata: { gradient: 'linear-gradient(135deg, #f6d365 0%, #fda085 100%)' },
        isActive: true,
        displayOrder: 14,
      },
      // Softwash backgrounds
      {
        name: 'Watercolor Blush',
        type: 'softwash' as const,
        metadata: { gradient: 'radial-gradient(ellipse at 30% 50%, #fce4ec 0%, #f8bbd0 40%, #f48fb1 100%)' },
        isActive: true,
        displayOrder: 15,
      },
      {
        name: 'Watercolor Sky',
        type: 'softwash' as const,
        metadata: { gradient: 'radial-gradient(ellipse at 70% 30%, #e3f2fd 0%, #bbdefb 40%, #90caf9 100%)' },
        isActive: true,
        displayOrder: 16,
      },
      // Texture backgrounds
      {
        name: 'Linen',
        type: 'texture' as const,
        metadata: { pattern: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.03) 2px, rgba(0,0,0,0.03) 4px), repeating-linear-gradient(90deg, transparent, transparent 2px, rgba(0,0,0,0.03) 2px, rgba(0,0,0,0.03) 4px)', background: '#faf9f6' },
        isActive: true,
        displayOrder: 17,
      },
      {
        name: 'Paper',
        type: 'texture' as const,
        metadata: { pattern: 'none', background: '#f5f0e8' },
        isActive: true,
        displayOrder: 18,
      },
    ])
    .onConflictDoNothing({ target: designAssets.name })

  // ── Nod Swatches (Texture Overlays) ────────────────────────────────────

  console.log('Seeding nod_swatches...')
  await db
    .insert(nodSwatches)
    .values([
      {
        name: 'None',
        customization: { opacity: 0 },
        isActive: true,
        displayOrder: 0,
      },
      {
        name: 'Subtle Grain',
        customization: {
          opacity: 0.08,
          mixBlendMode: 'multiply',
          filter: 'url(#grain)',
        },
        isActive: true,
        displayOrder: 1,
      },
      {
        name: 'Soft Vignette',
        customization: {
          opacity: 0.15,
          background: 'radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,0.12) 100%)',
        },
        isActive: true,
        displayOrder: 2,
      },
      {
        name: 'Light Halftone',
        customization: {
          opacity: 0.06,
          background: 'radial-gradient(circle, #000 0.5px, transparent 0.5px)',
          backgroundSize: '6px 6px',
        },
        isActive: true,
        displayOrder: 3,
      },
      {
        name: 'Cross Hatch',
        customization: {
          opacity: 0.05,
          background: 'repeating-linear-gradient(45deg, transparent, transparent 4px, rgba(0,0,0,0.1) 4px, rgba(0,0,0,0.1) 5px), repeating-linear-gradient(-45deg, transparent, transparent 4px, rgba(0,0,0,0.1) 4px, rgba(0,0,0,0.1) 5px)',
        },
        isActive: true,
        displayOrder: 4,
      },
      {
        name: 'Frosted',
        customization: {
          opacity: 0.12,
          background: 'linear-gradient(180deg, rgba(255,255,255,0.4) 0%, transparent 50%, rgba(255,255,255,0.2) 100%)',
          backdropFilter: 'blur(1px)',
        },
        isActive: true,
        displayOrder: 5,
      },
    ])
    .onConflictDoNothing({ target: nodSwatches.name })

  // ── Fonts ───────────────────────────────────────────────────────────────

  console.log('Seeding fonts...')
  await db
    .insert(fonts)
    .values([
      {
        name: 'Inter',
        familyName: 'Inter',
        fileUrl: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap',
        category: 'sans-serif',
        isActive: true,
        displayOrder: 1,
      },
      {
        name: 'Playfair Display',
        familyName: 'Playfair Display',
        fileUrl: 'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700&display=swap',
        category: 'serif',
        isActive: true,
        displayOrder: 2,
      },
      {
        name: 'Dancing Script',
        familyName: 'Dancing Script',
        fileUrl: 'https://fonts.googleapis.com/css2?family=Dancing+Script:wght@400;500;600;700&display=swap',
        category: 'handwriting',
        isActive: true,
        displayOrder: 3,
      },
      {
        name: 'Lora',
        familyName: 'Lora',
        fileUrl: 'https://fonts.googleapis.com/css2?family=Lora:wght@400;500;600;700&display=swap',
        category: 'serif',
        isActive: true,
        displayOrder: 4,
      },
      {
        name: 'Caveat',
        familyName: 'Caveat',
        fileUrl: 'https://fonts.googleapis.com/css2?family=Caveat:wght@400;500;600;700&display=swap',
        category: 'handwriting',
        isActive: true,
        displayOrder: 5,
      },
      {
        name: 'Poppins',
        familyName: 'Poppins',
        fileUrl: 'https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap',
        category: 'sans-serif',
        isActive: true,
        displayOrder: 6,
      },
      {
        name: 'Merriweather',
        familyName: 'Merriweather',
        fileUrl: 'https://fonts.googleapis.com/css2?family=Merriweather:wght@300;400;700&display=swap',
        category: 'serif',
        isActive: true,
        displayOrder: 7,
      },
      {
        name: 'Pacifico',
        familyName: 'Pacifico',
        fileUrl: 'https://fonts.googleapis.com/css2?family=Pacifico&display=swap',
        category: 'handwriting',
        isActive: true,
        displayOrder: 8,
      },
      {
        name: 'Montserrat',
        familyName: 'Montserrat',
        fileUrl: 'https://fonts.googleapis.com/css2?family=Montserrat:wght@300;400;500;600;700&display=swap',
        category: 'sans-serif',
        isActive: true,
        displayOrder: 9,
      },
      {
        name: 'Cormorant Garamond',
        familyName: 'Cormorant Garamond',
        fileUrl: 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@300;400;500;600;700&display=swap',
        category: 'serif',
        isActive: true,
        displayOrder: 10,
      },
      {
        name: 'Satisfy',
        familyName: 'Satisfy',
        fileUrl: 'https://fonts.googleapis.com/css2?family=Satisfy&display=swap',
        category: 'handwriting',
        isActive: true,
        displayOrder: 11,
      },
      {
        name: 'Space Grotesk',
        familyName: 'Space Grotesk',
        fileUrl: 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600;700&display=swap',
        category: 'sans-serif',
        isActive: true,
        displayOrder: 12,
      },
    ])
    .onConflictDoNothing({ target: fonts.name })

  // ── Vendors ────────────────────────────────────────────────────────────

  console.log('Seeding vendors...')
  const [vendorJoyGifts, vendorLagosBloom, vendorNaijaCreates] = await db
    .insert(vendors)
    .values([
      {
        name: 'JoyGifts Lagos',
        countryCode: 'NG',
        currencyCode: 'NGN',
        contactName: 'Adaeze Okafor',
        contactEmail: 'hello@joygifts.ng',
        isActive: true,
      },
      {
        name: 'Lagos Bloom',
        countryCode: 'NG',
        currencyCode: 'NGN',
        contactName: 'Tunde Bakare',
        contactEmail: 'orders@lagosbloom.com',
        isActive: true,
      },
      {
        name: 'Naija Creates',
        countryCode: 'NG',
        currencyCode: 'NGN',
        contactName: 'Chisom Eze',
        contactEmail: 'info@naijacreates.com',
        isActive: true,
      },
    ])
    .onConflictDoNothing()
    .returning({ id: vendors.id })

  if (!vendorJoyGifts || !vendorLagosBloom || !vendorNaijaCreates) {
    console.log('Vendors already seeded, skipping shop data.')
  } else {
    // ── Categories ──────────────────────────────────────────────────────

    console.log('Seeding product categories...')
    const categoryRows = await db
      .insert(productCategories)
      .values([
        { name: 'Credits', description: 'Store credit products', displayOrder: 0, isActive: true, isSystemCategory: true },
        { name: 'Flowers & Bouquets', description: 'Fresh flower arrangements and bouquets', displayOrder: 1, isActive: true },
        { name: 'Chocolates & Sweets', description: 'Confectionery, chocolate boxes, and candy', displayOrder: 2, isActive: true },
        { name: 'Plush & Toys', description: 'Teddy bears, stuffed animals, and cuddly gifts', displayOrder: 3, isActive: true },
        { name: 'Home & Decor', description: 'Candles, photo frames, and decorative items', displayOrder: 4, isActive: true },
        { name: 'Fashion & Accessories', description: 'Jewelry, scarves, and fashion accessories', displayOrder: 5, isActive: true },
        { name: 'Custom & Personalised', description: 'Custom mugs, tees, and personalised gifts', displayOrder: 6, isActive: true },
      ])
      .onConflictDoNothing({ target: productCategories.name })
      .returning({ id: productCategories.id, name: productCategories.name })

    const catMap = new Map(categoryRows.map((c) => [c.name, c.id]))

    // ── Products ────────────────────────────────────────────────────────

    console.log('Seeding products...')
    const productData = [
      {
        name: 'Red Rose Bouquet',
        slug: 'red-rose-bouquet',
        description: 'A classic arrangement of 12 fresh red roses wrapped in craft paper with a satin ribbon. Perfect for birthdays, anniversaries, or just saying "I love you."',
        sku: 'FLWR-001',
        vendorId: vendorLagosBloom.id,
        basePrice: '25000.00',
        stockQuantity: 50,
        status: 'active' as const,
        isFeatured: true,
        displayOrder: 1,
        categories: ['Flowers & Bouquets'],
      },
      {
        name: 'Sunflower Delight',
        slug: 'sunflower-delight',
        description: 'Bright and cheerful bouquet of 8 sunflowers with eucalyptus greens. Wrapped in rustic burlap with a thank-you tag.',
        sku: 'FLWR-002',
        vendorId: vendorLagosBloom.id,
        basePrice: '18000.00',
        stockQuantity: 35,
        status: 'active' as const,
        displayOrder: 2,
        categories: ['Flowers & Bouquets'],
      },
      {
        name: 'Mixed Flower Box',
        slug: 'mixed-flower-box',
        description: 'Elegant hat box filled with roses, lilies, and chrysanthemums in pastel tones. Includes a handwritten card.',
        sku: 'FLWR-003',
        vendorId: vendorLagosBloom.id,
        basePrice: '35000.00',
        stockQuantity: 20,
        status: 'active' as const,
        isFeatured: true,
        displayOrder: 3,
        categories: ['Flowers & Bouquets'],
      },
      {
        name: 'Belgian Chocolate Box (24pc)',
        slug: 'belgian-chocolate-box-24',
        description: 'Assorted Belgian chocolate truffles in a premium gift box. Includes dark, milk, and white chocolate varieties. Beautifully wrapped.',
        sku: 'CHOC-001',
        vendorId: vendorJoyGifts.id,
        basePrice: '22000.00',
        stockQuantity: 40,
        status: 'active' as const,
        isFeatured: true,
        displayOrder: 4,
        categories: ['Chocolates & Sweets'],
      },
      {
        name: 'Ferrero Rocher Gift Pack (16pc)',
        slug: 'ferrero-rocher-16',
        description: 'Premium Ferrero Rocher hazelnut chocolates in a transparent gift box. A crowd favourite for any celebration.',
        sku: 'CHOC-002',
        vendorId: vendorJoyGifts.id,
        basePrice: '15000.00',
        stockQuantity: 60,
        status: 'active' as const,
        displayOrder: 5,
        categories: ['Chocolates & Sweets'],
      },
      {
        name: 'Lindt Assorted Truffles',
        slug: 'lindt-assorted-truffles',
        description: 'Lindt Lindor assorted truffles in a ribbon-tied gift bag. 200g of smooth, melting chocolate.',
        sku: 'CHOC-003',
        vendorId: vendorJoyGifts.id,
        basePrice: '12000.00',
        stockQuantity: 45,
        status: 'active' as const,
        displayOrder: 6,
        categories: ['Chocolates & Sweets'],
      },
      {
        name: 'Giant Teddy Bear',
        slug: 'giant-teddy-bear',
        description: 'Super soft 3ft (90cm) teddy bear in caramel brown. Plush, huggable, and comes with a red bow tie. Great for all ages.',
        sku: 'PLSH-001',
        vendorId: vendorJoyGifts.id,
        basePrice: '28000.00',
        stockQuantity: 25,
        status: 'active' as const,
        isFeatured: true,
        displayOrder: 7,
        categories: ['Plush & Toys'],
      },
      {
        name: 'Love Bear with Heart',
        slug: 'love-bear-heart',
        description: 'Cute 30cm white teddy bear holding a red plush heart. Embroidered "I Love You" on the heart.',
        sku: 'PLSH-002',
        vendorId: vendorJoyGifts.id,
        basePrice: '8500.00',
        stockQuantity: 80,
        status: 'active' as const,
        displayOrder: 8,
        categories: ['Plush & Toys'],
      },
      {
        name: 'Luxury Scented Candle Set',
        slug: 'luxury-scented-candle-set',
        description: 'Set of 3 soy wax candles in vanilla, lavender, and jasmine. Hand-poured in Lagos. Burn time: 40hrs each. Comes in a kraft gift box.',
        sku: 'HOME-001',
        vendorId: vendorNaijaCreates.id,
        basePrice: '18500.00',
        stockQuantity: 30,
        status: 'active' as const,
        displayOrder: 9,
        categories: ['Home & Decor'],
      },
      {
        name: 'Wooden Photo Frame (6x8)',
        slug: 'wooden-photo-frame-6x8',
        description: 'Hand-finished mango wood photo frame with engraved "Moments" text. Fits 6x8 inch prints. Natural finish with glass front.',
        sku: 'HOME-002',
        vendorId: vendorNaijaCreates.id,
        basePrice: '9500.00',
        stockQuantity: 40,
        status: 'active' as const,
        displayOrder: 10,
        categories: ['Home & Decor'],
      },
      {
        name: 'Ankara Print Tote Bag',
        slug: 'ankara-print-tote-bag',
        description: 'Vibrant Ankara fabric tote bag with leather handles. Handmade in Lagos. Fully lined with inner zip pocket. Perfect everyday carry.',
        sku: 'FASH-001',
        vendorId: vendorNaijaCreates.id,
        basePrice: '14000.00',
        stockQuantity: 35,
        status: 'active' as const,
        displayOrder: 11,
        categories: ['Fashion & Accessories'],
      },
      {
        name: 'Beaded Charm Bracelet',
        slug: 'beaded-charm-bracelet',
        description: 'Handcrafted natural stone bead bracelet with gold-plated heart charm. Adjustable size. Comes in a velvet pouch.',
        sku: 'FASH-002',
        vendorId: vendorNaijaCreates.id,
        basePrice: '7500.00',
        stockQuantity: 55,
        status: 'active' as const,
        displayOrder: 12,
        categories: ['Fashion & Accessories'],
      },
      {
        name: 'Silk Headwrap & Earring Set',
        slug: 'silk-headwrap-earring-set',
        description: 'Premium satin-silk headwrap in emerald green with matching tassel earrings. Gift-boxed with tissue paper.',
        sku: 'FASH-003',
        vendorId: vendorNaijaCreates.id,
        basePrice: '16000.00',
        stockQuantity: 25,
        status: 'active' as const,
        displayOrder: 13,
        categories: ['Fashion & Accessories'],
      },
      {
        name: 'Custom Name Mug',
        slug: 'custom-name-mug',
        description: 'White ceramic mug with custom name or message printed in gold foil. Dishwasher safe. 350ml capacity. Comes in a padded gift box.',
        sku: 'CUST-001',
        vendorId: vendorNaijaCreates.id,
        basePrice: '6500.00',
        stockQuantity: 100,
        status: 'active' as const,
        displayOrder: 14,
        categories: ['Custom & Personalised'],
      },
      {
        name: 'Personalised Photo Cushion',
        slug: 'personalised-photo-cushion',
        description: 'Soft velvet cushion (40x40cm) printed with your photo. High-quality sublimation print. Upload image after purchase. Includes cushion insert.',
        sku: 'CUST-002',
        vendorId: vendorNaijaCreates.id,
        basePrice: '12500.00',
        stockQuantity: 30,
        status: 'active' as const,
        displayOrder: 15,
        categories: ['Custom & Personalised'],
      },
      {
        name: 'Roses & Chocolate Combo',
        slug: 'roses-chocolate-combo',
        description: '6 red roses with a box of 12 Belgian chocolate truffles. The perfect duo for romantic occasions. Wrapped with ribbon and a card.',
        sku: 'COMBO-001',
        vendorId: vendorLagosBloom.id,
        basePrice: '32000.00',
        stockQuantity: 20,
        status: 'active' as const,
        isFeatured: true,
        displayOrder: 16,
        categories: ['Flowers & Bouquets', 'Chocolates & Sweets'],
      },
      {
        name: 'Appreciation Gift Basket',
        slug: 'appreciation-gift-basket',
        description: 'Curated basket with Ferrero Rocher, scented candle, handwritten note card, and a mini teddy. Wrapped in cellophane with a bow. The complete thank-you package.',
        sku: 'COMBO-002',
        vendorId: vendorJoyGifts.id,
        basePrice: '45000.00',
        stockQuantity: 15,
        status: 'active' as const,
        isFeatured: true,
        displayOrder: 17,
        categories: ['Chocolates & Sweets', 'Plush & Toys', 'Home & Decor'],
      },
    ]

    for (const item of productData) {
      const { categories: catNames, ...productFields } = item
      const [product] = await db
        .insert(products)
        .values(productFields)
        .onConflictDoNothing()
        .returning({ id: products.id })

      if (product && catNames.length > 0) {
        const assignments = catNames
          .map((name) => catMap.get(name))
          .filter(Boolean)
          .map((categoryId) => ({
            productId: product.id,
            categoryId: categoryId!,
          }))
        if (assignments.length > 0) {
          await db
            .insert(productCategoryAssignments)
            .values(assignments)
            .onConflictDoNothing()
        }
      }
    }

    // ── Shipping ────────────────────────────────────────────────────────

    console.log('Seeding shipping zones...')
    const [lagosZone, nigeriaZone] = await db
      .insert(shippingZones)
      .values([
        { name: 'Lagos', isActive: true },
        { name: 'Rest of Nigeria', isActive: true },
      ])
      .onConflictDoNothing()
      .returning({ id: shippingZones.id })

    if (lagosZone && nigeriaZone) {
      await db
        .insert(shippingZoneCountries)
        .values([
          { zoneId: lagosZone.id, countryCode: 'NG' },
          { zoneId: nigeriaZone.id, countryCode: 'NG' },
        ])
        .onConflictDoNothing()

      await db
        .insert(shippingRates)
        .values([
          {
            zoneId: lagosZone.id,
            name: 'Standard Delivery (Lagos)',
            price: '2500.00',
            currencyCode: 'NGN',
            estimatedDaysMin: 1,
            estimatedDaysMax: 2,
            isActive: true,
          },
          {
            zoneId: lagosZone.id,
            name: 'Express Delivery (Lagos)',
            price: '5000.00',
            currencyCode: 'NGN',
            estimatedDaysMin: 0,
            estimatedDaysMax: 1,
            isActive: true,
          },
          {
            zoneId: nigeriaZone.id,
            name: 'Standard Delivery (Nigeria)',
            price: '4500.00',
            currencyCode: 'NGN',
            estimatedDaysMin: 3,
            estimatedDaysMax: 5,
            isActive: true,
          },
          {
            zoneId: nigeriaZone.id,
            name: 'Express Delivery (Nigeria)',
            price: '8000.00',
            currencyCode: 'NGN',
            estimatedDaysMin: 1,
            estimatedDaysMax: 3,
            isActive: true,
          },
        ])
        .onConflictDoNothing()
    }
  }

  // ── AI Agent Settings ──────────────────────────────────────────────────
  console.log('Seeding ai_agent_settings...')
  await db
    .insert(aiAgentSettings)
    .values({
      id: 'default',
      modelSlotA: 'anthropic/claude-sonnet-4',
      activeModelSlot: 'a',
      systemInstructions:
        'You are a warm, helpful gift and message assistant for Thirdnod. Help users write heartfelt nod messages and find the perfect gifts.',
      greetingMessage:
        "Hi! I'm your Nod Assistant. I can help you write a heartfelt message or find the perfect gift. What would you like help with?",
      temperature: 0.7,
      maxTokens: 1024,
      allowAddGiftsFromChat: true,
      visibility: {
        nodCreation: { enabled: true, requireAuth: true },
        shop: { enabled: false, requireAuth: true },
        workspaceNods: { enabled: false, requireAuth: true },
      },
      sessionMessageLimit: 30,
    })
    .onConflictDoNothing()

  console.log('Seed complete.')
}

seed().catch((err) => {
  console.error('Seed failed:', err)
  process.exit(1)
})
