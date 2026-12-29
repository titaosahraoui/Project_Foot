-- CreateTable
CREATE TABLE "weekly_bookings" (
    "id" TEXT NOT NULL,
    "pitchId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "endDay" DATE NOT NULL,
    "gameOptionId" TEXT,
    "format" "MatchFormat",
    "priceAmountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'DZD',
    "customerName" TEXT,
    "customerPhone" TEXT,
    "note" TEXT,
    "stoppedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "weekly_bookings_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "direct_bookings" ADD COLUMN "weeklyBookingId" TEXT;

-- CreateIndex
CREATE INDEX "weekly_bookings_pitchId_idx" ON "weekly_bookings"("pitchId");

-- CreateIndex
CREATE INDEX "direct_bookings_weeklyBookingId_startAt_idx" ON "direct_bookings"("weeklyBookingId", "startAt");

-- AddForeignKey
ALTER TABLE "weekly_bookings" ADD CONSTRAINT "weekly_bookings_pitchId_fkey" FOREIGN KEY ("pitchId") REFERENCES "pitches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_bookings" ADD CONSTRAINT "weekly_bookings_gameOptionId_fkey" FOREIGN KEY ("gameOptionId") REFERENCES "game_options"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "direct_bookings" ADD CONSTRAINT "direct_bookings_weeklyBookingId_fkey" FOREIGN KEY ("weeklyBookingId") REFERENCES "weekly_bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Customers' names and phones, as on direct_bookings: only the API, the table's owner, reads them.
ALTER TABLE "weekly_bookings" ENABLE ROW LEVEL SECURITY;
