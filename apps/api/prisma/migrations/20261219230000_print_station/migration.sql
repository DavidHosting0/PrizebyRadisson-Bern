-- Printing at the front office: print computers, their printers and the print jobs.
-- New tables and types plus one PermissionCode value; no existing rows change.
-- CreateEnum
CREATE TYPE "PrintJobKind" AS ENUM ('REGISTRATION_CARD', 'TEST_PAGE');

-- CreateEnum
CREATE TYPE "PrintJobStatus" AS ENUM ('PREPARING', 'QUEUED', 'SENT', 'PRINTING', 'PRINTED', 'FAILED');

-- AlterEnum
ALTER TYPE "PermissionCode" ADD VALUE 'PRINT_DOCUMENTS';

-- CreateTable
CREATE TABLE "PrintStation" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "keyHash" TEXT,
    "pairingCodeHash" TEXT,
    "pairingExpiresAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3),
    "agentVersion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrintStation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrintPrinter" (
    "id" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "queue" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "model" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "present" BOOLEAN NOT NULL DEFAULT true,
    "problem" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrintPrinter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrintJob" (
    "id" TEXT NOT NULL,
    "printerId" TEXT NOT NULL,
    "kind" "PrintJobKind" NOT NULL,
    "reservationId" TEXT,
    "status" "PrintJobStatus" NOT NULL DEFAULT 'PREPARING',
    "message" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "PrintJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PrintStation_keyHash_key" ON "PrintStation"("keyHash");

-- CreateIndex
CREATE UNIQUE INDEX "PrintStation_pairingCodeHash_key" ON "PrintStation"("pairingCodeHash");

-- CreateIndex
CREATE UNIQUE INDEX "PrintPrinter_stationId_queue_key" ON "PrintPrinter"("stationId", "queue");

-- CreateIndex
CREATE INDEX "PrintJob_status_idx" ON "PrintJob"("status");

-- CreateIndex
CREATE INDEX "PrintJob_createdAt_idx" ON "PrintJob"("createdAt" DESC);

-- AddForeignKey
ALTER TABLE "PrintPrinter" ADD CONSTRAINT "PrintPrinter_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "PrintStation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_printerId_fkey" FOREIGN KEY ("printerId") REFERENCES "PrintPrinter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

