-- What became of a nod sent on WhatsApp: when they said YES to it, when it was read (WhatsApp only
-- says so if their read receipts are on) and when they first opened its link.
-- The flag lets an admin decide whether senders see this.

ALTER TABLE "nod_deliveries" ADD COLUMN IF NOT EXISTS "replied_at" timestamp;
ALTER TABLE "nod_deliveries" ADD COLUMN IF NOT EXISTS "read_at" timestamp;
ALTER TABLE "nod_deliveries" ADD COLUMN IF NOT EXISTS "opened_at" timestamp;

INSERT INTO "feature_flags" ("key", "enabled", "description")
VALUES ('whatsapp_open_details_enabled', true, 'Show senders whether their WhatsApp nod was delivered, read and opened')
ON CONFLICT ("key") DO NOTHING;
