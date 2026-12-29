-- CreateEnum
CREATE TYPE "DirectBookingStatus" AS ENUM ('BOOKED', 'CANCELLED', 'DID_NOT_COME');

-- CreateTable
CREATE TABLE "direct_bookings" (
    "id" TEXT NOT NULL,
    "pitchId" TEXT NOT NULL,
    "startAt" TIMESTAMPTZ(3) NOT NULL,
    "endAt" TIMESTAMPTZ(3) NOT NULL,
    "priceAmountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'DZD',
    "gameOptionId" TEXT,
    "format" "MatchFormat",
    "customerName" TEXT,
    "customerPhone" TEXT,
    "note" TEXT,
    "status" "DirectBookingStatus" NOT NULL DEFAULT 'BOOKED',
    "paymentStatus" "OfflinePaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "direct_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "direct_bookings_pitchId_startAt_endAt_idx" ON "direct_bookings"("pitchId", "startAt", "endAt");

-- CreateIndex
CREATE INDEX "direct_bookings_endAt_idx" ON "direct_bookings"("endAt");

-- AddForeignKey
ALTER TABLE "direct_bookings" ADD CONSTRAINT "direct_bookings_pitchId_fkey" FOREIGN KEY ("pitchId") REFERENCES "pitches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "direct_bookings" ADD CONSTRAINT "direct_bookings_gameOptionId_fkey" FOREIGN KEY ("gameOptionId") REFERENCES "game_options"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Two booked Direct Bookings never overlap on a Pitch. Touching ends are allowed, as for bookings.
-- Overlaps with the bookings table are prevented by a lock on the Pitch's row (ADR 0011).
ALTER TABLE "direct_bookings"
ADD CONSTRAINT "direct_bookings_pitch_time_exclusion"
EXCLUDE USING gist (
  "pitchId" WITH =,
  tstzrange("startAt", "endAt", '[)') WITH &&
)
WHERE ("status" = 'BOOKED');

-- Customers' names and phones. The API connects as the table's owner, which this doesn't limit.
-- With no policy, nobody else can read them, such as through Supabase's own Data API.
ALTER TABLE "direct_bookings" ENABLE ROW LEVEL SECURITY;
