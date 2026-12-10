-- Puzzel phase 5b: files attached to replies sent from PrizeBern.
-- Only a new Puzzel table; the file content is cleared after use.

-- CreateTable
CREATE TABLE "PuzzelAttachment" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "actionId" TEXT,
    "uploadedByUserId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PuzzelAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PuzzelAttachment_ticketId_idx" ON "PuzzelAttachment"("ticketId");

-- CreateIndex
CREATE INDEX "PuzzelAttachment_actionId_idx" ON "PuzzelAttachment"("actionId");

-- CreateIndex
CREATE INDEX "PuzzelAttachment_createdAt_idx" ON "PuzzelAttachment"("createdAt");

-- AddForeignKey
ALTER TABLE "PuzzelAttachment" ADD CONSTRAINT "PuzzelAttachment_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "PuzzelTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzelAttachment" ADD CONSTRAINT "PuzzelAttachment_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "PuzzelAction"("id") ON DELETE SET NULL ON UPDATE CASCADE;
