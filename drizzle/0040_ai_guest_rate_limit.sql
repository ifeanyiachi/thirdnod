-- Admin-configurable AI limit for signed-out visitors (counted per IP).

ALTER TABLE "ai_agent_settings" ADD COLUMN IF NOT EXISTS "guest_message_limit" integer;
ALTER TABLE "ai_agent_settings" ADD COLUMN IF NOT EXISTS "guest_limit_period" varchar(20);
