-- AlterTable
ALTER TABLE "match_results" ADD COLUMN "ratingAppliedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "match_results_ratingAppliedAt_idx" ON "match_results"("ratingAppliedAt");
