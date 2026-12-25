-- Promotions and what each Player has seen (Spec 18, #264). Only adds: the released API keeps
-- working against this schema. The last two statements fill the new columns.

-- AlterTable
ALTER TABLE "player_rating_histories" ADD COLUMN     "divisionAfter" INTEGER,
ADD COLUMN     "divisionBefore" INTEGER;

-- AlterTable
ALTER TABLE "player_ratings" ADD COLUMN     "seenMatches" INTEGER NOT NULL DEFAULT 0;

-- Every result so far counts as seen, so nobody gets an animation because this shipped.
UPDATE "player_ratings"
SET "seenMatches" = "matchesPlayed";

-- The Division each Player last saw is the one they hold now. It goes on their latest match,
-- which is where the next Promotion is measured from. Players in Placement have none.
UPDATE "player_rating_histories" AS history
SET "divisionAfter" = rating."division"
FROM "player_ratings" AS rating
WHERE rating."userId" = history."userId"
  AND rating."matchesPlayed" = history."matchNumber"
  AND rating."division" IS NOT NULL;
