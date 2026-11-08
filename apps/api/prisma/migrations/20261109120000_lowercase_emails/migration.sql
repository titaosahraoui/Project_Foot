-- One email, one account, any capitalisation: store emails lowercased.
-- Stops (listing the clashing emails) instead of picking a winner if two accounts would collide.
DO $$
DECLARE clashes text;
BEGIN
  SELECT string_agg(lower("email") || ' (' || n || ' accounts)', ', ') INTO clashes
  FROM (SELECT "email", count(*) OVER (PARTITION BY lower("email")) AS n FROM "users") d
  WHERE n > 1;
  IF clashes IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot lowercase emails, these would collide: %', clashes;
  END IF;
END $$;

UPDATE "users" SET "email" = lower("email") WHERE "email" <> lower("email");
