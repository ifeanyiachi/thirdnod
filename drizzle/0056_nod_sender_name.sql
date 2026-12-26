-- Who a nod is from when no user sent it: nods the admin panel sends from Thirdnod itself
-- (sender_id is null). For every other nod it stays null and the sender's account name is used.

ALTER TABLE "nods" ADD COLUMN IF NOT EXISTS "sender_name" varchar(100);
