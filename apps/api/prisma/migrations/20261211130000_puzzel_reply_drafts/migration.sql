-- Prepared replies for Puzzel tickets: the AI drafts an answer, a person
-- checks it and sends it. Only new Puzzel tables and columns; the one update
-- below fills the new column of the Puzzel settings row.

CREATE TYPE "PuzzelDraftStatus" AS ENUM ('OPEN', 'DISCARDED', 'SUPERSEDED');
CREATE TYPE "PuzzelInvoiceStep" AS ENUM ('NOT_NEEDED', 'TODO', 'RUNNING', 'DONE', 'FAILED');
CREATE TYPE "PuzzelAttachmentSource" AS ENUM ('UPLOAD', 'INVOICE');

CREATE TABLE "PuzzelReplyDraft" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "messagesHash" TEXT NOT NULL,
    "status" "PuzzelDraftStatus" NOT NULL DEFAULT 'OPEN',
    "kind" TEXT NOT NULL,
    "aiText" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "invoiceStep" "PuzzelInvoiceStep" NOT NULL,
    "invoiceNote" TEXT,
    "reservations" JSONB,
    "editedByUserId" TEXT,
    "editedAt" TIMESTAMP(3),
    "closedByUserId" TEXT,
    "closedAt" TIMESTAMP(3),
    "sentActionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PuzzelReplyDraft_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PuzzelReplyDraft_ticketId_key" ON "PuzzelReplyDraft"("ticketId");
CREATE UNIQUE INDEX "PuzzelReplyDraft_sentActionId_key" ON "PuzzelReplyDraft"("sentActionId");

ALTER TABLE "PuzzelReplyDraft" ADD CONSTRAINT "PuzzelReplyDraft_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "PuzzelTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PuzzelReplyDraft" ADD CONSTRAINT "PuzzelReplyDraft_sentActionId_fkey" FOREIGN KEY ("sentActionId") REFERENCES "PuzzelAction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Files of a prepared reply; invoices made by PrizeBern have no uploader.
ALTER TABLE "PuzzelAttachment" ADD COLUMN "draftId" TEXT,
ADD COLUMN "source" "PuzzelAttachmentSource" NOT NULL DEFAULT 'UPLOAD',
ALTER COLUMN "uploadedByUserId" DROP NOT NULL;

CREATE INDEX "PuzzelAttachment_draftId_idx" ON "PuzzelAttachment"("draftId");

ALTER TABLE "PuzzelAttachment" ADD CONSTRAINT "PuzzelAttachment_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "PuzzelReplyDraft"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The sync analyses only tickets opened in Puzzel from now on by itself; older
-- tickets are analysed when someone opens them. The existing settings row gets
-- the time of this migration, in UTC like every Prisma timestamp (the column
-- default would use the database time zone).
ALTER TABLE "PuzzelSettings" ADD COLUMN "autoAnalyzeFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE "PuzzelSettings" SET "autoAnalyzeFrom" = now() AT TIME ZONE 'UTC';
