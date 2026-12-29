-- CreateEnum
CREATE TYPE "MatchReplyAnswer" AS ENUM ('IN', 'OUT');

-- CreateTable
CREATE TABLE "match_replies" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "answer" "MatchReplyAnswer" NOT NULL,
    "setById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "match_replies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "match_replies_teamId_idx" ON "match_replies"("teamId");

-- CreateIndex
CREATE INDEX "match_replies_userId_idx" ON "match_replies"("userId");

-- CreateIndex
CREATE INDEX "match_replies_setById_idx" ON "match_replies"("setById");

-- CreateIndex
CREATE UNIQUE INDEX "match_replies_matchId_teamId_userId_key" ON "match_replies"("matchId", "teamId", "userId");

-- AddForeignKey
ALTER TABLE "match_replies" ADD CONSTRAINT "match_replies_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_replies" ADD CONSTRAINT "match_replies_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_replies" ADD CONSTRAINT "match_replies_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_replies" ADD CONSTRAINT "match_replies_setById_fkey" FOREIGN KEY ("setById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

