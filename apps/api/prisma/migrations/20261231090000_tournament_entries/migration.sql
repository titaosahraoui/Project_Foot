-- Entries and the draw (Spec 26, #364). Only adds: the released API keeps working against this schema.

-- AlterEnum
ALTER TYPE "TournamentStatus" ADD VALUE 'DRAWN' BEFORE 'CANCELLED';

-- CreateEnum
CREATE TYPE "TournamentEntryState" AS ENUM ('ASKED', 'ACCEPTED', 'DECLINED', 'WITHDRAWN');

-- AlterTable
ALTER TABLE "tournaments" ADD COLUMN "drawnAt" TIMESTAMP(3),
ADD COLUMN "drawSeed" TEXT;

-- CreateTable
CREATE TABLE "tournament_entries" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "state" "TournamentEntryState" NOT NULL DEFAULT 'ASKED',
    "paymentStatus" "OfflinePaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "askedAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "group" TEXT,
    "place" INTEGER,
    "drawStrength" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tournament_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tournament_entries_teamId_idx" ON "tournament_entries"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_entries_tournamentId_teamId_key" ON "tournament_entries"("tournamentId", "teamId");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_entries_tournamentId_group_place_key" ON "tournament_entries"("tournamentId", "group", "place");

-- AddForeignKey
ALTER TABLE "tournament_entries" ADD CONSTRAINT "tournament_entries_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_entries" ADD CONSTRAINT "tournament_entries_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Only the API, the tables' owner, reads and writes it. With no policy, Supabase's own Data API can't.
ALTER TABLE "tournament_entries" ENABLE ROW LEVEL SECURITY;
