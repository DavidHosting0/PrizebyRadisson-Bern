-- CreateTable
CREATE TABLE "EmmaUpdateRun" (
    "id" TEXT NOT NULL,
    "hotelId" TEXT NOT NULL,
    "createdById" TEXT,
    "status" TEXT NOT NULL,
    "total" INTEGER NOT NULL DEFAULT 0,
    "done" INTEGER NOT NULL DEFAULT 0,
    "errorCount" INTEGER NOT NULL DEFAULT 0,
    "errorSummary" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "EmmaUpdateRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmmaUpdateDossier" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "roomNumber" TEXT,
    "openBalance" TEXT,
    "warning" TEXT,
    "guestNameEnc" TEXT,
    "payloadEnc" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "EmmaUpdateDossier_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmmaUpdateRun_hotelId_createdAt_idx" ON "EmmaUpdateRun"("hotelId", "createdAt");

-- CreateIndex
CREATE INDEX "EmmaUpdateRun_hotelId_status_idx" ON "EmmaUpdateRun"("hotelId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "EmmaUpdateDossier_runId_reservationId_key" ON "EmmaUpdateDossier"("runId", "reservationId");

-- CreateIndex
CREATE INDEX "EmmaUpdateDossier_runId_sortOrder_idx" ON "EmmaUpdateDossier"("runId", "sortOrder");

-- AddForeignKey
ALTER TABLE "EmmaUpdateDossier" ADD CONSTRAINT "EmmaUpdateDossier_runId_fkey" FOREIGN KEY ("runId") REFERENCES "EmmaUpdateRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
