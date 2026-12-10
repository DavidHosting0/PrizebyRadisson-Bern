-- Puzzel phase 5: assign, status change and reply from PrizeBern.
-- Only Puzzel types and tables change.

-- A general status change replaces the resolve-only action. No rows use it yet.
ALTER TYPE "PuzzelActionType" RENAME VALUE 'RESOLVE' TO 'STATUS';

-- Outcome not known (timeout, restart); such a reply is never sent again automatically.
ALTER TYPE "PuzzelActionStatus" ADD VALUE 'UNKNOWN';

-- AlterTable
ALTER TABLE "PuzzelAction" ADD COLUMN "result" JSONB;

-- CreateTable
CREATE TABLE "PuzzelSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "actionsEnabled" BOOLEAN NOT NULL DEFAULT false,
    "actorUserIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updatedByUserId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PuzzelSettings_pkey" PRIMARY KEY ("id")
);
