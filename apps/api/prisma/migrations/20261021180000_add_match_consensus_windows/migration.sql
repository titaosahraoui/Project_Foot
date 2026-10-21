-- CreateEnum
CREATE TYPE "MatchConsensusWindowStatus" AS ENUM ('OPEN', 'DISPUTED', 'VERIFIED');

-- CreateTable
CREATE TABLE "match_consensus_windows" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "proposedHomeScore" INTEGER NOT NULL,
    "proposedAwayScore" INTEGER NOT NULL,
    "dissentingRole" "MatchResultSubmitterRole",
    "opensAt" TIMESTAMP(3) NOT NULL,
    "closesAt" TIMESTAMP(3) NOT NULL,
    "status" "MatchConsensusWindowStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "match_consensus_windows_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "match_consensus_windows_matchId_key" ON "match_consensus_windows"("matchId");

-- CreateIndex
CREATE INDEX "match_consensus_windows_status_idx" ON "match_consensus_windows"("status");

-- CreateIndex
CREATE INDEX "match_consensus_windows_closesAt_idx" ON "match_consensus_windows"("closesAt");

-- AddForeignKey
ALTER TABLE "match_consensus_windows" ADD CONSTRAINT "match_consensus_windows_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
