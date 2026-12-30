-- A tournament match's Booking, Teams and score (Spec 26, #365). The released API keeps working
-- against this schema: every Booking it makes has a challenge.

-- AlterEnum
ALTER TYPE "ResultVerificationMethod" ADD VALUE 'PITCH_OWNER';

-- AlterTable
ALTER TABLE "bookings" ALTER COLUMN "challengeId" DROP NOT NULL,
ADD COLUMN "tournamentMatchId" TEXT;

-- AlterTable
ALTER TABLE "tournament_matches" ADD COLUMN "homeTeamId" TEXT,
ADD COLUMN "awayTeamId" TEXT,
ADD COLUMN "homeScore" INTEGER,
ADD COLUMN "awayScore" INTEGER,
ADD COLUMN "homeShootout" INTEGER,
ADD COLUMN "awayShootout" INTEGER,
ADD COLUMN "walkover" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "bookings_tournamentMatchId_idx" ON "bookings"("tournamentMatchId");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tournamentMatchId_fkey" FOREIGN KEY ("tournamentMatchId") REFERENCES "tournament_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_matches" ADD CONSTRAINT "tournament_matches_homeTeamId_fkey" FOREIGN KEY ("homeTeamId") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_matches" ADD CONSTRAINT "tournament_matches_awayTeamId_fkey" FOREIGN KEY ("awayTeamId") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A Booking has a challenge or a tournament match, never both and never neither (ADR 0013).
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_challenge_or_tournament_match"
CHECK (num_nonnulls("challengeId", "tournamentMatchId") = 1);

-- One Booking at a time holds a tournament match, as for a challenge.
CREATE UNIQUE INDEX "bookings_active_tournament_match_unique"
ON "bookings"("tournamentMatchId")
WHERE "status" IN ('PENDING_OWNER_CONFIRMATION', 'CONFIRMED');
