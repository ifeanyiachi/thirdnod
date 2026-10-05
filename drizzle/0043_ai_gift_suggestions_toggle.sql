-- Nod creator Phase 8: admin toggle for AI gift suggestions in the composer's
-- Send row. When off, only the gift-suggestion rules and featured gifts are used.

ALTER TABLE "ai_agent_settings" ADD COLUMN IF NOT EXISTS "gift_suggestions_enabled" boolean DEFAULT true NOT NULL;
