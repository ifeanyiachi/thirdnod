-- Unclaimed gifts are kept for 30 days, not 90, so they don't hold stock for as long.
-- Only where it is still the original 90. Gifts already sent keep the date they were given.

UPDATE "platform_settings" SET "value" = '{"days": 30}'::jsonb, "updated_at" = now()
WHERE "key" = 'gift_link_expiry_days' AND "value" = '{"days": 90}'::jsonb;
