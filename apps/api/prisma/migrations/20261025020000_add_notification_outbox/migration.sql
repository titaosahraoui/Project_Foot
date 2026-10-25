-- CreateTable
CREATE TABLE "notification_outbox" (
    "eventKey" VARCHAR(255) NOT NULL,
    "eventType" VARCHAR(100) NOT NULL,
    "payload" JSONB NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "lastError" VARCHAR(1000),
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_outbox_pkey" PRIMARY KEY ("eventKey")
);

-- CreateIndex
CREATE INDEX "notification_outbox_processedAt_nextAttemptAt_idx" ON "notification_outbox"("processedAt", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "notification_outbox_occurredAt_idx" ON "notification_outbox"("occurredAt");
