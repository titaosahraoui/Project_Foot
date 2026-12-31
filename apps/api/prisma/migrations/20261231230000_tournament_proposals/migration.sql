-- A Player proposes a tournament to a Pitch Owner, who answers with an offer (Spec 27, #379). It
-- becomes a tournament when the Player confirms. Only adds and relaxes: the released API keeps
-- working against this schema.

-- AlterEnum
ALTER TYPE "TournamentStatus" ADD VALUE 'PROPOSED';
ALTER TYPE "TournamentStatus" ADD VALUE 'OFFERED';
ALTER TYPE "TournamentStatus" ADD VALUE 'DECLINED';
ALTER TYPE "TournamentStatus" ADD VALUE 'REFUSED';
ALTER TYPE "TournamentStatus" ADD VALUE 'EXPIRED';

-- AlterTable
ALTER TABLE "tournaments" ADD COLUMN "hostTeamId" TEXT,
ADD COLUMN "proposedPitchId" TEXT,
ADD COLUMN "firstDay" DATE,
ADD COLUMN "lastDay" DATE,
ADD COLUMN "weekdays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
ADD COLUMN "message" TEXT,
ADD COLUMN "respondBy" TIMESTAMPTZ(3),
ADD COLUMN "priceAmountMinor" INTEGER,
ALTER COLUMN "durationMinutes" DROP NOT NULL,
ALTER COLUMN "entryFeeAmountMinor" DROP NOT NULL,
ALTER COLUMN "prize" DROP NOT NULL,
ALTER COLUMN "closesAt" DROP NOT NULL;

-- Only a proposal can do without its terms. It names the older states, because PostgreSQL can't use
-- a new one in the transaction that adds it.
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_terms_check" CHECK (
  "status" NOT IN ('OPEN', 'DRAWN', 'CANCELLED')
  OR ("durationMinutes" IS NOT NULL AND "entryFeeAmountMinor" IS NOT NULL AND "prize" IS NOT NULL AND "closesAt" IS NOT NULL)
);

-- AddForeignKey
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_hostTeamId_fkey" FOREIGN KEY ("hostTeamId") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_proposedPitchId_fkey" FOREIGN KEY ("proposedPitchId") REFERENCES "pitches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
