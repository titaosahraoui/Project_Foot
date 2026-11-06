-- AlterTable
ALTER TABLE "pitches"
ADD COLUMN "bufferMinutes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "leadTimeHours" INTEGER NOT NULL DEFAULT 2;

-- Check constraints
ALTER TABLE "pitches"
ADD CONSTRAINT "pitches_buffer_minutes_check" CHECK ("bufferMinutes" BETWEEN 0 AND 60 AND "bufferMinutes" % 5 = 0),
ADD CONSTRAINT "pitches_lead_time_hours_check" CHECK ("leadTimeHours" BETWEEN 0 AND 48);
