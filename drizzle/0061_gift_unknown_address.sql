-- A gift can be paid for without knowing where it goes: the recipient adds the address when they claim it.
-- awaiting_address is true from checkout until then, and nothing on the order may ship while it is.
-- link_emailed_at is when the recipient was emailed their gift link.

ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "awaiting_address" boolean DEFAULT false NOT NULL;
ALTER TABLE "gift_links" ADD COLUMN IF NOT EXISTS "link_emailed_at" timestamp;
