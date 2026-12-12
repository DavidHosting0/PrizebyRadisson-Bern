-- Event-Radar: events and fairs that can move hotel demand (Bern, Thun, Fribourg, Interlaken).
-- New tables and enums only, plus one PermissionCode value; no existing rows change.
-- CreateEnum
CREATE TYPE "EventRadarCategory" AS ENUM ('FAIR', 'CONGRESS', 'SPORT', 'CONCERT', 'POLITICS', 'FESTIVAL', 'CULTURE', 'HOLIDAY', 'SCHOOL_HOLIDAY', 'OTHER');

-- CreateEnum
CREATE TYPE "EventRadarSize" AS ENUM ('XL', 'L', 'M', 'S', 'INFO');

-- CreateEnum
CREATE TYPE "EventRadarStatus" AS ENUM ('CONFIRMED', 'TENTATIVE', 'SOLD_OUT', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EventRadarCity" AS ENUM ('BERN', 'THUN', 'FRIBOURG', 'INTERLAKEN', 'CH');

-- AlterEnum
ALTER TYPE "PermissionCode" ADD VALUE 'EVENT_RADAR_READ';

-- CreateTable
CREATE TABLE "EventRadarSource" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastRunAt" TIMESTAMP(3),
    "lastSuccessAt" TIMESTAMP(3),
    "lastError" TEXT,
    "lastCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventRadarSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventRadarEvent" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "venue" TEXT,
    "city" "EventRadarCity" NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "allDay" BOOLEAN NOT NULL DEFAULT false,
    "category" "EventRadarCategory" NOT NULL,
    "size" "EventRadarSize" NOT NULL,
    "expectedVisitors" INTEGER,
    "status" "EventRadarStatus" NOT NULL DEFAULT 'CONFIRMED',
    "url" TEXT,
    "aiAnalysis" JSONB,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventRadarEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EventRadarEvent_startsAt_idx" ON "EventRadarEvent"("startsAt");

-- CreateIndex
CREATE INDEX "EventRadarEvent_endsAt_idx" ON "EventRadarEvent"("endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "EventRadarEvent_sourceId_externalId_key" ON "EventRadarEvent"("sourceId", "externalId");

-- AddForeignKey
ALTER TABLE "EventRadarEvent" ADD CONSTRAINT "EventRadarEvent_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "EventRadarSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

