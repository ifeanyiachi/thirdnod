-- Group card redo Phase 6 (B7): the recipient reacts and thanks without an account.
-- guest_key is the sha256 of a random key the recipient's browser keeps, so a guest
-- can toggle their own reaction off; signed-in reactions keep using user_id.
-- The partial unique index stops a guest double-counting an emoji (user_id is NULL
-- for guests, so uq_nod_reactions doesn't cover them).
-- thank_you_note / thanked_at hold the recipient's one "Thank everyone" message.

ALTER TABLE "nod_reactions" ADD COLUMN IF NOT EXISTS "guest_key" varchar(64);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_nod_reactions_guest" ON "nod_reactions" USING btree ("nod_id", "guest_key", "emoji") WHERE "guest_key" IS NOT NULL;
ALTER TABLE "group_nods" ADD COLUMN IF NOT EXISTS "thank_you_note" varchar(1000);
ALTER TABLE "group_nods" ADD COLUMN IF NOT EXISTS "thanked_at" timestamptz;
