-- BernTicket moves into prizebern (former bernticket.com gateway): tickets,
-- Excel imports and two permissions. Only adds types, values and tables.

-- CreateEnum
CREATE TYPE "BernTicketStatus" AS ENUM ('CREATED', 'PRINTED', 'IMPORTED', 'INVALIDATED');

-- CreateEnum
CREATE TYPE "BernTicketSource" AS ENUM ('CREATED', 'IMPORTED');

ALTER TYPE "PermissionCode" ADD VALUE 'BERNTICKET_ACCESS';
ALTER TYPE "PermissionCode" ADD VALUE 'BERNTICKET_WRITE';

-- CreateTable
CREATE TABLE "BernTicket" (
    "id" TEXT NOT NULL,
    "externalId" TEXT,
    "guestName" TEXT NOT NULL,
    "bookingNumber" TEXT,
    "otaNumber" TEXT,
    "validFrom" DATE,
    "validTo" DATE,
    "ticketsAmount" INTEGER NOT NULL DEFAULT 1,
    "activationCode" TEXT,
    "rawData" JSONB,
    "status" "BernTicketStatus" NOT NULL DEFAULT 'CREATED',
    "source" "BernTicketSource" NOT NULL DEFAULT 'CREATED',
    "platformState" TEXT,
    "platformStateUpdatedAt" TIMESTAMP(3),
    "redeemedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdByName" TEXT,
    "createdByEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BernTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BernTicketImport" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "createdByName" TEXT,
    "createdByEmail" TEXT,
    "originalFileName" TEXT,
    "ticketType" TEXT,
    "rowCount" INTEGER NOT NULL,
    "rows" JSONB NOT NULL,
    "importedAt" TIMESTAMP(3),
    "ticketIds" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "BernTicketImport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BernTicket_createdAt_idx" ON "BernTicket"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "BernTicket_bookingNumber_idx" ON "BernTicket"("bookingNumber");

-- CreateIndex
CREATE INDEX "BernTicket_externalId_idx" ON "BernTicket"("externalId");

-- CreateIndex
CREATE INDEX "BernTicket_activationCode_idx" ON "BernTicket"("activationCode");

-- CreateIndex
CREATE INDEX "BernTicket_validTo_idx" ON "BernTicket"("validTo");

-- CreateIndex
CREATE INDEX "BernTicketImport_createdAt_idx" ON "BernTicketImport"("createdAt" DESC);

-- AddForeignKey
ALTER TABLE "BernTicket" ADD CONSTRAINT "BernTicket_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BernTicketImport" ADD CONSTRAINT "BernTicketImport_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

