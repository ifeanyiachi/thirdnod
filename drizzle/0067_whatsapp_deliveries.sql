-- Nods sent on WhatsApp from our own number (WasenderAPI) wait in nod_deliveries for a worker.
-- run_at is when it looks at a row next: to send it, or to ask the provider how it went.
-- whatsapp_opt_outs holds a keyed hash of each number that replied STOP.

ALTER TABLE "nod_deliveries" ADD COLUMN IF NOT EXISTS "provider_message_id" varchar(64);
ALTER TABLE "nod_deliveries" ADD COLUMN IF NOT EXISTS "attempts" integer DEFAULT 0 NOT NULL;
ALTER TABLE "nod_deliveries" ADD COLUMN IF NOT EXISTS "run_at" timestamp;
CREATE INDEX IF NOT EXISTS "idx_nod_deliveries_run_at" ON "nod_deliveries" ("run_at") WHERE "run_at" IS NOT NULL;

CREATE TABLE IF NOT EXISTS "whatsapp_opt_outs" (
  "phone_hash" varchar(64) PRIMARY KEY NOT NULL,
  "created_at" timestamp DEFAULT now()
);
