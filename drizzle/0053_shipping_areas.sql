-- Delivery prices by country, state and area (Shop -> Shipping in the admin). A zone is now one
-- price: a whole state ("states" = that state), an area of it ("area" set), or, with no state,
-- every state without a price of its own.
ALTER TABLE "shipping_zones" ADD COLUMN IF NOT EXISTS "area" varchar(100);

-- Zones made in the old editor could hold several countries or states. Give each its own copy,
-- so each can be edited alone. Finds nothing to do on a second run.
DO $$
DECLARE
  z record;
  c record;
  s text;
  copy_id uuid;
BEGIN
  FOR c IN
    SELECT zc.id, zc.zone_id FROM shipping_zone_countries zc
    WHERE EXISTS (
      SELECT 1 FROM shipping_zone_countries o
      WHERE o.zone_id = zc.zone_id AND (o.created_at, o.id) < (zc.created_at, zc.id)
    )
  LOOP
    INSERT INTO shipping_zones (name, states, is_active, created_at)
      SELECT name, states, is_active, created_at FROM shipping_zones WHERE id = c.zone_id RETURNING id INTO copy_id;
    INSERT INTO shipping_rates (zone_id, name, min_weight_grams, max_weight_grams, price, currency_code, estimated_days_min, estimated_days_max, is_active)
      SELECT copy_id, name, min_weight_grams, max_weight_grams, price, currency_code, estimated_days_min, estimated_days_max, is_active
      FROM shipping_rates WHERE zone_id = c.zone_id;
    UPDATE shipping_zone_countries SET zone_id = copy_id WHERE id = c.id;
  END LOOP;

  FOR z IN SELECT * FROM shipping_zones WHERE cardinality(states) > 1 LOOP
    FOREACH s IN ARRAY z.states[2:] LOOP
      INSERT INTO shipping_zones (name, states, is_active, created_at)
        VALUES (s, ARRAY[s], z.is_active, z.created_at) RETURNING id INTO copy_id;
      INSERT INTO shipping_zone_countries (zone_id, country_code)
        SELECT copy_id, country_code FROM shipping_zone_countries WHERE zone_id = z.id;
      INSERT INTO shipping_rates (zone_id, name, min_weight_grams, max_weight_grams, price, currency_code, estimated_days_min, estimated_days_max, is_active)
        SELECT copy_id, name, min_weight_grams, max_weight_grams, price, currency_code, estimated_days_min, estimated_days_max, is_active
        FROM shipping_rates WHERE zone_id = z.id;
    END LOOP;
    UPDATE shipping_zones SET states = z.states[1:1] WHERE id = z.id;
  END LOOP;
END $$;

-- Checkout already says where it's going: "Delivery to Lagos", then "Standard" or "Express".
UPDATE "shipping_rates" SET "name" = 'Standard' WHERE "name" ILIKE 'standard delivery%';
UPDATE "shipping_rates" SET "name" = 'Express' WHERE "name" ILIKE 'express delivery%';
