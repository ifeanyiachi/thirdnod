-- Every gift gets a password made for it, which its sender can look up to pass on.
-- Encrypted by the app (encryptedSecret). claim_password_hash is still what a claim is checked against.
-- Gifts from before this keep whatever they had, and have none to show.

ALTER TABLE "gift_links" ADD COLUMN IF NOT EXISTS "claim_password" text;
