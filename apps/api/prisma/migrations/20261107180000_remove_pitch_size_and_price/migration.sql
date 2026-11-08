-- DATA STEP 1: Bookings made before Game Options get Format and Duration snapshots
-- from their former pitch size and their start/end. (Price is already snapshotted.)
UPDATE "bookings" b
SET "format" = COALESCE(b."format", p."size"::text::"MatchFormat"),
    "durationMinutes" = COALESCE(b."durationMinutes", ROUND(EXTRACT(EPOCH FROM (b."endAt" - b."startAt")) / 60)::integer)
FROM "pitches" p
WHERE b."pitchId" = p."id"
  AND (b."format" IS NULL OR b."durationMinutes" IS NULL);

-- DATA STEP 2: Operating Hours sit on the half-hour. Existing hours are rounded inwards
-- (start up, end down); a rule that no longer holds any time is removed.
DELETE FROM "pitch_availability_rules"
WHERE CEIL("startMinute" / 30.0) * 30 >= FLOOR("endMinute" / 30.0) * 30;

UPDATE "pitch_availability_rules"
SET "startMinute" = (CEIL("startMinute" / 30.0) * 30)::integer,
    "endMinute" = (FLOOR("endMinute" / 30.0) * 30)::integer
WHERE "startMinute" % 30 <> 0 OR "endMinute" % 30 <> 0;

ALTER TABLE "pitch_availability_rules"
ADD CONSTRAINT "pitch_availability_rules_half_hour_check"
CHECK ("startMinute" % 30 = 0 AND "endMinute" % 30 = 0);

-- Pitches no longer carry a size or an hourly price; Game Options do.
ALTER TABLE "pitches" DROP COLUMN "size", DROP COLUMN "priceAmountMinor";
DROP TYPE "PitchSize";
