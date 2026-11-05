-- CreateTable
CREATE TABLE "game_options" (
    "id" TEXT NOT NULL,
    "pitchId" TEXT NOT NULL,
    "format" "MatchFormat" NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "priceAmountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'DZD',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "game_options_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "game_options_duration_check" CHECK ("durationMinutes" BETWEEN 30 AND 180 AND "durationMinutes" % 30 = 0),
    CONSTRAINT "game_options_price_check" CHECK ("priceAmountMinor" >= 0)
);

-- CreateIndex
CREATE INDEX "game_options_pitchId_idx" ON "game_options"("pitchId");

-- One active option per Pitch, Format and Duration. Partial, so inactive history can repeat.
CREATE UNIQUE INDEX "game_options_active_pitch_format_duration_key"
    ON "game_options"("pitchId", "format", "durationMinutes")
    WHERE "isActive";

-- AddForeignKey
ALTER TABLE "game_options" ADD CONSTRAINT "game_options_pitchId_fkey" FOREIGN KEY ("pitchId") REFERENCES "pitches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- DATA STEP: every existing Pitch gets one active 60-minute Game Option at its current size and hourly price.
-- The old pitch size and price columns stay until a later ticket removes them.
INSERT INTO "game_options" ("id", "pitchId", "format", "durationMinutes", "priceAmountMinor", "currency", "isActive", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, p."id", p."size"::text::"MatchFormat", 60, p."priceAmountMinor", p."currency", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "pitches" p
WHERE NOT EXISTS (SELECT 1 FROM "game_options" g WHERE g."pitchId" = p."id");
