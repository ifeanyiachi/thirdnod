-- Pinboard wall (variation D): a published group card gets its own reactions and
-- comment thread on its public page, like an individual nod's nod_reactions /
-- nod_responses. Signed-in users only; the per-card guest reactions stay as they are.

CREATE TABLE IF NOT EXISTS "group_nod_reactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "group_nod_id" uuid NOT NULL REFERENCES "group_nods"("id") ON DELETE CASCADE,
  "user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "emoji" varchar(10) NOT NULL,
  "created_at" timestamp DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_group_nod_reactions_group_id" ON "group_nod_reactions" USING btree ("group_nod_id");
CREATE UNIQUE INDEX IF NOT EXISTS "uq_group_nod_reactions" ON "group_nod_reactions" USING btree ("group_nod_id", "user_id", "emoji");

CREATE TABLE IF NOT EXISTS "group_nod_responses" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "group_nod_id" uuid NOT NULL REFERENCES "group_nods"("id") ON DELETE CASCADE,
  "user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "response_body" text NOT NULL,
  "created_at" timestamp DEFAULT now(),
  "updated_at" timestamp DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_group_nod_responses_group_id" ON "group_nod_responses" USING btree ("group_nod_id");
