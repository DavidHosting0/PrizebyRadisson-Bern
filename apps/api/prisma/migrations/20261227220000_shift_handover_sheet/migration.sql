-- The printed handover sheet: which printer it goes to, translations of the checklist tasks,
-- notes on special events and the operating day of a handover. Only new things; no existing rows change.
-- AlterEnum
ALTER TYPE "PrintJobKind" ADD VALUE 'SHIFT_HANDOVER';

-- AlterTable
ALTER TABLE "ShiftHandoverLog" ADD COLUMN     "forDate" DATE;

-- CreateTable
CREATE TABLE "ShiftHandoverTaskText" (
    "label" TEXT NOT NULL,
    "texts" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShiftHandoverTaskText_pkey" PRIMARY KEY ("label")
);

-- CreateTable
CREATE TABLE "PrintAutomatic" (
    "kind" "PrintJobKind" NOT NULL,
    "printerId" TEXT,

    CONSTRAINT "PrintAutomatic_pkey" PRIMARY KEY ("kind")
);

-- AddForeignKey
ALTER TABLE "PrintAutomatic" ADD CONSTRAINT "PrintAutomatic_printerId_fkey" FOREIGN KEY ("printerId") REFERENCES "PrintPrinter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "ShiftHandoverNote" (
    "id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "texts" JSONB NOT NULL DEFAULT '{}',
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handoverId" TEXT,

    CONSTRAINT "ShiftHandoverNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ShiftHandoverNote_handoverId_idx" ON "ShiftHandoverNote"("handoverId");

-- AddForeignKey
ALTER TABLE "ShiftHandoverNote" ADD CONSTRAINT "ShiftHandoverNote_handoverId_fkey" FOREIGN KEY ("handoverId") REFERENCES "ShiftHandoverLog"("id") ON DELETE CASCADE ON UPDATE CASCADE;
