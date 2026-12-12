-- Arrival check day-long mode: a run keeps adding new bookings until the night audit.
ALTER TABLE "ArrivalCheckRun" ADD COLUMN "watching" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ArrivalCheckRun" ADD COLUMN "businessDate" DATE;
ALTER TABLE "ArrivalCheckRun" ADD COLUMN "watchKnownIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "ArrivalCheckRun" ADD COLUMN "watchLastCheckAt" TIMESTAMP(3);
ALTER TABLE "ArrivalCheckRun" ADD COLUMN "watchEndedAt" TIMESTAMP(3);
ALTER TABLE "ArrivalCheckRun" ADD COLUMN "watchEndReason" TEXT;

CREATE INDEX "ArrivalCheckRun_watching_idx" ON "ArrivalCheckRun"("watching");

ALTER TABLE "ArrivalCheckRunItem" ADD COLUMN "autoAddedAt" TIMESTAMP(3);
