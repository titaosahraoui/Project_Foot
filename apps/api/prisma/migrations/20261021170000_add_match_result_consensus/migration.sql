-- CreateEnum
CREATE TYPE "MatchResultSubmitterRole" AS ENUM ('HOME_CAPTAIN', 'AWAY_CAPTAIN', 'PITCH_OWNER');

-- CreateEnum
CREATE TYPE "ResultVerificationMethod" AS ENUM ('UNANIMOUS', 'MAJORITY', 'CAPTAINS_AGREED', 'ADMIN_RESOLVED');

-- CreateEnum
CREATE TYPE "MatchResultDisputeStatus" AS ENUM ('OPEN', 'RESOLVED');

-- CreateTable
CREATE TABLE "match_result_submissions" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "submitterUserId" TEXT NOT NULL,
    "role" "MatchResultSubmitterRole" NOT NULL,
    "homeScore" INTEGER NOT NULL,
    "awayScore" INTEGER NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_result_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_results" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "homeScore" INTEGER NOT NULL,
    "awayScore" INTEGER NOT NULL,
    "verificationMethod" "ResultVerificationMethod" NOT NULL,
    "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "match_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_result_disputes" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "openedById" TEXT,
    "reason" VARCHAR(500) NOT NULL,
    "status" "MatchResultDisputeStatus" NOT NULL DEFAULT 'OPEN',
    "resolutionNotes" VARCHAR(500),
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "resolvedHomeScore" INTEGER,
    "resolvedAwayScore" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "match_result_disputes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "match_result_submissions_matchId_role_key" ON "match_result_submissions"("matchId", "role");

-- CreateIndex
CREATE INDEX "match_result_submissions_matchId_idx" ON "match_result_submissions"("matchId");

-- CreateIndex
CREATE INDEX "match_result_submissions_submitterUserId_idx" ON "match_result_submissions"("submitterUserId");

-- CreateIndex
CREATE UNIQUE INDEX "match_results_matchId_key" ON "match_results"("matchId");

-- CreateIndex
CREATE INDEX "match_results_verificationMethod_idx" ON "match_results"("verificationMethod");

-- CreateIndex
CREATE INDEX "match_results_verifiedById_idx" ON "match_results"("verifiedById");

-- CreateIndex
CREATE INDEX "match_result_disputes_matchId_idx" ON "match_result_disputes"("matchId");

-- CreateIndex
CREATE INDEX "match_result_disputes_status_idx" ON "match_result_disputes"("status");

-- CreateIndex
CREATE INDEX "match_result_disputes_openedById_idx" ON "match_result_disputes"("openedById");

-- CreateIndex
CREATE INDEX "match_result_disputes_resolvedById_idx" ON "match_result_disputes"("resolvedById");

-- AddForeignKey
ALTER TABLE "match_result_submissions" ADD CONSTRAINT "match_result_submissions_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_result_submissions" ADD CONSTRAINT "match_result_submissions_submitterUserId_fkey" FOREIGN KEY ("submitterUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_results" ADD CONSTRAINT "match_results_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_results" ADD CONSTRAINT "match_results_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_result_disputes" ADD CONSTRAINT "match_result_disputes_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_result_disputes" ADD CONSTRAINT "match_result_disputes_openedById_fkey" FOREIGN KEY ("openedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_result_disputes" ADD CONSTRAINT "match_result_disputes_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
