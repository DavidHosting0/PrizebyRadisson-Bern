-- The printed handover sheet: which printer it goes to, translations of the checklist tasks
-- and the operating day of a handover. Only new things; no existing rows change.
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

