-- The admin panel (separate repo, same database) records every admin action and keeps staff
-- notes in these two tables. They left this repo's schema and 0000 when the panel moved out,
-- so a database built from these migrations never had them. Only the admin panel uses them.
-- target_id is text in the log because some targets are not UUIDs (ai_agent_settings 'default').

CREATE TABLE IF NOT EXISTS "admin_action_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "admin_id" uuid NOT NULL REFERENCES "users"("id"),
  "action" varchar(100) NOT NULL,
  "target_type" varchar(50) NOT NULL,
  "target_id" text,
  "details" jsonb DEFAULT '{}'::jsonb,
  "ip_address" varchar(45),
  "created_at" timestamp DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_admin_logs_admin" ON "admin_action_logs" USING btree ("admin_id");
CREATE INDEX IF NOT EXISTS "idx_admin_logs_action" ON "admin_action_logs" USING btree ("action");
CREATE INDEX IF NOT EXISTS "idx_admin_logs_target" ON "admin_action_logs" USING btree ("target_type", "target_id");
CREATE INDEX IF NOT EXISTS "idx_admin_logs_created" ON "admin_action_logs" USING btree ("created_at");

CREATE TABLE IF NOT EXISTS "admin_internal_notes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "admin_id" uuid NOT NULL REFERENCES "users"("id"),
  "target_type" varchar(50) NOT NULL,
  "target_id" uuid NOT NULL,
  "content" text NOT NULL,
  "created_at" timestamp DEFAULT now(),
  "updated_at" timestamp DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_admin_notes_admin" ON "admin_internal_notes" USING btree ("admin_id");
CREATE INDEX IF NOT EXISTS "idx_admin_notes_target" ON "admin_internal_notes" USING btree ("target_type", "target_id");
