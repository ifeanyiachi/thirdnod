-- Second factor for the admin panel (separate repo, same database). Only the admin panel uses
-- these. admin_session_checks marks the sessions that passed a code check there: this app shares
-- accounts, sessions and the signing key but asks for no code, so its sessions must not count.

CREATE TABLE IF NOT EXISTS "admin_two_factor" (
  "user_id" uuid PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "secret" text NOT NULL,
  "backup_codes" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "last_used_step" bigint,
  "confirmed_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "admin_session_checks" (
  "session_id" uuid PRIMARY KEY NOT NULL REFERENCES "sessions"("id") ON DELETE CASCADE,
  "signed_in_at" timestamp DEFAULT now() NOT NULL,
  "code_at" timestamp DEFAULT now() NOT NULL
);
