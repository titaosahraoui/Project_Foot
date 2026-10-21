-- CreateEnum
CREATE TYPE "BookingTeamOutcomeType" AS ENUM ('COMPLETED', 'LATE_CANCELLATION', 'NO_SHOW', 'EXCLUDED_OWNER_CANCELLATION');

-- CreateEnum
CREATE TYPE "BookingTeamOutcomeState" AS ENUM ('PENDING_RESPONSE', 'ACCEPTED', 'DISPUTED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "BookingOutcomeDisputeStatus" AS ENUM ('OPEN', 'RESOLVED');

-- CreateTable
CREATE TABLE "booking_outcome_reports" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "reportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "booking_outcome_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_team_outcomes" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "type" "BookingTeamOutcomeType" NOT NULL,
    "state" "BookingTeamOutcomeState" NOT NULL DEFAULT 'PENDING_RESPONSE',
    "responseDeadline" TIMESTAMP(3) NOT NULL,
    "finalizedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "booking_team_outcomes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_outcome_disputes" (
    "id" TEXT NOT NULL,
    "teamOutcomeId" TEXT NOT NULL,
    "captainId" TEXT NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "status" "BookingOutcomeDisputeStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "resolutionNotes" VARCHAR(500),

    CONSTRAINT "booking_outcome_disputes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_reliabilities" (
    "teamId" TEXT NOT NULL,
    "completed" INTEGER NOT NULL DEFAULT 0,
    "lateCancellations" INTEGER NOT NULL DEFAULT 0,
    "noShows" INTEGER NOT NULL DEFAULT 0,
    "resolvedCount" INTEGER NOT NULL DEFAULT 0,
    "earnedQuarterPoints" INTEGER NOT NULL DEFAULT 0,
    "percentage" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_reliabilities_pkey" PRIMARY KEY ("teamId")
);

-- CreateIndex
CREATE UNIQUE INDEX "booking_outcome_reports_bookingId_key" ON "booking_outcome_reports"("bookingId");

-- CreateIndex
CREATE INDEX "booking_outcome_reports_ownerId_idx" ON "booking_outcome_reports"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "booking_team_outcomes_bookingId_teamId_key" ON "booking_team_outcomes"("bookingId", "teamId");

-- CreateIndex
CREATE INDEX "booking_team_outcomes_reportId_idx" ON "booking_team_outcomes"("reportId");

-- CreateIndex
CREATE INDEX "booking_team_outcomes_bookingId_idx" ON "booking_team_outcomes"("bookingId");

-- CreateIndex
CREATE INDEX "booking_team_outcomes_teamId_idx" ON "booking_team_outcomes"("teamId");

-- CreateIndex
CREATE INDEX "booking_team_outcomes_state_responseDeadline_idx" ON "booking_team_outcomes"("state", "responseDeadline");

-- CreateIndex
CREATE UNIQUE INDEX "booking_outcome_disputes_teamOutcomeId_key" ON "booking_outcome_disputes"("teamOutcomeId");

-- CreateIndex
CREATE INDEX "booking_outcome_disputes_captainId_idx" ON "booking_outcome_disputes"("captainId");

-- CreateIndex
CREATE INDEX "booking_outcome_disputes_status_idx" ON "booking_outcome_disputes"("status");

-- CreateIndex
CREATE INDEX "booking_outcome_disputes_resolvedById_idx" ON "booking_outcome_disputes"("resolvedById");

-- AddForeignKey
ALTER TABLE "booking_outcome_reports" ADD CONSTRAINT "booking_outcome_reports_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_outcome_reports" ADD CONSTRAINT "booking_outcome_reports_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_team_outcomes" ADD CONSTRAINT "booking_team_outcomes_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "booking_outcome_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_team_outcomes" ADD CONSTRAINT "booking_team_outcomes_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_team_outcomes" ADD CONSTRAINT "booking_team_outcomes_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_outcome_disputes" ADD CONSTRAINT "booking_outcome_disputes_teamOutcomeId_fkey" FOREIGN KEY ("teamOutcomeId") REFERENCES "booking_team_outcomes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_outcome_disputes" ADD CONSTRAINT "booking_outcome_disputes_captainId_fkey" FOREIGN KEY ("captainId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_outcome_disputes" ADD CONSTRAINT "booking_outcome_disputes_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_reliabilities" ADD CONSTRAINT "team_reliabilities_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;
