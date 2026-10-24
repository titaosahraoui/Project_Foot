-- CreateTable
CREATE TABLE "rating_histories" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "opponentTeamId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "ratingBefore" INTEGER NOT NULL,
    "expectedScore" DECIMAL(6,4) NOT NULL,
    "actualScore" DECIMAL(6,4) NOT NULL,
    "ratingChange" INTEGER NOT NULL,
    "ratingAfter" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rating_histories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rating_histories_matchId_teamId_key" ON "rating_histories"("matchId", "teamId");

-- CreateIndex
CREATE INDEX "rating_histories_teamId_createdAt_idx" ON "rating_histories"("teamId", "createdAt");

-- CreateIndex
CREATE INDEX "rating_histories_matchId_idx" ON "rating_histories"("matchId");

-- AddForeignKey
ALTER TABLE "rating_histories" ADD CONSTRAINT "rating_histories_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rating_histories" ADD CONSTRAINT "rating_histories_opponentTeamId_fkey" FOREIGN KEY ("opponentTeamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rating_histories" ADD CONSTRAINT "rating_histories_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
