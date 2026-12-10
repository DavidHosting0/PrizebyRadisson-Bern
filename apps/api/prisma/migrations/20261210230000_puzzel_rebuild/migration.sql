-- Puzzel rebuild: replace the old scraped Puzzel tables with the new model.
-- Touches only Puzzel tables and types. The old Puzzel ticket data is dropped
-- on purpose. The next sync reloads the tickets from Puzzel.

-- DropForeignKey
ALTER TABLE "PuzzelTicketMessage" DROP CONSTRAINT "PuzzelTicketMessage_ticketId_fkey";

-- DropForeignKey
ALTER TABLE "PuzzelTicketAnalysis" DROP CONSTRAINT "PuzzelTicketAnalysis_ticketId_fkey";

-- DropTable
DROP TABLE "PuzzelTicket";

-- DropTable
DROP TABLE "PuzzelTicketMessage";

-- DropTable
DROP TABLE "PuzzelTicketAnalysis";

-- DropEnum
DROP TYPE "PuzzelTicketPrizeCategory";


-- CreateEnum
CREATE TYPE "PuzzelTicketStatus" AS ENUM ('OPEN', 'PENDING', 'ON_HOLD', 'RESOLVED', 'CLOSED', 'ERROR', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "PuzzelMessageDirection" AS ENUM ('INBOUND', 'OUTBOUND');

-- CreateEnum
CREATE TYPE "PuzzelTicketCategory" AS ENUM ('SPAM', 'RECHNUNG_ANGEFRAGT', 'RECHNUNGSKORREKTUR', 'MEHRERE_RECHNUNGSANFRAGEN', 'SONSTIGES');

-- CreateEnum
CREATE TYPE "PuzzelSyncRunStatus" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "PuzzelActionType" AS ENUM ('ASSIGN', 'REPLY', 'RESOLVE');

-- CreateEnum
CREATE TYPE "PuzzelActionStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateTable
CREATE TABLE "PuzzelTeam" (
    "id" TEXT NOT NULL,
    "puzzelId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "syncEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PuzzelTeam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PuzzelTicket" (
    "id" TEXT NOT NULL,
    "puzzelId" INTEGER NOT NULL,
    "reference" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "status" "PuzzelTicketStatus" NOT NULL,
    "priority" TEXT,
    "teamId" TEXT,
    "channel" TEXT,
    "fromText" TEXT,
    "assignedPuzzelUserId" INTEGER,
    "assignedName" TEXT,
    "tags" TEXT[],
    "unread" BOOLEAN NOT NULL DEFAULT false,
    "slaOverdue" BOOLEAN NOT NULL DEFAULT false,
    "respondBy" TIMESTAMP(3),
    "resolveBy" TIMESTAMP(3),
    "openedAt" TIMESTAMP(3),
    "lastActivityAt" TIMESTAMP(3),
    "lastInboundAt" TIMESTAMP(3),
    "extra" JSONB,
    "listFingerprint" TEXT NOT NULL,
    "messagesFingerprint" TEXT,
    "messagesLoadedAt" TIMESTAMP(3),
    "messagesComplete" BOOLEAN NOT NULL DEFAULT true,
    "lastSeenAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PuzzelTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PuzzelTicketMessage" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "puzzelEmailId" INTEGER NOT NULL,
    "direction" "PuzzelMessageDirection" NOT NULL,
    "sentAt" TIMESTAMP(3),
    "sentAtText" TEXT,
    "subject" TEXT,
    "fromName" TEXT,
    "fromAddress" TEXT,
    "toText" TEXT,
    "ccText" TEXT,
    "bodyText" TEXT NOT NULL,
    "bodyHtml" TEXT,
    "attachmentCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PuzzelTicketMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PuzzelTicketAnalysis" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "messagesHash" TEXT NOT NULL,
    "category" "PuzzelTicketCategory" NOT NULL,
    "summary" TEXT NOT NULL,
    "suggestedReply" TEXT,
    "details" JSONB NOT NULL,
    "model" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PuzzelTicketAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PuzzelSyncRun" (
    "id" TEXT NOT NULL,
    "status" "PuzzelSyncRunStatus" NOT NULL DEFAULT 'RUNNING',
    "trigger" TEXT NOT NULL,
    "triggeredByUserId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "ticketsSeen" INTEGER NOT NULL DEFAULT 0,
    "ticketsUpdated" INTEGER NOT NULL DEFAULT 0,
    "messagesLoaded" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,

    CONSTRAINT "PuzzelSyncRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PuzzelAction" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "type" "PuzzelActionType" NOT NULL,
    "status" "PuzzelActionStatus" NOT NULL DEFAULT 'QUEUED',
    "requestedByUserId" TEXT NOT NULL,
    "payload" JSONB,
    "dedupeKey" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "PuzzelAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PuzzelSession" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "cookiesEnc" TEXT,
    "savedAt" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "failedLogins" INTEGER NOT NULL DEFAULT 0,
    "lastLoginError" TEXT,
    "loginBlockedUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PuzzelSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PuzzelTeam_puzzelId_key" ON "PuzzelTeam"("puzzelId");

-- CreateIndex
CREATE UNIQUE INDEX "PuzzelTicket_puzzelId_key" ON "PuzzelTicket"("puzzelId");

-- CreateIndex
CREATE UNIQUE INDEX "PuzzelTicket_reference_key" ON "PuzzelTicket"("reference");

-- CreateIndex
CREATE INDEX "PuzzelTicket_status_lastActivityAt_idx" ON "PuzzelTicket"("status", "lastActivityAt");

-- CreateIndex
CREATE INDEX "PuzzelTicket_teamId_status_idx" ON "PuzzelTicket"("teamId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PuzzelTicketMessage_puzzelEmailId_key" ON "PuzzelTicketMessage"("puzzelEmailId");

-- CreateIndex
CREATE INDEX "PuzzelTicketMessage_ticketId_sentAt_idx" ON "PuzzelTicketMessage"("ticketId", "sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "PuzzelTicketAnalysis_ticketId_key" ON "PuzzelTicketAnalysis"("ticketId");

-- CreateIndex
CREATE INDEX "PuzzelSyncRun_startedAt_idx" ON "PuzzelSyncRun"("startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PuzzelAction_dedupeKey_key" ON "PuzzelAction"("dedupeKey");

-- CreateIndex
CREATE INDEX "PuzzelAction_ticketId_createdAt_idx" ON "PuzzelAction"("ticketId", "createdAt");

-- CreateIndex
CREATE INDEX "PuzzelAction_status_idx" ON "PuzzelAction"("status");

-- AddForeignKey
ALTER TABLE "PuzzelTicket" ADD CONSTRAINT "PuzzelTicket_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "PuzzelTeam"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzelTicketMessage" ADD CONSTRAINT "PuzzelTicketMessage_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "PuzzelTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzelTicketAnalysis" ADD CONSTRAINT "PuzzelTicketAnalysis_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "PuzzelTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzelAction" ADD CONSTRAINT "PuzzelAction_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "PuzzelTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

