-- Player Elo, Strength and Divisions (Spec 17, #237). Only adds: the released API keeps
-- working against this schema. The last statement changes data.

-- CreateEnum
CREATE TYPE "MatchLineupSource" AS ENUM ('CAPTAIN', 'SAVED_LINEUP');

-- AlterTable
ALTER TABLE "team_ratings" ADD COLUMN     "division" INTEGER;

-- AlterTable
ALTER TABLE "match_lineup_snapshots" ADD COLUMN     "source" "MatchLineupSource" NOT NULL DEFAULT 'CAPTAIN';

-- CreateTable
CREATE TABLE "player_ratings" (
    "userId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL DEFAULT 1000,
    "matchesPlayed" INTEGER NOT NULL DEFAULT 0,
    "division" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "player_ratings_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "player_rating_histories" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "ratingBefore" INTEGER NOT NULL,
    "expectedScore" DECIMAL(6,4) NOT NULL,
    "actualScore" DECIMAL(6,4) NOT NULL,
    "kFactor" INTEGER NOT NULL,
    "ratingChange" INTEGER NOT NULL,
    "ratingAfter" INTEGER NOT NULL,
    "matchNumber" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "player_rating_histories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "player_rating_histories_userId_createdAt_idx" ON "player_rating_histories"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "player_rating_histories_matchId_userId_key" ON "player_rating_histories"("matchId", "userId");

-- AddForeignKey
ALTER TABLE "player_ratings" ADD CONSTRAINT "player_ratings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_rating_histories" ADD CONSTRAINT "player_rating_histories_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_rating_histories" ADD CONSTRAINT "player_rating_histories_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_rating_histories" ADD CONSTRAINT "player_rating_histories_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Every Team with a Verified Result gets the Division of its current Elo: below 800 is 1,
-- then one more for every 100 points, up to 6 from 1200. Unranked Teams have none.
UPDATE "team_ratings"
SET "division" = LEAST(6, GREATEST(1, FLOOR("rating" / 100.0)::int - 6))
WHERE "matchesPlayed" > 0;
