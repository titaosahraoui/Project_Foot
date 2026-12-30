-- Withdrawals, moves and deadlines of a tournament (Spec 26, #366). Only adds: the released API
-- keeps working against this schema.

-- AlterEnum
ALTER TYPE "TournamentEntryState" ADD VALUE 'REMOVED';

-- AlterTable
ALTER TABLE "tournament_entries" ADD COLUMN "removalReason" TEXT,
ADD COLUMN "unanswered" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "tournament_matches" ADD COLUMN "moveReason" TEXT,
ADD COLUMN "shortNotice" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "booking_team_outcomes" ADD COLUMN "excused" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "matches" ADD COLUMN "scoreRequestedAt" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "match_result_submissions" ADD COLUMN "awayShootout" INTEGER,
ADD COLUMN "homeShootout" INTEGER;
