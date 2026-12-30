-- The first WhatsApp message asks people to reply YES, and the link follows once they do.
-- awaiting_reply is true from queueing until then; phone_hash finds a number's waiting nods.
-- whatsapp_opt_ins holds a keyed hash of each number that said YES: later nods carry the link at once.

ALTER TABLE "nod_deliveries" ADD COLUMN IF NOT EXISTS "phone_hash" varchar(64);
ALTER TABLE "nod_deliveries" ADD COLUMN IF NOT EXISTS "awaiting_reply" boolean DEFAULT false NOT NULL;
CREATE INDEX IF NOT EXISTS "idx_nod_deliveries_awaiting" ON "nod_deliveries" ("phone_hash") WHERE "awaiting_reply";

CREATE TABLE IF NOT EXISTS "whatsapp_opt_ins" (
  "phone_hash" varchar(64) PRIMARY KEY NOT NULL,
  "created_at" timestamp DEFAULT now()
);
