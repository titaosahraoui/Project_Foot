-- Whether an address was only typed in, which "has a password" stood for until passwords could be
-- added and removed (ADR 0009, #302).
ALTER TABLE "users" ADD COLUMN "emailTyped" BOOLEAN NOT NULL DEFAULT true;

UPDATE "users" SET "emailTyped" = false WHERE "passwordHash" IS NULL;
