-- A challenge's city (Spec 19, #285). Only adds a column: the released API keeps working against
-- this schema, and a challenge it creates meanwhile is in Algiers, the only open city.

-- AlterTable
ALTER TABLE "match_challenges" ADD COLUMN     "city" "City" NOT NULL DEFAULT 'ALGIERS';

-- The city of the challenger's window, or their Team's home city when the window has none.
UPDATE "match_challenges" AS c
SET "city" = COALESCE(w."city", t."city")
FROM "team_availabilities" AS w, "teams" AS t
WHERE w."id" = c."challengerAvailabilityId" AND t."id" = c."challengerTeamId";

-- A Booking can still fall through and be made again, now from the city's centre, so every
-- accepted challenge gets at least the city's starting radius.
UPDATE "match_challenges"
SET "radiusKm" = GREATEST("radiusKm", CASE "city" WHEN 'ALGIERS' THEN 25 WHEN 'BLIDA' THEN 15 WHEN 'ORAN' THEN 20 END)
WHERE "status" = 'ACCEPTED';

-- Challenges not yet booked move to that city's agreed area: its centre, rounded as
-- `cityArea` in packages/shared, and its starting radius. The others keep the origin they were
-- booked around, which only checks that Booking: responses show the city's centre.
UPDATE "match_challenges" AS c
SET "originLat" = area."lat",
    "originLng" = area."lng",
    "radiusKm" = area."radiusKm"
FROM (VALUES
  ('ALGIERS'::"City", 36.75::float8, 3.06::float8, 25),
  ('BLIDA'::"City", 36.47::float8, 2.83::float8, 15),
  ('ORAN'::"City", 35.7::float8, -0.63::float8, 20)
) AS area("city", "lat", "lng", "radiusKm")
WHERE area."city" = c."city"
  AND c."status" IN ('PENDING', 'ACCEPTED')
  AND NOT EXISTS (
    SELECT 1 FROM "bookings" AS b
    WHERE b."challengeId" = c."id"
      AND b."status" IN ('PENDING_OWNER_CONFIRMATION', 'CONFIRMED')
  );
