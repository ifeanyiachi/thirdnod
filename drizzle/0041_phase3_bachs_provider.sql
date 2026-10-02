-- Phase 3: enable the provider-neutral checkout flows to persist Bachs payments.
DO $$
BEGIN
  ALTER TYPE "public"."payment_provider" ADD VALUE IF NOT EXISTS 'bachs';
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
