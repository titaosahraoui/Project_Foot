-- Deleting an account (Spec 20, #297). Only adds a nullable column: the released API keeps working
-- against this schema.

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- What a Captain or Pitch Owner wrote in a dispute was copied into the notification outbox, where
-- nothing reads it. The dispute keeps it until an Admin resolves it.
UPDATE "notification_outbox"
SET "payload" = "payload" - 'reason'
WHERE "eventType" = 'result.disputed' AND "payload" ? 'reason';
