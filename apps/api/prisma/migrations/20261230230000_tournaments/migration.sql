-- Tournaments (Spec 26, #363). Only adds: the released API keeps working against this schema.

-- CreateEnum
CREATE TYPE "TournamentStatus" AS ENUM ('OPEN', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TournamentStage" AS ENUM ('GROUP', 'QUARTER_FINAL', 'SEMI_FINAL', 'FINAL');

-- CreateTable
CREATE TABLE "tournaments" (
    "id" TEXT NOT NULL,
    "hostId" TEXT NOT NULL,
    "pitchOwnerId" TEXT NOT NULL,
    "city" "City" NOT NULL,
    "name" TEXT NOT NULL,
    "format" "MatchFormat" NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "places" INTEGER NOT NULL,
    "entryFeeAmountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'DZD',
    "prize" TEXT NOT NULL,
    "note" TEXT,
    "closesAt" TIMESTAMPTZ(3) NOT NULL,
    "status" "TournamentStatus" NOT NULL DEFAULT 'OPEN',
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tournaments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_matches" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "stage" "TournamentStage" NOT NULL,
    "group" TEXT,
    "home" TEXT NOT NULL,
    "away" TEXT NOT NULL,
    "pitchId" TEXT NOT NULL,
    "startAt" TIMESTAMPTZ(3) NOT NULL,
    "endAt" TIMESTAMPTZ(3) NOT NULL,
    "holdsTime" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "tournament_matches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tournament_matches_pitchId_startAt_endAt_idx" ON "tournament_matches"("pitchId", "startAt", "endAt");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_matches_tournamentId_number_key" ON "tournament_matches"("tournamentId", "number");

-- AddForeignKey
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_pitchOwnerId_fkey" FOREIGN KEY ("pitchOwnerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_matches" ADD CONSTRAINT "tournament_matches_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_matches" ADD CONSTRAINT "tournament_matches_pitchId_fkey" FOREIGN KEY ("pitchId") REFERENCES "pitches"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Two tournament matches never hold overlapping times on a Pitch. Touching ends are allowed, as for bookings.
-- Overlaps with bookings, direct_bookings and Closures are prevented by a lock on the Pitch's row (ADR 0011, ADR 0013).
ALTER TABLE "tournament_matches"
ADD CONSTRAINT "tournament_matches_pitch_time_exclusion"
EXCLUDE USING gist (
  "pitchId" WITH =,
  tstzrange("startAt", "endAt", '[)') WITH &&
)
WHERE ("holdsTime");

-- Only the API, the tables' owner, reads and writes them. With no policy, Supabase's own Data API can't.
ALTER TABLE "tournaments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tournament_matches" ENABLE ROW LEVEL SECURITY;
