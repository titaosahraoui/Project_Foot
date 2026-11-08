-- Lead Time is stored in minutes (0-2880, default 120).
ALTER TABLE "pitches" DROP CONSTRAINT "pitches_lead_time_hours_check";
ALTER TABLE "pitches" ADD COLUMN "leadTimeMinutes" INTEGER NOT NULL DEFAULT 120;
UPDATE "pitches" SET "leadTimeMinutes" = "leadTimeHours" * 60;
ALTER TABLE "pitches" DROP COLUMN "leadTimeHours";
ALTER TABLE "pitches" ADD CONSTRAINT "pitches_lead_time_minutes_check" CHECK ("leadTimeMinutes" BETWEEN 0 AND 2880);
