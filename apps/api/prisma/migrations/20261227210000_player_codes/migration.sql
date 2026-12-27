-- Player codes (Spec 20, #299). Only adds a function and a column with a default: the released API
-- keeps working against this schema, and the accounts it creates get a code too.

-- Six characters, without any that look alike (0 O, 1 I L, 2 Z, 5 S, 8 B, U V). It never returns a
-- code already in use, so two accounts can only meet if they are created in the same instant.
CREATE FUNCTION "generate_player_code"() RETURNS TEXT
LANGUAGE plpgsql VOLATILE
SET search_path FROM CURRENT
AS $$
DECLARE
  alphabet CONSTANT TEXT := '34679ACDEFGHJKMNPQRTVWXY';
  code TEXT;
BEGIN
  LOOP
    SELECT string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
      INTO code FROM generate_series(1, 6);
    EXIT WHEN NOT EXISTS (SELECT 1 FROM "users" WHERE "playerCode" = code);
  END LOOP;
  RETURN code;
END;
$$;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "playerCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "users_playerCode_key" ON "users"("playerCode");

ALTER TABLE "users" ALTER COLUMN "playerCode" SET DEFAULT generate_player_code();

-- One account at a time, so each code is checked against the ones before it.
DO $$
DECLARE
  account RECORD;
BEGIN
  FOR account IN SELECT "id" FROM "users" LOOP
    UPDATE "users" SET "playerCode" = generate_player_code() WHERE "id" = account."id";
  END LOOP;
END;
$$;

ALTER TABLE "users" ALTER COLUMN "playerCode" SET NOT NULL;
