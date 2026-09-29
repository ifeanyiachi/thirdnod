-- Phase 5: API idempotency and audit logging foundations.

CREATE TABLE IF NOT EXISTS "api_idempotency_keys" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "scope" varchar(160) NOT NULL,
  "key" varchar(255) NOT NULL,
  "request_hash" varchar(64) NOT NULL,
  "status_code" integer,
  "response_body" jsonb,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "expires_at" timestamp NOT NULL,
  CONSTRAINT "uq_api_idempotency_scope_key" UNIQUE ("scope", "key")
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_api_idempotency_expires"
  ON "api_idempotency_keys" ("expires_at");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "actor_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "workspace_id" uuid REFERENCES "workspaces"("id") ON DELETE set null,
  "action" varchar(120) NOT NULL,
  "resource_type" varchar(80) NOT NULL,
  "resource_id" varchar(255),
  "request_id" varchar(120),
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_audit_logs_workspace_created"
  ON "audit_logs" ("workspace_id", "created_at");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_audit_logs_actor_created"
  ON "audit_logs" ("actor_user_id", "created_at");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_audit_logs_resource"
  ON "audit_logs" ("resource_type", "resource_id");
