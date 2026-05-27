import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { platformSettings, featureFlags } from './schema'

async function seed() {
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error('DATABASE_URL is required')
    process.exit(1)
  }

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
        description: 'Enable automatic profanity filtering on note publish',
      },
      {
        key: 'max_note_message_length',
        value: 5000,
        description: 'Maximum character length for note message body',
      },
      {
        key: 'max_tags_per_note',
        value: 5,
        description: 'Maximum tags allowed per note',
      },
      {
        key: 'wall_page_size',
        value: 20,
        description: 'Number of notes per page on the public wall',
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
    ])
    .onConflictDoNothing()

  console.log('Seeding feature_flags...')
  await db
    .insert(featureFlags)
    .values([
      {
        key: 'shop_enabled',
        enabled: true,
        description: 'Enable the JoyNotes Shop for product browsing and purchase',
      },
      {
        key: 'physical_delivery_enabled',
        enabled: true,
        description: 'Enable physical note delivery option',
      },
      {
        key: 'gift_cards_enabled',
        enabled: false,
        description: 'Enable gift card marketplace (Phase 1.5)',
      },
      {
        key: 'group_notes_enabled',
        enabled: false,
        description: 'Enable group notes feature (Phase 1.5)',
      },
      {
        key: 'wins_enabled',
        enabled: false,
        description: 'Enable wins/celebrations on profiles (Phase 1.5)',
      },
      {
        key: 'audio_notes_enabled',
        enabled: false,
        description: 'Enable audio recording on notes (Phase 1.5)',
      },
      {
        key: 'scheduled_sending_enabled',
        enabled: false,
        description: 'Enable scheduled note sending (Phase 1.5)',
      },
      {
        key: 'note_responses_enabled',
        enabled: false,
        description: 'Enable responses/replies on notes (Phase 1.5)',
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
        description: 'Enable emoji reactions on notes',
      },
      {
        key: 'claiming_enabled',
        enabled: true,
        description: 'Enable note claiming flow',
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
    ])
    .onConflictDoNothing()

  console.log('Seed complete.')
}

seed().catch((err) => {
  console.error('Seed failed:', err)
  process.exit(1)
})
