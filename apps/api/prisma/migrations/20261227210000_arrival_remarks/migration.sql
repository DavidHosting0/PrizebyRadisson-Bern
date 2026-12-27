-- AlterTable
ALTER TABLE "ShiftNote" ADD COLUMN     "autoBody" TEXT,
ADD COLUMN     "sourceKey" TEXT;

-- CreateTable
CREATE TABLE "ArrivalRemark" (
    "id" TEXT NOT NULL,
    "hotelId" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "arrivalDate" DATE NOT NULL,
    "kind" TEXT NOT NULL,
    "noteKey" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "textEnc" TEXT,
    "detail" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "shiftNoteId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArrivalRemark_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ArrivalRemark_noteKey_idx" ON "ArrivalRemark"("noteKey");

-- CreateIndex
CREATE INDEX "ArrivalRemark_arrivalDate_status_idx" ON "ArrivalRemark"("arrivalDate", "status");

-- CreateIndex
CREATE INDEX "ArrivalRemark_shiftNoteId_idx" ON "ArrivalRemark"("shiftNoteId");

-- CreateIndex
CREATE UNIQUE INDEX "ArrivalRemark_hotelId_reservationId_kind_key" ON "ArrivalRemark"("hotelId", "reservationId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "ShiftNote_sourceKey_key" ON "ShiftNote"("sourceKey");

-- AddForeignKey
ALTER TABLE "ArrivalRemark" ADD CONSTRAINT "ArrivalRemark_shiftNoteId_fkey" FOREIGN KEY ("shiftNoteId") REFERENCES "ShiftNote"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArrivalRemark" ADD CONSTRAINT "ArrivalRemark_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

