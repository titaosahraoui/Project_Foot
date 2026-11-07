-- AlterTable
ALTER TABLE "bookings" ADD COLUMN "gameOptionId" TEXT,
ADD COLUMN "format" "MatchFormat",
ADD COLUMN "durationMinutes" INTEGER;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_gameOptionId_fkey" FOREIGN KEY ("gameOptionId") REFERENCES "game_options"("id") ON DELETE SET NULL ON UPDATE CASCADE;
