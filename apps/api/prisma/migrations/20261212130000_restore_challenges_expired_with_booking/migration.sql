-- Restores challenges that were expired by mistake (#178): an accepted challenge
-- whose Booking is waiting for the Pitch Owner or confirmed must not expire.
-- This migration changes data.
UPDATE "match_challenges" AS c
SET "status" = 'ACCEPTED',
    "updatedAt" = now()
WHERE c."status" = 'EXPIRED'
  AND c."respondedAt" IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM "bookings" AS b
    WHERE b."challengeId" = c."id"
      AND b."status" IN ('PENDING_OWNER_CONFIRMATION', 'CONFIRMED')
  );
